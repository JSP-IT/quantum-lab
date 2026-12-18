//! Circuits, their validation and the limits that keep a simulation within memory.

use crate::gates::Gate;
use std::fmt;

/// The hard cap on the number of qubits. The state of 20 qubits is 2^20 amplitudes of 16 bytes: 16 MiB, and the
/// probabilities, the sampling table and the counts add about 20 MiB more. Every added qubit doubles both the
/// memory and the time, so the cap keeps a browser tab responsive. See `docs/numerical-limitations.md`.
pub const MAX_QUBITS: usize = 20;

/// The hard cap on the number of operations in one circuit.
pub const MAX_OPERATIONS: usize = 4096;

/// The limits a circuit must stay within. They can be lower than the hard caps, never higher.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Limits {
    /// The largest number of qubits, at most [`MAX_QUBITS`].
    pub max_qubits: usize,
    /// The largest number of operations, at most [`MAX_OPERATIONS`].
    pub max_operations: usize,
}

impl Default for Limits {
    fn default() -> Self {
        Limits {
            max_qubits: MAX_QUBITS,
            max_operations: MAX_OPERATIONS,
        }
    }
}

impl Limits {
    /// The limits clamped to the hard caps.
    pub fn effective(&self) -> Limits {
        Limits {
            max_qubits: self.max_qubits.min(MAX_QUBITS),
            max_operations: self.max_operations.min(MAX_OPERATIONS),
        }
    }
}

/// One operation of a circuit, applied in order.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Operation {
    /// A single-qubit gate on `target`.
    Gate {
        /// The gate.
        gate: Gate,
        /// The qubit it acts on.
        target: usize,
    },
    /// CNOT: flips `target` when `control` is 1.
    Cnot {
        /// The control qubit.
        control: usize,
        /// The target qubit.
        target: usize,
    },
    /// A measurement of `target` in the computational basis, at the end of that qubit's wire.
    Measure {
        /// The measured qubit.
        target: usize,
    },
}

impl Operation {
    /// The qubits the operation touches.
    pub fn qubits(&self) -> ([usize; 2], usize) {
        match *self {
            Operation::Gate { target, .. } | Operation::Measure { target } => ([target, 0], 1),
            Operation::Cnot { control, target } => ([control, target], 2),
        }
    }
}

/// Why a circuit was refused or a simulation could not run.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SimError {
    /// A circuit needs at least one qubit.
    NoQubits,
    /// More qubits than the limit allows.
    TooManyQubits {
        /// The requested number of qubits.
        qubits: usize,
        /// The limit.
        max: usize,
    },
    /// More operations than the limit allows.
    TooManyOperations {
        /// The number of operations.
        count: usize,
        /// The limit.
        max: usize,
    },
    /// An operation refers to a qubit that the circuit does not have.
    QubitOutOfRange {
        /// The index of the operation.
        index: usize,
        /// The qubit it refers to.
        qubit: usize,
    },
    /// A CNOT with the same control and target qubit.
    SameControlAndTarget {
        /// The index of the operation.
        index: usize,
    },
    /// An operation on a qubit that was already measured.
    AfterMeasurement {
        /// The index of the operation.
        index: usize,
        /// The measured qubit.
        qubit: usize,
    },
    /// A gate code that the simulator does not know (WebAssembly interface only).
    UnknownGate {
        /// The index of the operation.
        index: usize,
    },
    /// The memory for the state could not be reserved.
    OutOfMemory,
    /// Sampling was asked for before a circuit was simulated, or the input was malformed (WebAssembly interface).
    InvalidRequest,
}

impl SimError {
    /// The numeric code returned by the WebAssembly interface (0 means success).
    pub fn code(&self) -> u32 {
        match self {
            SimError::NoQubits => 1,
            SimError::TooManyQubits { .. } => 2,
            SimError::TooManyOperations { .. } => 3,
            SimError::QubitOutOfRange { .. } => 4,
            SimError::SameControlAndTarget { .. } => 5,
            SimError::AfterMeasurement { .. } => 6,
            SimError::UnknownGate { .. } => 7,
            SimError::OutOfMemory => 8,
            SimError::InvalidRequest => 9,
        }
    }

