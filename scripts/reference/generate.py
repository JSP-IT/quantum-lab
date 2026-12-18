"""Writes the Qiskit reference fixtures that the simulator's tests compare against.

Builds the same circuits in Qiskit, computes their exact state vectors with ``qiskit.quantum_info.Statevector`` and
writes them to ``crates/sim/tests/fixtures/qiskit-reference.json``. The Rust tests (``crates/sim/tests/qiskit.rs``)
and the web app's tests (``test/engine.test.ts``) replay the listed operations and require every amplitude to match
within 1e-10.

Qiskit orders qubits little-endian: qubit 0 is the least significant bit of a basis index, which is also Quantum
Lab's convention, so the amplitudes are written in Qiskit's order without any reordering.

Run it in Docker (two commands, from any folder; replace the path with your clone's):

    docker run --rm -v /path/to/quantum-lab:/src -w /src python:3.12-slim pip install --no-cache-dir --target scripts/reference/.deps -r scripts/reference/requirements.txt
    docker run --rm -v /path/to/quantum-lab:/src -w /src python:3.12-slim python scripts/reference/generate.py

or with Python 3.10 or later and ``pip install -r scripts/reference/requirements.txt``.
"""

import json
import random
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEPS = HERE / ".deps"
if DEPS.is_dir():
    sys.path.insert(0, str(DEPS))

import numpy  # noqa: E402
import qiskit  # noqa: E402
from qiskit import QuantumCircuit  # noqa: E402
from qiskit.quantum_info import Statevector  # noqa: E402

OUT = HERE.parent.parent / "crates" / "sim" / "tests" / "fixtures" / "qiskit-reference.json"
SINGLE = ["x", "y", "z", "h", "s", "t"]


def build(qubits, operations):
    """A Qiskit circuit from operations such as ["h", 0] and ["cx", 0, 1] (control, target)."""
    qc = QuantumCircuit(qubits)
    for op in operations:
        name, args = op[0], op[1:]
        if name == "cx":
            qc.cx(args[0], args[1])
        elif name in SINGLE:
            getattr(qc, name)(args[0])
        else:
            raise ValueError(f"unsupported operation {op}")
    return qc


def random_operations(qubits, count, seed):
    rng = random.Random(seed)
    ops = []
    for _ in range(count):
        if qubits > 1 and rng.random() < 0.3:
            control, target = rng.sample(range(qubits), 2)
            ops.append(["cx", control, target])
        else:
            ops.append([rng.choice(SINGLE), rng.randrange(qubits)])
    return ops


def case(name, qubits, operations, measured=None):
    state = Statevector(build(qubits, operations))
    entry = {
        "name": name,
        "qubits": qubits,
        "operations": operations,
        "statevector": [[float(a.real), float(a.imag)] for a in state.data],
    }
    if measured is not None:
        # probabilities(qargs) is little-endian over qargs: bit j of an outcome is qubit qargs[j].
        entry["measured"] = measured
        entry["probabilities"] = [float(p) for p in state.probabilities(measured)]
    return entry


def main():
    cases = [
        case("bell", 2, [["h", 0], ["cx", 0, 1]]),
        case("ghz-3", 3, [["h", 0], ["cx", 0, 1], ["cx", 1, 2]]),
        case("ghz-5", 5, [["h", 0], ["cx", 0, 1], ["cx", 1, 2], ["cx", 2, 3], ["cx", 3, 4]]),
        case("h-h-identity", 1, [["h", 0], ["h", 0]]),
        case("h-z-h-is-x", 1, [["h", 0], ["z", 0], ["h", 0]]),
        case("qubit-order", 3, [["x", 0]]),
        case("qubit-order-top", 3, [["x", 2]]),
        case("cnot-reversed", 2, [["x", 1], ["cx", 1, 0]]),
        case("cnot-reversed-superposition", 2, [["h", 1], ["cx", 1, 0]]),
        case("cnot-distant", 4, [["h", 3], ["cx", 3, 0], ["t", 0], ["s", 3], ["cx", 0, 2], ["y", 1]]),
        case("bell-measure-q1", 2, [["h", 0], ["cx", 0, 1]], measured=[1]),
        case("ghz-3-measure-q0-q2", 3, [["h", 0], ["cx", 0, 1], ["cx", 1, 2], ["t", 1]], measured=[0, 2]),
        case("uneven-measure-q1", 3, [["h", 0], ["t", 0], ["h", 0], ["cx", 0, 1], ["h", 2]], measured=[1]),
        case("random-5", 5, random_operations(5, 40, 2026)),
        case("random-8", 8, random_operations(8, 160, 7)),
        case("random-10-measure", 10, random_operations(10, 200, 42), measured=[1, 4, 9]),
    ]
    for gate in SINGLE:
        cases.append(case(f"{gate}-on-zero", 1, [[gate, 0]]))
        cases.append(case(f"{gate}-on-plus", 1, [["h", 0], [gate, 0]]))
    document = {
        "description": "Exact state vectors computed by Qiskit for Quantum Lab's simulator tests. "
        "Amplitudes are [re, im] in Qiskit's little-endian order: bit j of the index is qubit j. "
        "Operations are [gate, target] or ['cx', control, target], applied from |0...0>.",
        "generator": "scripts/reference/generate.py",
        "qiskit": qiskit.__version__,
        "numpy": numpy.__version__,
        "python": sys.version.split()[0],
        "cases": cases,
    }
    text = json.dumps(document, indent=1)
    # One operation, amplitude or probability list per line: the innermost arrays (no brackets inside) are joined.
    text = re.sub(r"\[\s+([^\[\]]*?)\s+\]", lambda m: "[" + ", ".join(x.strip() for x in m.group(1).split(",")) + "]", text)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with OUT.open("w", encoding="utf-8", newline="\n") as f:
        f.write(text + "\n")
    print(f"wrote {len(cases)} cases with Qiskit {qiskit.__version__} to {OUT.relative_to(HERE.parent.parent)}")


if __name__ == "__main__":
    main()
