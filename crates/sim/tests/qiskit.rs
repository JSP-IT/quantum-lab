//! Compares the simulator with exact state vectors computed by Qiskit (scripts/reference/generate.py).
//!
//! Both use little-endian qubit order, so the amplitudes are compared index by index without reordering.

use quantum_lab_sim::{Circuit, Gate, Limits, Operation, marginal_probabilities, simulate};
use serde_json::Value;

const TOLERANCE: f64 = 1e-10;

fn fixture() -> Value {
    serde_json::from_str(include_str!("fixtures/qiskit-reference.json")).expect("the fixture is valid JSON")
}

fn as_usize(v: &Value) -> usize {
    v.as_u64().expect("an index") as usize
}

fn operation(op: &Value) -> Operation {
    let op = op.as_array().expect("an operation is an array");
    let name = op[0].as_str().expect("a gate name");
    if name == "cx" {
        return Operation::Cnot {
            control: as_usize(&op[1]),
            target: as_usize(&op[2]),
        };
    }
    Operation::Gate {
        gate: Gate::from_name(name).unwrap_or_else(|| panic!("unknown gate {name}")),
        target: as_usize(&op[1]),
    }
}

#[test]
fn matches_qiskit_state_vectors_and_probabilities() {
    let doc = fixture();
    let cases = doc["cases"].as_array().expect("cases");
    assert!(cases.len() >= 20, "the fixture has all the reference circuits");
    for case in cases {
        let name = case["name"].as_str().unwrap();
        let qubits = as_usize(&case["qubits"]);
        let mut ops: Vec<Operation> = case["operations"].as_array().unwrap().iter().map(operation).collect();
        let measured: Option<Vec<usize>> = case
            .get("measured")
            .map(|m| m.as_array().unwrap().iter().map(as_usize).collect());
        for &q in measured.iter().flatten() {
            ops.push(Operation::Measure { target: q });
        }
        let circuit = Circuit::new(qubits, ops, &Limits::default()).unwrap();
        let state = simulate(&circuit).unwrap();

        let expected = case["statevector"].as_array().unwrap();
        assert_eq!(expected.len(), 1 << qubits, "{name}: length");
        for (index, (got, want)) in state.amplitudes().iter().zip(expected).enumerate() {
            let re = want[0].as_f64().unwrap();
            let im = want[1].as_f64().unwrap();
            assert!(
                (got.re - re).abs() < TOLERANCE && (got.im - im).abs() < TOLERANCE,
                "{name}: amplitude {index} is {got:?}, Qiskit has ({re}, {im})"
            );
        }

        if let Some(measured) = measured {
            assert_eq!(circuit.measured_qubits(), measured, "{name}: measured qubits");
            let got = marginal_probabilities(&state, &measured).unwrap();
            let want: Vec<f64> = case["probabilities"]
                .as_array()
                .unwrap()
                .iter()
                .map(|p| p.as_f64().unwrap())
                .collect();
            assert_eq!(got.len(), want.len(), "{name}: outcomes");
            for (outcome, (g, w)) in got.iter().zip(&want).enumerate() {
                assert!(
                    (g - w).abs() < TOLERANCE,
                    "{name}: outcome {outcome} is {g}, Qiskit has {w}"
                );
            }
        }
    }
}

#[test]
fn the_fixture_names_its_generator() {
    let doc = fixture();
    assert_eq!(doc["generator"], "scripts/reference/generate.py");
    assert!(doc["qiskit"].as_str().unwrap().starts_with("2."));
}
