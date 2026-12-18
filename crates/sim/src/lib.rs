//! A small statevector simulator for educational quantum circuits.
//!
//! This crate is the simulation engine of Quantum Lab. It keeps the full state of up to [`MAX_QUBITS`] qubits as
//! `2^n` complex amplitudes of two `f64` each, applies the gates X, Y, Z, H, S, T and CNOT, computes the probabilities
//! of a measurement in the computational basis and samples measurement outcomes with a seeded pseudo-random number
//! generator, so that the same seed always gives the same counts.
//!
//! It is a classical simulation: it runs on an ordinary computer, the memory and time it needs double with every
//! qubit, and it makes no claim of speed or of any quantum advantage.
//!
//! # Conventions
//!
//! - **Qubit order (little-endian):** qubit 0 is the least significant bit of a basis index. The basis state with
//!   index `k` is `|b(n-1) … b1 b0⟩`, where `b_j` is bit `j` of `k`; qubit 0 is written last. This is the convention of
//!   Qiskit, and Quantum Lab labels its basis states the same way.
//! - **CNOT:** flips the target qubit when the control qubit is 1.
//! - **Measurement** is terminal: a measured qubit takes no further gates. Measurements do not change the state
//!   vector; they choose which qubits the probabilities and samples are reported for.
//!
//! The full conventions, with the gate matrices, are in `docs/conventions.md`.
//!
//! # Example
//!
//! ```
//! use quantum_lab_sim::{Circuit, Gate, Limits, Operation, simulate};
//!
//! let bell = Circuit::new(
//!     2,
//!     vec![
//!         Operation::Gate { gate: Gate::H, target: 0 },
//!         Operation::Cnot { control: 0, target: 1 },
//!     ],
//!     &Limits::default(),
//! )
//! .unwrap();
//! let state = simulate(&bell).unwrap();
//! let p = state.probabilities();
//! assert!((p[0b00] - 0.5).abs() < 1e-12 && (p[0b11] - 0.5).abs() < 1e-12);
//! ```

#![deny(unsafe_code)]
#![warn(missing_docs)]

mod abi;
pub mod circuit;
pub mod complex;
pub mod gates;
pub mod measure;
pub mod rng;
pub mod state;

pub use circuit::{Circuit, Limits, MAX_OPERATIONS, MAX_QUBITS, Operation, SimError};
pub use complex::Complex;
pub use gates::{Gate, Matrix2};
pub use measure::{Sampler, marginal_probabilities, sample_counts};
pub use rng::{SplitMix64, Xoshiro256StarStar};
pub use state::{StateVector, simulate};
