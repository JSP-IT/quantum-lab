//! Measurement probabilities and seeded sampling, with statistical tolerances.
//!
//! The sampler is deterministic for a seed, so these tests always draw the same numbers; the tolerances still follow
//! from the statistics, so that they also hold for other seeds and catch a biased sampler.

use quantum_lab_sim::{
    Circuit, Gate, Limits, Operation, Sampler, SimError, StateVector, marginal_probabilities, sample_counts, simulate,
};

fn g(gate: Gate, target: usize) -> Operation {
    Operation::Gate { gate, target }
}

fn state(qubits: usize, ops: Vec<Operation>) -> StateVector {
    simulate(&Circuit::new(qubits, ops, &Limits::default()).unwrap()).unwrap()
}

/// Five standard deviations of a binomial count.
fn tolerance(shots: usize, p: f64) -> f64 {
    5.0 * (shots as f64 * p * (1.0 - p)).sqrt()
}

#[test]
fn bell_counts_are_split_between_00_and_11() {
    let probabilities = state(2, vec![g(Gate::H, 0), Operation::Cnot { control: 0, target: 1 }]).probabilities();
    for seed in [0, 1, 42, 2026, u64::MAX] {
        let shots = 100_000;
        let counts = sample_counts(&probabilities, shots, seed).unwrap();
        assert_eq!(counts[0b01], 0, "seed {seed}: 01 has probability 0");
        assert_eq!(counts[0b10], 0, "seed {seed}: 10 has probability 0");
        assert_eq!(counts[0b00] + counts[0b11], shots as u32);
        let diff = (f64::from(counts[0b00]) - shots as f64 / 2.0).abs();
        assert!(diff < tolerance(shots, 0.5), "seed {seed}: {counts:?}");
    }
}

#[test]
fn uniform_distribution_passes_a_chi_squared_test() {
    // H on four qubits: 16 outcomes of probability 1/16. With 15 degrees of freedom, χ² exceeds 37.7 with
    // probability 0.001.
    let probabilities = state(4, (0..4).map(|q| g(Gate::H, q)).collect()).probabilities();
    let shots = 160_000;
    let counts = sample_counts(&probabilities, shots, 7).unwrap();
    let expected = shots as f64 / 16.0;
    let chi2: f64 = counts
        .iter()
        .map(|&c| (f64::from(c) - expected).powi(2) / expected)
        .sum();
    assert!(chi2 < 37.7, "χ² = {chi2}, counts {counts:?}");
}

#[test]
fn uneven_distribution_matches_its_probabilities() {
    // T and H on one qubit: P(0) = cos²(π/8) ≈ 0.854 after H·T·H.
    let probabilities = state(1, vec![g(Gate::H, 0), g(Gate::T, 0), g(Gate::H, 0)]).probabilities();
    let p0 = (std::f64::consts::PI / 8.0).cos().powi(2);
    assert!((probabilities[0] - p0).abs() < 1e-12);
    let shots = 50_000;
    let counts = sample_counts(&probabilities, shots, 99).unwrap();
    assert!((f64::from(counts[0]) - shots as f64 * p0).abs() < tolerance(shots, p0));
}

#[test]
fn the_same_seed_gives_the_same_counts_in_any_batches() {
    let probabilities = state(3, (0..3).map(|q| g(Gate::H, q)).collect()).probabilities();
    let once = sample_counts(&probabilities, 10_000, 1234).unwrap();
    let mut sampler = Sampler::new(&probabilities, 1234).unwrap();
    let mut batched = vec![0u32; 8];
    for batch in [1, 999, 4000, 5000] {
        sampler.sample_into(batch, &mut batched);
    }
    assert_eq!(once, batched);
    assert_eq!(once, sample_counts(&probabilities, 10_000, 1234).unwrap());
    assert_ne!(once, sample_counts(&probabilities, 10_000, 1235).unwrap());
}

#[test]
fn certain_outcomes_are_always_drawn() {
    let probabilities = state(2, vec![g(Gate::X, 1)]).probabilities();
    let counts = sample_counts(&probabilities, 1000, 5).unwrap();
    assert_eq!(counts, vec![0, 0, 1000, 0]);
}

#[test]
fn marginal_probabilities_sum_over_unmeasured_qubits() {
    // |q2 q1 q0⟩ = H on q0, X on q2: (|100⟩ + |101⟩)/√2.
    let s = state(3, vec![g(Gate::H, 0), g(Gate::X, 2)]);
    // Measuring q0 and q2: outcome bit 0 = q0, bit 1 = q2 → outcomes 0b10 and 0b11.
    let p = marginal_probabilities(&s, &[0, 2]).unwrap();
    assert_eq!(p.len(), 4);
    assert!((p[0b10] - 0.5).abs() < 1e-12 && (p[0b11] - 0.5).abs() < 1e-12);
    // Measuring only q2: certainly 1.
    let p = marginal_probabilities(&s, &[2]).unwrap();
    assert!((p[1] - 1.0).abs() < 1e-12 && p[0].abs() < 1e-12);
    // Measuring every qubit gives the probabilities of the basis states.
    assert_eq!(marginal_probabilities(&s, &[0, 1, 2]).unwrap(), s.probabilities());
    assert_eq!(marginal_probabilities(&s, &[2, 0]), Err(SimError::InvalidRequest));
    assert_eq!(marginal_probabilities(&s, &[]), Err(SimError::InvalidRequest));
    assert_eq!(
        marginal_probabilities(&s, &[3]),
        Err(SimError::QubitOutOfRange { index: 0, qubit: 3 })
    );
}

#[test]
fn refuses_invalid_distributions() {
    assert!(Sampler::new(&[0.0, 0.0], 1).is_err());
    assert!(Sampler::new(&[0.5, -0.1], 1).is_err());
    assert!(Sampler::new(&[f64::NAN, 1.0], 1).is_err());
    // Rounding errors in the sum do not matter: the distribution is normalised by its total.
    let counts = sample_counts(&[0.5 + 1e-15, 0.5], 10, 3).unwrap();
    assert_eq!(counts.iter().sum::<u32>(), 10);
}
