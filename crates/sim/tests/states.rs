//! States of whole circuits: normalisation, Bell and GHZ states, interference, qubit order and invalid circuits.

use quantum_lab_sim::{
    Circuit, Complex, Gate, Limits, MAX_QUBITS, Operation, SimError, StateVector, Xoshiro256StarStar, simulate,
};
use std::f64::consts::FRAC_1_SQRT_2;

const EPS: f64 = 1e-12;

fn g(gate: Gate, target: usize) -> Operation {
    Operation::Gate { gate, target }
}

fn cx(control: usize, target: usize) -> Operation {
    Operation::Cnot { control, target }
}

fn run(qubits: usize, ops: Vec<Operation>) -> StateVector {
    simulate(&Circuit::new(qubits, ops, &Limits::default()).unwrap()).unwrap()
}

fn assert_state(state: &StateVector, expected: &[(usize, Complex)]) {
    for (index, amplitude) in state.amplitudes().iter().enumerate() {
        let want = expected
            .iter()
            .find(|(i, _)| *i == index)
            .map_or(Complex::ZERO, |(_, a)| *a);
        assert!(
            amplitude.max_diff(want) < EPS,
            "amplitude {index}: got {amplitude:?}, expected {want:?}"
        );
    }
}

#[test]
fn starts_in_the_all_zero_state() {
    let state = StateVector::zero(3).unwrap();
    assert_eq!(state.amplitudes().len(), 8);
    assert_state(&state, &[(0, Complex::ONE)]);
}

#[test]
fn bell_state() {
    // H on q0, then CNOT q0 → q1: (|00⟩ + |11⟩)/√2.
    let state = run(2, vec![g(Gate::H, 0), cx(0, 1)]);
    let r = Complex::new(FRAC_1_SQRT_2, 0.0);
    assert_state(&state, &[(0b00, r), (0b11, r)]);
}

#[test]
fn ghz_state() {
    // (|000⟩ + |111⟩)/√2, and the same with five qubits.
    let r = Complex::new(FRAC_1_SQRT_2, 0.0);
    let state = run(3, vec![g(Gate::H, 0), cx(0, 1), cx(1, 2)]);
    assert_state(&state, &[(0b000, r), (0b111, r)]);
    let state = run(5, vec![g(Gate::H, 0), cx(0, 1), cx(0, 2), cx(0, 3), cx(0, 4)]);
    assert_state(&state, &[(0, r), (31, r)]);
}

#[test]
fn hadamard_twice_is_the_identity() {
    // The two paths to |1⟩ cancel (destructive interference) and the paths to |0⟩ add up.
    let state = run(1, vec![g(Gate::H, 0), g(Gate::H, 0)]);
    assert_state(&state, &[(0, Complex::ONE)]);
}

#[test]
fn hadamard_z_hadamard_is_a_bit_flip() {
    let state = run(1, vec![g(Gate::H, 0), g(Gate::Z, 0), g(Gate::H, 0)]);
    assert_state(&state, &[(1, Complex::ONE)]);
    // The probability of |1⟩ is 1 up to rounding: (1/√2)² + (1/√2)² is 1.0000000000000004 in floating point.
    let p = state.probabilities();
    assert!(p[0].abs() < EPS && (p[1] - 1.0).abs() < EPS);
}

#[test]
fn qubit_zero_is_the_least_significant_bit() {
    // X on q0 of three qubits gives |001⟩, the basis state with index 1; X on q2 gives |100⟩, index 4.
    assert_state(&run(3, vec![g(Gate::X, 0)]), &[(1, Complex::ONE)]);
    assert_state(&run(3, vec![g(Gate::X, 2)]), &[(4, Complex::ONE)]);
}

#[test]
fn cnot_flips_the_target_only_when_the_control_is_one() {
    // |q1 q0⟩: control q0 = 0 leaves |00⟩; X on q0 then CNOT q0 → q1 gives |11⟩; CNOT q1 → q0 with q1 = 0 does nothing.
    assert_state(&run(2, vec![cx(0, 1)]), &[(0b00, Complex::ONE)]);
    assert_state(&run(2, vec![g(Gate::X, 0), cx(0, 1)]), &[(0b11, Complex::ONE)]);
    assert_state(&run(2, vec![g(Gate::X, 0), cx(1, 0)]), &[(0b01, Complex::ONE)]);
    // Control and target in the other direction: X on q1, CNOT q1 → q0 gives |11⟩.
    assert_state(&run(2, vec![g(Gate::X, 1), cx(1, 0)]), &[(0b11, Complex::ONE)]);
    // Qubits that are not adjacent: control q2, target q0 of three qubits.
    assert_state(&run(3, vec![g(Gate::X, 2), cx(2, 0)]), &[(0b101, Complex::ONE)]);
}

