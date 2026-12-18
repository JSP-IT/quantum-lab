//! Measurement in the computational basis: outcome probabilities and seeded sampling.
//!
//! An outcome of measuring the qubits `m_0 < m_1 < … < m_(k-1)` is a number whose bit `j` is the value of qubit
//! `m_j`, so the measured qubits keep the little-endian order of the state vector. With every qubit measured, the
//! outcome is the basis index itself.

use crate::circuit::SimError;
use crate::rng::Xoshiro256StarStar;
use crate::state::StateVector;

/// The probabilities of the `2^k` outcomes of measuring `measured` (distinct qubits, ascending), summed over the
/// qubits that are not measured.
pub fn marginal_probabilities(state: &StateVector, measured: &[usize]) -> Result<Vec<f64>, SimError> {
    if measured.is_empty() || measured.windows(2).any(|w| w[0] >= w[1]) {
        return Err(SimError::InvalidRequest);
    }
    if let Some(&qubit) = measured.iter().find(|&&q| q >= state.qubits()) {
        return Err(SimError::QubitOutOfRange { index: 0, qubit });
    }
    let len = 1usize << measured.len();
    let mut out = Vec::new();
    out.try_reserve_exact(len).map_err(|_| SimError::OutOfMemory)?;
    out.resize(len, 0.0);
    let all = measured.len() == state.qubits();
    for (index, amplitude) in state.amplitudes().iter().enumerate() {
        let outcome = if all { index } else { outcome_of(index, measured) };
        out[outcome] += amplitude.norm_sqr();
    }
    Ok(out)
}

/// The outcome bits of a basis index for the measured qubits.
fn outcome_of(index: usize, measured: &[usize]) -> usize {
    measured
        .iter()
        .enumerate()
        .fold(0, |acc, (bit, &qubit)| acc | (((index >> qubit) & 1) << bit))
}

/// Draws measurement outcomes from a probability distribution, reproducibly from a seed.
///
/// Each shot takes one uniform number `u` in `[0, 1)` from [`Xoshiro256StarStar`] and returns the first outcome whose
/// cumulative probability exceeds `u · total` (a binary search). Outcomes with probability 0 are never drawn. Shots
/// can be drawn in any number of batches: the counts depend only on the seed and the total number of shots.
#[derive(Clone, Debug)]
pub struct Sampler {
    cumulative: Vec<f64>,
    rng: Xoshiro256StarStar,
}

impl Sampler {
    /// A sampler for these probabilities. They must be finite, non-negative and not all zero; they are normalised by
    /// their sum, so rounding errors in the last digits do not matter.
    pub fn new(probabilities: &[f64], seed: u64) -> Result<Self, SimError> {
        let mut cumulative = Vec::new();
        cumulative
            .try_reserve_exact(probabilities.len())
            .map_err(|_| SimError::OutOfMemory)?;
        let mut total = 0.0;
        for &p in probabilities {
            if !p.is_finite() || p < 0.0 {
                return Err(SimError::InvalidRequest);
            }
            total += p;
            cumulative.push(total);
        }
        if total <= 0.0 {
            return Err(SimError::InvalidRequest);
        }
        Ok(Sampler {
            cumulative,
            rng: Xoshiro256StarStar::from_seed(seed),
        })
    }

    /// The number of possible outcomes.
    pub fn outcomes(&self) -> usize {
        self.cumulative.len()
    }

    /// Draws one outcome.
    pub fn sample(&mut self) -> usize {
        let total = *self.cumulative.last().expect("a sampler has outcomes");
        let x = self.rng.next_f64() * total;
        let i = self.cumulative.partition_point(|&c| c <= x);
        // x < total, so an outcome is always found; the guard only protects against a NaN.
        i.min(self.cumulative.len() - 1)
    }

    /// Draws `shots` outcomes and adds them to `counts` (one counter per outcome).
    ///
    /// # Panics
    ///
    /// When `counts` is shorter than the number of outcomes.
    pub fn sample_into(&mut self, shots: usize, counts: &mut [u32]) {
        assert!(counts.len() >= self.outcomes(), "one counter per outcome is needed");
        for _ in 0..shots {
            let outcome = self.sample();
            counts[outcome] = counts[outcome].saturating_add(1);
        }
    }
}

/// The counts of `shots` outcomes drawn from `probabilities` with `seed`.
pub fn sample_counts(probabilities: &[f64], shots: usize, seed: u64) -> Result<Vec<u32>, SimError> {
    let mut sampler = Sampler::new(probabilities, seed)?;
    let mut counts = vec![0u32; probabilities.len()];
    sampler.sample_into(shots, &mut counts);
    Ok(counts)
}
