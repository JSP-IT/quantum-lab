//! The state vector and the application of gates.

use crate::circuit::{Circuit, MAX_QUBITS, Operation, SimError};
use crate::complex::Complex;
use crate::gates::{Gate, Matrix2};

/// The state of `n` qubits as `2^n` complex amplitudes, indexed little-endian: bit `j` of the index is qubit `j`.
#[derive(Clone, Debug, PartialEq)]
pub struct StateVector {
    qubits: usize,
    amplitudes: Vec<Complex>,
}

impl StateVector {
    /// The state `|0…0⟩` of `qubits` qubits. Fails with [`SimError::OutOfMemory`] when the memory cannot be
    /// reserved, instead of stopping the program.
    pub fn zero(qubits: usize) -> Result<Self, SimError> {
        if qubits == 0 {
            return Err(SimError::NoQubits);
        }
        if qubits > MAX_QUBITS {
            return Err(SimError::TooManyQubits {
                qubits,
                max: MAX_QUBITS,
            });
        }
        let len = 1usize << qubits;
        let mut amplitudes = Vec::new();
        amplitudes.try_reserve_exact(len).map_err(|_| SimError::OutOfMemory)?;
        amplitudes.resize(len, Complex::ZERO);
        amplitudes[0] = Complex::ONE;
        Ok(StateVector { qubits, amplitudes })
    }

    /// A state from its amplitudes; the length must be a power of two of at least 2.
    pub fn from_amplitudes(amplitudes: Vec<Complex>) -> Option<Self> {
        let len = amplitudes.len();
        if len < 2 || !len.is_power_of_two() {
            return None;
        }
        Some(StateVector {
            qubits: len.trailing_zeros() as usize,
            amplitudes,
        })
    }

    /// The number of qubits.
    pub fn qubits(&self) -> usize {
        self.qubits
    }

    /// The amplitudes; index `k` is the basis state whose qubit `j` is bit `j` of `k`.
    pub fn amplitudes(&self) -> &[Complex] {
        &self.amplitudes
    }

    /// The probability of every basis state, `|amplitude|²`.
    pub fn probabilities(&self) -> Vec<f64> {
        self.amplitudes.iter().map(|a| a.norm_sqr()).collect()
    }

    /// The sum of the probabilities; 1 for a normalised state, up to rounding.
    pub fn norm_sqr(&self) -> f64 {
        self.amplitudes.iter().map(|a| a.norm_sqr()).sum()
    }

    /// Applies a single-qubit gate to `target`.
    ///
    /// # Panics
    ///
    /// When `target` is not a qubit of the state. [`Circuit::new`] checks this for whole circuits.
    pub fn apply_gate(&mut self, gate: Gate, target: usize) {
        self.apply_matrix(&gate.matrix(), target);
    }

    /// Applies any 2×2 matrix to `target`: each pair of amplitudes whose indexes differ only in bit `target` is
    /// multiplied by the matrix.
    ///
    /// # Panics
    ///
    /// When `target` is not a qubit of the state.
    pub fn apply_matrix(&mut self, m: &Matrix2, target: usize) {
        assert!(target < self.qubits, "qubit {target} is out of range");
        let stride = 1usize << target;
        for block in self.amplitudes.chunks_exact_mut(stride << 1) {
            let (zeros, ones) = block.split_at_mut(stride);
            for (a0, a1) in zeros.iter_mut().zip(ones.iter_mut()) {
                let (x, y) = (*a0, *a1);
                *a0 = m[0][0] * x + m[0][1] * y;
                *a1 = m[1][0] * x + m[1][1] * y;
            }
        }
    }

    /// Applies CNOT: swaps the amplitudes of the basis states that differ only in `target` and have `control` = 1.
    ///
    /// # Panics
    ///
    /// When a qubit is out of range or `control == target`.
    pub fn apply_cnot(&mut self, control: usize, target: usize) {
        assert!(control < self.qubits && target < self.qubits, "qubit out of range");
        assert_ne!(control, target, "control and target must differ");
        let c = 1usize << control;
        let t = 1usize << target;
        for i in 0..self.amplitudes.len() {
            if i & c != 0 && i & t == 0 {
                self.amplitudes.swap(i, i | t);
            }
        }
    }

    /// Applies one operation; measurements leave the state unchanged (they are terminal, see the crate docs).
    pub fn apply(&mut self, op: &Operation) {
        match *op {
            Operation::Gate { gate, target } => self.apply_gate(gate, target),
            Operation::Cnot { control, target } => self.apply_cnot(control, target),
            Operation::Measure { .. } => {}
        }
    }
}

/// Runs a circuit from `|0…0⟩` and returns the state before measurement.
pub fn simulate(circuit: &Circuit) -> Result<StateVector, SimError> {
    let mut state = StateVector::zero(circuit.qubits())?;
    for op in circuit.operations() {
        state.apply(op);
    }
    Ok(state)
}
