//! The WebAssembly interface: plain exported functions with numbers in and numbers out, no generated glue code.
//!
//! The web app (`src/sim/engine.ts`) asks for an input buffer with [`ql_input`], writes the operations into it as
//! three `u32` each (`kind, a, b`) and calls [`ql_simulate`]. It then reads the amplitudes and the outcome
//! probabilities straight from the module's memory through the pointers this interface returns, and draws samples
//! with [`ql_sample_start`] and [`ql_sample`] in batches, so that it can report progress. Every function returns 0 for
//! success or the code of a [`SimError`].
//!
//! Operation kinds: 0 X, 1 Y, 2 Z, 3 H, 4 S, 5 T (`a` = target), 6 CNOT (`a` = control, `b` = target),
//! 7 measurement (`a` = target).
//!
//! The only `unsafe` in the crate is the `no_mangle` attribute that gives these functions their exported names; no
//! raw pointer is ever dereferenced on the Rust side.

#![allow(unsafe_code)]

use crate::circuit::{Circuit, Limits, MAX_OPERATIONS, MAX_QUBITS, Operation, SimError};
use crate::gates::Gate;
use crate::measure::{Sampler, marginal_probabilities};
use crate::state::{StateVector, simulate};
use std::sync::{Mutex, MutexGuard};

/// The version of this interface; the web app refuses a module with another version.
pub const ABI_VERSION: u32 = 1;

const NO_INDEX: u32 = u32::MAX;

struct Engine {
    input: Vec<u32>,
    state: Option<StateVector>,
    probabilities: Vec<f64>,
    measured_mask: u32,
    sampler: Option<Sampler>,
    counts: Vec<u32>,
    error_index: u32,
}

impl Engine {
    const fn new() -> Self {
        Engine {
            input: Vec::new(),
            state: None,
            probabilities: Vec::new(),
            measured_mask: 0,
            sampler: None,
            counts: Vec::new(),
            error_index: NO_INDEX,
        }
    }

    fn clear_results(&mut self) {
        self.state = None;
        self.probabilities = Vec::new();
        self.measured_mask = 0;
        self.sampler = None;
        self.counts = Vec::new();
    }

    fn simulate(&mut self, qubits: u32, limits: Limits) -> Result<(), SimError> {
        if self.input.len() % 3 != 0 {
            return Err(SimError::InvalidRequest);
        }
        let operations = decode(&self.input)?;
        let circuit = Circuit::new(qubits as usize, operations, &limits)?;
        let state = simulate(&circuit)?;
        let measured = circuit.measured_qubits();
        self.probabilities = marginal_probabilities(&state, &measured)?;
        self.measured_mask = measured.iter().fold(0, |mask, &q| mask | (1u32 << q));
        self.state = Some(state);
        Ok(())
    }

    fn sample_start(&mut self, seed: u64) -> Result<(), SimError> {
        if self.state.is_none() {
            return Err(SimError::InvalidRequest);
        }
        let sampler = Sampler::new(&self.probabilities, seed)?;
        let mut counts = Vec::new();
        counts
            .try_reserve_exact(sampler.outcomes())
            .map_err(|_| SimError::OutOfMemory)?;
        counts.resize(sampler.outcomes(), 0);
        self.counts = counts;
        self.sampler = Some(sampler);
        Ok(())
    }

    fn sample(&mut self, shots: u32) -> Result<(), SimError> {
        let sampler = self.sampler.as_mut().ok_or(SimError::InvalidRequest)?;
        sampler.sample_into(shots as usize, &mut self.counts);
        Ok(())
    }
}

/// Turns the `kind, a, b` triples into operations.
fn decode(input: &[u32]) -> Result<Vec<Operation>, SimError> {
    input
        .chunks_exact(3)
        .enumerate()
        .map(|(index, op)| {
            let (kind, a, b) = (op[0], op[1] as usize, op[2] as usize);
            match kind {
                0..=5 => Ok(Operation::Gate {
                    gate: Gate::from_code(kind).ok_or(SimError::UnknownGate { index })?,
                    target: a,
                }),
                6 => Ok(Operation::Cnot { control: a, target: b }),
                7 => Ok(Operation::Measure { target: a }),
                _ => Err(SimError::UnknownGate { index }),
            }
        })
        .collect()
}

static ENGINE: Mutex<Engine> = Mutex::new(Engine::new());

fn engine() -> MutexGuard<'static, Engine> {
    // The module is single-threaded; a panic stops it (panic = "abort"), so the lock is never poisoned in practice.
    ENGINE.lock().unwrap_or_else(|e| e.into_inner())
}

fn status(result: Result<(), SimError>, engine: &mut Engine) -> u32 {
    match result {
        Ok(()) => {
            engine.error_index = NO_INDEX;
            0
        }
        Err(e) => {
            engine.error_index = e.operation_index().map_or(NO_INDEX, |i| i as u32);
            e.code()
        }
    }
}

/// The version of this interface.
#[unsafe(no_mangle)]
pub extern "C" fn ql_abi_version() -> u32 {
    ABI_VERSION
}

/// The hard cap on qubits ([`MAX_QUBITS`]).
#[unsafe(no_mangle)]
pub extern "C" fn ql_max_qubits() -> u32 {
    MAX_QUBITS as u32
}

/// The hard cap on operations ([`MAX_OPERATIONS`]).
#[unsafe(no_mangle)]
pub extern "C" fn ql_max_operations() -> u32 {
    MAX_OPERATIONS as u32
}