    /// The index of the operation the error is about, if any.
    pub fn operation_index(&self) -> Option<usize> {
        match *self {
            SimError::QubitOutOfRange { index, .. }
            | SimError::SameControlAndTarget { index }
            | SimError::AfterMeasurement { index, .. }
            | SimError::UnknownGate { index } => Some(index),
            _ => None,
        }
    }
}

impl fmt::Display for SimError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            SimError::NoQubits => write!(f, "a circuit needs at least one qubit"),
            SimError::TooManyQubits { qubits, max } => {
                write!(f, "{qubits} qubits is more than the limit of {max}")
            }
            SimError::TooManyOperations { count, max } => {
                write!(f, "{count} operations is more than the limit of {max}")
            }
            SimError::QubitOutOfRange { index, qubit } => {
                write!(
                    f,
                    "operation {index} refers to qubit {qubit}, which the circuit does not have"
                )
            }
            SimError::SameControlAndTarget { index } => {
                write!(f, "operation {index} is a CNOT with the same control and target")
            }
            SimError::AfterMeasurement { index, qubit } => {
                write!(f, "operation {index} acts on qubit {qubit} after it was measured")
            }
            SimError::UnknownGate { index } => write!(f, "operation {index} has an unknown gate"),
            SimError::OutOfMemory => write!(f, "not enough memory for the state vector"),
            SimError::InvalidRequest => write!(f, "invalid request"),
        }
    }
}

impl std::error::Error for SimError {}

/// A validated circuit: a number of qubits and the operations in the order they are applied.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Circuit {
    qubits: usize,
    operations: Vec<Operation>,
}

impl Circuit {
    /// Checks a circuit against the limits: the number of qubits and operations, qubit indexes, CNOT control and
    /// target, and that no operation follows a measurement of the same qubit.
    pub fn new(qubits: usize, operations: Vec<Operation>, limits: &Limits) -> Result<Self, SimError> {
        let limits = limits.effective();
        if qubits == 0 {
            return Err(SimError::NoQubits);
        }
        if qubits > limits.max_qubits {
            return Err(SimError::TooManyQubits {
                qubits,
                max: limits.max_qubits,
            });
        }
        if operations.len() > limits.max_operations {
            return Err(SimError::TooManyOperations {
                count: operations.len(),
                max: limits.max_operations,
            });
        }
        let mut measured = vec![false; qubits];
        for (index, op) in operations.iter().enumerate() {
            let (list, len) = op.qubits();
            for &qubit in &list[..len] {
                if qubit >= qubits {
                    return Err(SimError::QubitOutOfRange { index, qubit });
                }
                if measured[qubit] {
                    return Err(SimError::AfterMeasurement { index, qubit });
                }
            }
            match *op {
                Operation::Cnot { control, target } if control == target => {
                    return Err(SimError::SameControlAndTarget { index });
                }
                Operation::Measure { target } => measured[target] = true,
                _ => {}
            }
        }
        Ok(Circuit { qubits, operations })
    }

    /// The number of qubits.
    pub fn qubits(&self) -> usize {
        self.qubits
    }

    /// The operations, in the order they are applied.
    pub fn operations(&self) -> &[Operation] {
        &self.operations
    }

    /// The measured qubits in ascending order; all qubits when the circuit has no measurement.
    pub fn measured_qubits(&self) -> Vec<usize> {
        let mut measured: Vec<usize> = self
            .operations
            .iter()
            .filter_map(|op| match *op {
                Operation::Measure { target } => Some(target),
                _ => None,
            })
            .collect();
        if measured.is_empty() {
            return (0..self.qubits).collect();
        }
        measured.sort_unstable();
        measured.dedup();
        measured
    }
}
