//! Gate matrices: unitarity and the identities the educational examples rely on.

use quantum_lab_sim::gates::{dagger, mat_mul, max_diff};
use quantum_lab_sim::{Complex, Gate, Matrix2};
use std::f64::consts::{FRAC_1_SQRT_2, FRAC_PI_4};

const EPS: f64 = 1e-15;
const I2: Matrix2 = [[Complex::ONE, Complex::ZERO], [Complex::ZERO, Complex::ONE]];

fn m(g: Gate) -> Matrix2 {
    g.matrix()
}

fn scale(a: &Matrix2, s: Complex) -> Matrix2 {
    [[a[0][0] * s, a[0][1] * s], [a[1][0] * s, a[1][1] * s]]
}

#[test]
fn every_gate_is_unitary() {
    for g in Gate::ALL {
        let u = m(g);
        assert!(max_diff(&mat_mul(&dagger(&u), &u), &I2) < EPS, "{g:?}†{g:?} ≠ I");
        assert!(max_diff(&mat_mul(&u, &dagger(&u)), &I2) < EPS, "{g:?}{g:?}† ≠ I");
    }
}

#[test]
fn the_matrices_are_the_documented_ones() {
    let o = Complex::ZERO;
    let l = Complex::ONE;
    let i = Complex::I;
    let h = Complex::new(FRAC_1_SQRT_2, 0.0);
    assert_eq!(m(Gate::X), [[o, l], [l, o]]);
    assert_eq!(m(Gate::Y), [[o, -i], [i, o]]);
    assert_eq!(m(Gate::Z), [[l, o], [o, -l]]);
    assert_eq!(m(Gate::H), [[h, h], [h, -h]]);
    assert_eq!(m(Gate::S), [[l, o], [o, i]]);
    let t = m(Gate::T);
    assert!(max_diff(&t, &[[l, o], [o, Complex::new(FRAC_PI_4.cos(), FRAC_PI_4.sin())]]) < EPS);
}

#[test]
fn pauli_gates_and_hadamard_are_their_own_inverse() {
    for g in [Gate::X, Gate::Y, Gate::Z, Gate::H] {
        assert!(max_diff(&mat_mul(&m(g), &m(g)), &I2) < EPS, "{g:?}² ≠ I");
    }
}

#[test]
fn interference_identities() {
    // H·Z·H = X and H·X·H = Z: a phase flip between two Hadamards is a bit flip, and the other way round.
    let hzh = mat_mul(&m(Gate::H), &mat_mul(&m(Gate::Z), &m(Gate::H)));
    assert!(max_diff(&hzh, &m(Gate::X)) < EPS);
    let hxh = mat_mul(&m(Gate::H), &mat_mul(&m(Gate::X), &m(Gate::H)));
    assert!(max_diff(&hxh, &m(Gate::Z)) < EPS);
}

#[test]
fn phase_gates_build_on_each_other() {
    // T² = S, S² = Z, T⁸ = I.
    assert!(max_diff(&mat_mul(&m(Gate::T), &m(Gate::T)), &m(Gate::S)) < EPS);
    assert!(max_diff(&mat_mul(&m(Gate::S), &m(Gate::S)), &m(Gate::Z)) < EPS);
    let mut p = I2;
    for _ in 0..8 {
        p = mat_mul(&p, &m(Gate::T));
    }
    assert!(max_diff(&p, &I2) < 1e-14);
}

#[test]
fn pauli_products() {
    // X·Y = iZ, Y·Z = iX, Z·X = iY.
    let i = Complex::I;
    assert!(max_diff(&mat_mul(&m(Gate::X), &m(Gate::Y)), &scale(&m(Gate::Z), i)) < EPS);
    assert!(max_diff(&mat_mul(&m(Gate::Y), &m(Gate::Z)), &scale(&m(Gate::X), i)) < EPS);
    assert!(max_diff(&mat_mul(&m(Gate::Z), &m(Gate::X)), &scale(&m(Gate::Y), i)) < EPS);
}

#[test]
fn names_and_codes_round_trip() {
    for (code, g) in Gate::ALL.into_iter().enumerate() {
        assert_eq!(Gate::from_name(g.name()), Some(g));
        assert_eq!(Gate::from_code(code as u32), Some(g));
    }
    assert_eq!(Gate::from_name("cx"), None);
    assert_eq!(Gate::from_name("H"), None);
    assert_eq!(Gate::from_code(6), None);
}
