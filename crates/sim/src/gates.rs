//! The single-qubit gates and their matrices.
//!
//! Each matrix acts on the column vector `(α, β)` of the state `α|0⟩ + β|1⟩`; row `r`, column `c` is `⟨r|U|c⟩`.

use crate::complex::Complex;
use std::f64::consts::{FRAC_1_SQRT_2, FRAC_PI_4};

/// A 2×2 complex matrix, `m[row][column]`.
pub type Matrix2 = [[Complex; 2]; 2];

/// A single-qubit gate. CNOT, the only two-qubit gate, is [`crate::Operation::Cnot`].
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub enum Gate {
    /// Pauli-X (NOT): `[[0, 1], [1, 0]]`.
    X,
    /// Pauli-Y: `[[0, −i], [i, 0]]`.
    Y,
    /// Pauli-Z: `[[1, 0], [0, −1]]`.
    Z,
    /// Hadamard: `(1/√2)·[[1, 1], [1, −1]]`.
    H,
    /// Phase gate S = √Z: `[[1, 0], [0, i]]`.
    S,
    /// T = √S: `[[1, 0], [0, e^(iπ/4)]]`.
    T,
}

impl Gate {
    /// All single-qubit gates, in the order of their codes.
    pub const ALL: [Gate; 6] = [Gate::X, Gate::Y, Gate::Z, Gate::H, Gate::S, Gate::T];

    /// The matrix of the gate.
    pub fn matrix(self) -> Matrix2 {
        const O: Complex = Complex::ZERO;
        const L: Complex = Complex::ONE;
        let h = Complex::new(FRAC_1_SQRT_2, 0.0);
        match self {
            Gate::X => [[O, L], [L, O]],
            Gate::Y => [[O, -Complex::I], [Complex::I, O]],
            Gate::Z => [[L, O], [O, -L]],
            Gate::H => [[h, h], [h, -h]],
            Gate::S => [[L, O], [O, Complex::I]],
            Gate::T => [[L, O], [O, Complex::from_polar(1.0, FRAC_PI_4)]],
        }
    }

    /// The lowercase name used in circuit files and by Qiskit: `x`, `y`, `z`, `h`, `s` or `t`.
    pub fn name(self) -> &'static str {
        match self {
            Gate::X => "x",
            Gate::Y => "y",
            Gate::Z => "z",
            Gate::H => "h",
            Gate::S => "s",
            Gate::T => "t",
        }
    }

    /// The gate with a lowercase name, or `None` for any other name.
    pub fn from_name(name: &str) -> Option<Gate> {
        Gate::ALL.into_iter().find(|g| g.name() == name)
    }

    /// The gate with a numeric code (0 = X … 5 = T) of the WebAssembly interface.
    pub fn from_code(code: u32) -> Option<Gate> {
        Gate::ALL.get(usize::try_from(code).ok()?).copied()
    }
}

/// The product `a·b` of two 2×2 matrices.
pub fn mat_mul(a: &Matrix2, b: &Matrix2) -> Matrix2 {
    let mut out = [[Complex::ZERO; 2]; 2];
    for (r, row) in out.iter_mut().enumerate() {
        for (c, cell) in row.iter_mut().enumerate() {
            *cell = a[r][0] * b[0][c] + a[r][1] * b[1][c];
        }
    }
    out
}

/// The conjugate transpose `a†`.
pub fn dagger(a: &Matrix2) -> Matrix2 {
    [[a[0][0].conj(), a[1][0].conj()], [a[0][1].conj(), a[1][1].conj()]]
}

/// The largest element-wise difference of two matrices.
pub fn max_diff(a: &Matrix2, b: &Matrix2) -> f64 {
    let mut d: f64 = 0.0;
    for r in 0..2 {
        for c in 0..2 {
            d = d.max(a[r][c].max_diff(b[r][c]));
        }
    }
    d
}
