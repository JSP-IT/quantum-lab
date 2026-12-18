# Conventions

These are the conventions of the simulator (`crates/sim`) and of everything the web app shows. They are the same as
Qiskit's, and the simulator is tested against state vectors computed by Qiskit (see
[architecture.md](architecture.md#testing)).

## Qubit order and basis labels (little-endian)

Qubit 0 is the **least significant bit** of a basis index. With `n` qubits, the state vector has `2^n` amplitudes,
and the amplitude with index `k` belongs to the basis state

```
|b(n-1) … b1 b0⟩   where b_j = bit j of k
```

so **qubit 0 is the rightmost digit** of a label. Examples with three qubits:

| Index | Label | Meaning |
|---|---|---|
| 0 | `|000⟩` | every qubit 0 |
| 1 | `|001⟩` | q0 = 1, q1 = 0, q2 = 0 |
| 4 | `|100⟩` | q2 = 1, the others 0 |
| 6 | `|110⟩` | q1 = 1 and q2 = 1 |

The *Qubit order* example applies X to q0 of three qubits and gives `|001⟩`, index 1. The editor draws q0 at the
top, and the labels of the result tables are always written `|q(n-1) … q1 q0⟩`; the pages say so next to the tables.

Some textbooks write the first qubit on the left (big-endian). Their `|01⟩` is `|10⟩` here. Read the qubit numbers,
not the position, when comparing.

## Gates

Every single-qubit gate is a 2 × 2 unitary matrix `U` acting on one qubit. In the basis `|0⟩, |1⟩`:

| Gate | Matrix | Effect on the basis states |
|---|---|---|
| X (Pauli-X, NOT) | `[[0, 1], [1, 0]]` | `|0⟩ → |1⟩`, `|1⟩ → |0⟩` |
| Y (Pauli-Y) | `[[0, −i], [i, 0]]` | `|0⟩ → i|1⟩`, `|1⟩ → −i|0⟩` |
| Z (Pauli-Z) | `[[1, 0], [0, −1]]` | `|0⟩ → |0⟩`, `|1⟩ → −|1⟩` |
| H (Hadamard) | `(1/√2) [[1, 1], [1, −1]]` | `|0⟩ → |+⟩ = (|0⟩ + |1⟩)/√2`, `|1⟩ → |−⟩ = (|0⟩ − |1⟩)/√2` |
| S (phase, √Z) | `[[1, 0], [0, i]]` | `|1⟩ → i|1⟩` |
| T (π/8, √S) | `[[1, 0], [0, e^(iπ/4)]]` | `|1⟩ → e^(iπ/4)|1⟩` |

Matrices are written row by row: `[[u00, u01], [u10, u11]]`, and `U|0⟩` is the first column. Applying `U` to qubit
`q` updates every pair of amplitudes whose indices differ only in bit `q`:

```
a'(k with bit q = 0) = u00 · a(k with bit q = 0) + u01 · a(k with bit q = 1)
a'(k with bit q = 1) = u10 · a(k with bit q = 0) + u11 · a(k with bit q = 1)
```

On the whole register this is the matrix `I ⊗ … ⊗ U ⊗ … ⊗ I`, with `U` in the position of qubit `q` counted from
the right.

The matrices are exactly those of Qiskit's `XGate`, `YGate`, `ZGate`, `HGate`, `SGate` and `TGate`, without any
global phase. Global phases do not change probabilities, but they do show in the state vector table, so the same
convention matters for the comparison with Qiskit.

## CNOT

CNOT (controlled-NOT, `cx`) has a **control** and a **target** qubit: it flips the target when the control is 1, and
does nothing when the control is 0. It swaps the amplitudes of every pair of basis states that have the control bit
1 and differ only in the target bit. The control and the target can be any two different qubits, in either order;
the editor draws the control as a dot, the target as ⊕ and a line between them, and the qubits in between cannot
hold another operation in the same step.

With control q0 and target q1 (the Bell circuit), in the order `|q1 q0⟩`:

| Before | After |
|---|---|
| `|00⟩` | `|00⟩` |
| `|01⟩` | `|11⟩` |
| `|10⟩` | `|10⟩` |
| `|11⟩` | `|01⟩` |

This is Qiskit's `qc.cx(control, target)`.

## Steps and order of operations

A circuit is a grid of qubits and steps (columns). Operations in one step act on separate qubits, so they commute and
their order inside the step does not matter; the simulator applies them step by step, and within a step from the
lowest qubit up. Empty steps do nothing.

## Measurement

Measurement is in the **computational basis** (`|0⟩` / `|1⟩`) and is **terminal**: a qubit that has been measured
takes no further gates, CNOT controls or targets, or a second measurement. With this rule a measurement does not
change the probabilities of anything after it, so the simulator keeps the state vector as it is before measurement
and computes outcome probabilities from it.

- **Which qubits are measured.** The qubits that have a measurement (`M`). If the circuit has no measurement at all,
  every qubit is measured. The results say which qubits were measured.
- **Outcome labels.** With measured qubits `m_0 < m_1 < … < m_(k-1)`, an outcome is a `k`-bit number whose bit `j`
  is the value of `m_j`, written like a basis label: `|m_(k-1) … m_0⟩`. The measured qubits keep their little-endian
  order, and with every qubit measured the outcome is the basis index. This is how Qiskit orders the bits of a
  classical register when qubit `m_j` is measured into bit `j`.
- **Probabilities.** `P(outcome) = Σ |a_k|²` over the basis states `k` whose measured bits give that outcome (the
  Born rule, summed over the qubits that are not measured).

## Sampling

*Run shots* draws simulated measurement outcomes from these probabilities:

- **Generator:** xoshiro256** 1.0 (Blackman and Vigna), its 256-bit state filled from the seed with SplitMix64, as the
  authors recommend. The seed is an integer from 0 to 4,294,967,295 in the app (the simulator accepts any 64-bit
  seed). xoshiro256** is a statistical generator, not a cryptographic one, which is right for simulation.
- **Uniform numbers:** `u = (x >> 11) · 2^-53`, the top 53 bits of an output, so `0 ≤ u < 1`.
- **One shot:** the outcome is the first index of the cumulative distribution whose running sum exceeds `u · total`,
  where `total` is the sum of all outcome probabilities (1 up to rounding), found with a binary search. Outcomes with
  probability 0 are never drawn.
- **Reproducibility:** the same circuit, number of shots and seed always give the same counts, on every platform and
  in every browser: only integer arithmetic, one exact multiplication and the same sums in the same order are used.
  Shots are drawn in batches (50,000 at a time) so that the app can report progress and be cancelled; the batch size
  does not change the result.

## Numbers in the tables

- **Amplitudes** are shown as `re + im·i` with four decimals; the magnitude `|a|`, the phase `arg a` in degrees
  (above −180° and at most 180°) and the probability `|a|²` are shown next to them, with a bar and a phase dial.
- An amplitude with `|a| < 1e-12` counts as zero and is not listed, because it is a rounding error rather than a
  part of the state; the same goes for outcome probabilities below `1e-24`. The tables say how many basis states and
  outcomes there are in all.
- For large registers the worker sends the 4,096 largest amplitudes and outcome probabilities (in index order) and
  the tables say so; the sum of the probabilities always covers all of them.
- Probabilities are shown as percentages with two decimals, and the sum of all probabilities with twelve decimals, to
  show how close to 1 it is. See [numerical-limitations.md](numerical-limitations.md).
