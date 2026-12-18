# Numerical limitations

Quantum Lab simulates quantum circuits on an ordinary computer, with ordinary floating-point arithmetic. This page
explains what that means for the size of circuits and for the precision of the numbers you see.

## Classical simulation, not quantum hardware

The simulator stores every amplitude of the state explicitly. A real quantum computer does not do this, and a
classical simulation is not a quantum computer: it runs no faster than the arithmetic it performs, its cost grows
exponentially with the number of qubits, and the results are exact up to rounding, with none of the noise, errors or
decoherence of real devices. Quantum Lab makes no claim of speed, of quantum advantage, or of predicting what a
particular quantum device would measure. It is a tool for learning how circuits transform states.

## Memory and the qubit limits

The state of `n` qubits has `2^n` complex amplitudes. Each takes 16 bytes (two `f64`), and the simulator also keeps
the outcome probabilities (8 bytes per outcome), the cumulative distribution for sampling (8 bytes) and the counts
(4 bytes):

| Qubits | Basis states | Amplitudes | About in all | Feels |
|---|---|---|---|---|
| 5 | 32 | 512 B | 1 KiB | instant |
| 10 | 1,024 | 16 KiB | 36 KiB | instant |
| 12 (default limit) | 4,096 | 64 KiB | 144 KiB | instant |
| 16 | 65,536 | 1 MiB | 2.3 MiB | fast |
| 20 (hard limit) | 1,048,576 | 16 MiB | 36 MiB | a noticeable pause for long circuits; sampling a million shots takes a moment |
| 30 | about 10^9 | 16 GiB | 36 GiB | not possible in a browser |

- **The default limit is 12 qubits.** Every result table stays readable, and every change simulates instantly on any
  device, also phones.
- **The hard limit is 20 qubits**, which *Settings* allows. It needs about 36 MiB, well within the memory a
  browser tab can use, and the module's memory is capped at 128 MiB so that a mistake cannot take more. Beyond 20
  qubits memory and time double with every qubit, and the tables would list up to a million rows, which helps
  nobody learn.
- The worker sends at most the 4,096 largest amplitudes and outcome probabilities to the page, so the tables stay
  usable for large registers; the tables say so and give the total number of non-zero entries.
- A circuit has at most 64 steps, and 1,280 operations. A simulation costs about `2^n` operations per gate, so the
  largest circuit takes roughly 64 × 20 × 2^20 ≈ 1.3 × 10^9 simple operations: a few seconds at most. It runs in a
  worker, so the page stays responsive, and it can be cancelled.
- Sampling is limited to 1,000,000 shots per run; each shot is a binary search over the outcomes.

If memory runs out anyway, the simulator reports *out of memory* instead of stopping, and the page asks for fewer
qubits.

## Rounding

Amplitudes are IEEE 754 double-precision numbers, with about 16 significant decimal digits.

- **Constants are rounded.** `1/√2` and `e^(iπ/4)` cannot be stored exactly, so `H·H` gives the identity only up to
  about `1e-16`, and a probability of one half may be shown internally as `0.4999999999999999`. The tables round to
  a few decimals, so this is never visible, except in the sum of all probabilities, which is shown with twelve
  decimals on purpose.
- **Errors grow slowly.** Each gate is unitary, so it does not amplify errors, but each one adds a rounding error of
  about `1e-16` per amplitude. The tests check that random circuits of 200 gates keep the squared norm within
  `1e-12` of 1.
- **Zero is a tolerance.** An amplitude that should cancel to zero may come out as `1e-17`. Amplitudes with
  `|a| < 1e-12` are treated as zero: they are not listed and no phase is shown for them, because the phase of a
  rounding error is meaningless.
- **Phases** near ±180° are shown as 180°, so that `−1` always reads as a phase of 180° and not sometimes −180°.
- **Comparison with Qiskit:** the tests require every amplitude to match Qiskit's exact state vectors within
  `1e-10`; the actual differences are rounding errors many orders of magnitude smaller.

## Sampling

Counts are random, but reproducible: the same seed gives the same counts in every browser. With `N` shots and an
outcome of probability `p`, the count has a standard deviation of `√(N·p·(1−p))`: with 1,000 shots of a fair coin,
expect 500 ± 16, and differences of up to about ±50 are normal. Increase the number of shots to see the
frequencies approach the probabilities. Try different seeds to see how the counts vary.

The generator is xoshiro256**: a fast statistical generator that passes the usual test suites, but not a
cryptographic one, and not a source of true quantum randomness. See [conventions.md](conventions.md#sampling).