/// Makes the input buffer `len` `u32` long (zeroed) and returns its address, or 0 when it is too long or the memory
/// runs out. The address is valid until the next call of this function.
#[unsafe(no_mangle)]
pub extern "C" fn ql_input(len: u32) -> *mut u32 {
    let mut engine = engine();
    let len = len as usize;
    if len > MAX_OPERATIONS * 3 {
        return std::ptr::null_mut();
    }
    engine.input.clear();
    if engine.input.try_reserve_exact(len).is_err() {
        return std::ptr::null_mut();
    }
    engine.input.resize(len, 0);
    engine.input.as_mut_ptr()
}

/// Simulates the operations in the input buffer on `qubits` qubits, within the given limits (each clamped to its
/// hard cap). Returns 0 or an error code; [`ql_error_index`] tells which operation an error is about.
#[unsafe(no_mangle)]
pub extern "C" fn ql_simulate(qubits: u32, max_qubits: u32, max_operations: u32) -> u32 {
    let mut engine = engine();
    engine.clear_results();
    let limits = Limits {
        max_qubits: max_qubits as usize,
        max_operations: max_operations as usize,
    };
    let result = engine.simulate(qubits, limits);
    if result.is_err() {
        engine.clear_results();
    }
    status(result, &mut engine)
}

/// The index of the operation the last error was about, or `u32::MAX`.
#[unsafe(no_mangle)]
pub extern "C" fn ql_error_index() -> u32 {
    engine().error_index
}

/// The address of the amplitudes (interleaved `re, im` `f64`), or 0 before a successful simulation.
#[unsafe(no_mangle)]
pub extern "C" fn ql_state_ptr() -> *const f64 {
    engine()
        .state
        .as_ref()
        .map_or(std::ptr::null(), |s| s.amplitudes().as_ptr().cast::<f64>())
}

/// The number of amplitudes (`2^n`), or 0.
#[unsafe(no_mangle)]
pub extern "C" fn ql_state_len() -> u32 {
    engine().state.as_ref().map_or(0, |s| s.amplitudes().len() as u32)
}

/// The address of the outcome probabilities (`f64`).
#[unsafe(no_mangle)]
pub extern "C" fn ql_probabilities_ptr() -> *const f64 {
    engine().probabilities.as_ptr()
}

/// The number of outcomes (`2^k` for `k` measured qubits), or 0.
#[unsafe(no_mangle)]
pub extern "C" fn ql_probabilities_len() -> u32 {
    engine().probabilities.len() as u32
}

/// The measured qubits as a bit mask (bit `j` = qubit `j`).
#[unsafe(no_mangle)]
pub extern "C" fn ql_measured_mask() -> u32 {
    engine().measured_mask
}

/// Starts sampling the last simulation's outcomes with a 64-bit seed (`seed_hi · 2^32 + seed_lo`) and sets every
/// count to 0.
#[unsafe(no_mangle)]
pub extern "C" fn ql_sample_start(seed_lo: u32, seed_hi: u32) -> u32 {
    let mut engine = engine();
    let seed = (u64::from(seed_hi) << 32) | u64::from(seed_lo);
    let result = engine.sample_start(seed);
    status(result, &mut engine)
}

/// Draws `shots` more outcomes and adds them to the counts.
#[unsafe(no_mangle)]
pub extern "C" fn ql_sample(shots: u32) -> u32 {
    let mut engine = engine();
    let result = engine.sample(shots);
    status(result, &mut engine)
}

/// The address of the counts (`u32`, one per outcome).
#[unsafe(no_mangle)]
pub extern "C" fn ql_counts_ptr() -> *const u32 {
    engine().counts.as_ptr()
}

#[cfg(test)]
mod tests {
    use super::*;

    // The interface keeps one global engine, so these steps run in one test.
    #[test]
    fn runs_a_bell_circuit_through_the_exported_functions() {
        assert_eq!(ql_abi_version(), ABI_VERSION);
        assert_eq!(ql_max_qubits(), 20);

        // A circuit without qubits, and sampling before a successful simulation, are refused.
        ql_input(0);
        assert_eq!(ql_simulate(0, 20, 100), SimError::NoQubits.code());
        assert_eq!(ql_sample_start(1, 0), SimError::InvalidRequest.code());

        ql_input(9);
        engine().input.copy_from_slice(&[3, 0, 0, 6, 0, 1, 7, 1, 0]);
        assert_eq!(ql_simulate(2, 20, 100), 0);
        assert_eq!(ql_state_len(), 4);
        assert_eq!(ql_probabilities_len(), 2);
        assert_eq!(ql_measured_mask(), 0b10);
        assert!(!ql_state_ptr().is_null());
        assert_eq!(ql_sample_start(42, 0), 0);
        assert_eq!(ql_sample(500), 0);
        assert_eq!(ql_sample(500), 0);
        let counts = engine().counts.clone();
        assert_eq!(counts.iter().sum::<u32>(), 1000);
        assert!(counts[0] > 400 && counts[1] > 400);

        // A CNOT with the same control and target, and an unknown kind, are refused with the operation's index.
        ql_input(6);
        engine().input.copy_from_slice(&[3, 0, 0, 6, 1, 1]);
        assert_eq!(ql_simulate(2, 20, 100), 5);
        assert_eq!(ql_error_index(), 1);
        assert_eq!(ql_state_len(), 0);
        ql_input(3);
        engine().input.copy_from_slice(&[9, 0, 0]);
        assert_eq!(ql_simulate(1, 20, 100), 7);
        assert_eq!(ql_error_index(), 0);

        // The limits given by the caller apply, and never more than the hard caps.
        ql_input(0);
        assert_eq!(ql_simulate(13, 12, 100), 2);
        assert_eq!(ql_simulate(21, 99, 100), 2);
        assert_eq!(ql_error_index(), u32::MAX);
        assert!(ql_input(MAX_OPERATIONS as u32 * 3 + 3).is_null());
    }
}