#[test]
fn phase_gates_change_phases_not_probabilities() {
    let state = run(1, vec![g(Gate::H, 0), g(Gate::S, 0)]);
    let r = FRAC_1_SQRT_2;
    assert_state(&state, &[(0, Complex::new(r, 0.0)), (1, Complex::new(0.0, r))]);
    let p = state.probabilities();
    assert!((p[0] - 0.5).abs() < EPS && (p[1] - 0.5).abs() < EPS);
    let state = run(1, vec![g(Gate::X, 0), g(Gate::Y, 0)]);
    // Y|1⟩ = −i|0⟩.
    assert_state(&state, &[(0, Complex::new(0.0, -1.0))]);
}

#[test]
fn random_circuits_keep_the_state_normalised() {
    let mut rng = Xoshiro256StarStar::from_seed(2026);
    for qubits in 1..=10 {
        let mut ops = Vec::new();
        for _ in 0..200 {
            let a = (rng.next_u64() % qubits as u64) as usize;
            let kind = rng.next_u64() % 7;
            if kind == 6 && qubits > 1 {
                let b = (a + 1 + (rng.next_u64() % (qubits as u64 - 1)) as usize) % qubits;
                ops.push(cx(a, b));
            } else {
                ops.push(g(Gate::ALL[(kind % 6) as usize], a));
            }
        }
        let state = run(qubits, ops);
        assert!(
            (state.norm_sqr() - 1.0).abs() < 1e-12,
            "{qubits} qubits: norm² = {}",
            state.norm_sqr()
        );
    }
}

#[test]
fn simulates_the_largest_allowed_circuit() {
    let ops = (0..MAX_QUBITS).map(|q| g(Gate::H, q)).collect();
    let state = run(MAX_QUBITS, ops);
    assert_eq!(state.amplitudes().len(), 1 << MAX_QUBITS);
    let expected = 1.0 / (1u64 << MAX_QUBITS) as f64;
    assert!(state.probabilities().iter().all(|p| (p - expected).abs() < 1e-15));
}

#[test]
fn refuses_invalid_circuits() {
    let limits = Limits::default();
    assert_eq!(Circuit::new(0, vec![], &limits), Err(SimError::NoQubits));
    assert_eq!(
        Circuit::new(21, vec![], &limits),
        Err(SimError::TooManyQubits { qubits: 21, max: 20 })
    );
    let small = Limits {
        max_qubits: 4,
        max_operations: 2,
    };
    assert_eq!(
        Circuit::new(5, vec![], &small),
        Err(SimError::TooManyQubits { qubits: 5, max: 4 })
    );
    assert_eq!(
        Circuit::new(2, vec![g(Gate::H, 0); 3], &small),
        Err(SimError::TooManyOperations { count: 3, max: 2 })
    );
    // A limit above the hard cap is clamped to it.
    let huge = Limits {
        max_qubits: 64,
        max_operations: usize::MAX,
    };
    assert_eq!(
        Circuit::new(21, vec![], &huge),
        Err(SimError::TooManyQubits { qubits: 21, max: 20 })
    );
    assert_eq!(
        Circuit::new(2, vec![g(Gate::H, 0), g(Gate::X, 2)], &limits),
        Err(SimError::QubitOutOfRange { index: 1, qubit: 2 })
    );
    assert_eq!(
        Circuit::new(2, vec![cx(0, 2)], &limits),
        Err(SimError::QubitOutOfRange { index: 0, qubit: 2 })
    );
    assert_eq!(
        Circuit::new(2, vec![cx(1, 1)], &limits),
        Err(SimError::SameControlAndTarget { index: 0 })
    );
    assert_eq!(
        Circuit::new(2, vec![Operation::Measure { target: 0 }, cx(1, 0)], &limits),
        Err(SimError::AfterMeasurement { index: 1, qubit: 0 })
    );
    assert_eq!(
        Circuit::new(
            2,
            vec![Operation::Measure { target: 1 }, Operation::Measure { target: 1 }],
            &limits
        ),
        Err(SimError::AfterMeasurement { index: 1, qubit: 1 })
    );
    assert_eq!(
        StateVector::zero(21),
        Err(SimError::TooManyQubits { qubits: 21, max: 20 })
    );
}

#[test]
fn errors_have_codes_and_messages() {
    let e = SimError::SameControlAndTarget { index: 3 };
    assert_eq!(e.code(), 5);
    assert_eq!(e.operation_index(), Some(3));
    assert_eq!(e.to_string(), "operation 3 is a CNOT with the same control and target");
    assert_eq!(SimError::OutOfMemory.operation_index(), None);
}

#[test]
fn measured_qubits_are_listed_in_ascending_order() {
    let limits = Limits::default();
    let c = Circuit::new(
        3,
        vec![
            g(Gate::H, 0),
            Operation::Measure { target: 2 },
            Operation::Measure { target: 0 },
        ],
        &limits,
    )
    .unwrap();
    assert_eq!(c.measured_qubits(), vec![0, 2]);
    let c = Circuit::new(3, vec![g(Gate::H, 0)], &limits).unwrap();
    assert_eq!(c.measured_qubits(), vec![0, 1, 2]);
}
