# Circuit file format

Quantum Lab exports circuits as JSON files and imports the same files. One file holds one circuit (*Export JSON* in
the editor, *Export* on a library row) or the whole library (*Export all*). The format follows the versioned export
envelope of the JSP-IT interoperability standard 1.0.0.

- Format name: `quantum-lab-circuits`
- Format version: `1`
- Encoding: UTF-8 JSON, at most 1 MiB, at most 200 circuits.
- File names: `quantum-lab-<circuit name>-<date>.json`, for example `quantum-lab-bell-state-2026-12-18.json`.

## Example

```json
{
  "format": "quantum-lab-circuits",
  "formatVersion": 1,
  "app": "quantum-lab",
  "appVersion": "0.1.0",
  "exportedAt": "2026-12-18T09:30:00.000Z",
  "data": {
    "circuits": [
      {
        "id": "0b7f3c52-5d0e-4a8e-9a63-1f2d7c4e8b10",
        "version": 2,
        "name": "Bell state",
        "qubits": 2,
        "shots": 1000,
        "seed": 42,
        "example": "bell",
        "createdAt": "2026-12-18T09:00:00.000Z",
        "updatedAt": "2026-12-18T09:20:00.000Z",
        "operations": [
          { "step": 0, "gate": "h", "target": 0 },
          { "step": 1, "gate": "cx", "control": 0, "target": 1 },
          { "step": 2, "gate": "measure", "target": 0 },
          { "step": 2, "gate": "measure", "target": 1 }
        ]
      }
    ]
  },
  "counts": { "circuits": 1 }
}
```

## Envelope

| Field | Type | Meaning |
|---|---|---|
| `format` | string | Always `quantum-lab-circuits`. Any other value is refused. |
| `formatVersion` | integer | `1`. A file with a newer version is refused with a message naming both versions; a later Quantum Lab will keep reading version 1. |
| `app` | string | `quantum-lab`. Written for people and tools; not checked on import. |
| `appVersion` | string | The version of Quantum Lab that wrote the file. Not checked on import. |
| `exportedAt` | string | ISO 8601 time in UTC. Not checked on import. |
| `data.circuits` | array | The circuits, at least 1 and at most 200. |
| `counts.circuits` | integer | The number of circuits, for a quick look. Not checked on import. |

## Circuit

| Field | Type | Required | Rules |
|---|---|---|---|
| `id` | string | no | Stable id, `^[A-Za-z0-9_.:-]{1,80}$`. Quantum Lab writes random UUIDs. Kept on import; a missing id gets a new one. |
| `version` | integer | no | 1 or more, default 1. Grows by one each time the circuit is saved in the library. |
| `name` | string | yes | 1–100 characters after control characters are removed and white space is trimmed. |
| `qubits` | integer | yes | 1 to the qubit limit of *Settings* (12 by default, at most 20). |
| `shots` | integer | no | 1–1,000,000, default 1,000. |
| `seed` | integer | no | 0–4,294,967,295, default 42. |
| `example` | string | no | `bell`, `ghz`, `hh`, `hzh` or `order` when the circuit started from an example; it shows that example's explanation. Other values are ignored. |
| `createdAt`, `updatedAt` | string | no | ISO 8601 times; invalid or missing values become the time of the import. |
| `operations` | array | yes | At most 1,280 operations, possibly empty. |

Unknown fields are ignored and not stored.

## Operations

| Field | Type | Rules |
|---|---|---|
| `step` | integer | The column of the circuit, 0–63. Steps are applied in order; empty steps do nothing. |
| `gate` | string | One of `x`, `y`, `z`, `h`, `s`, `t`, `cx` (CNOT) and `measure`. Nothing else is accepted. |
| `target` | integer | The qubit the gate acts on (for `cx` the qubit that is flipped), 0 to `qubits − 1`. |
| `control` | integer | Only for `cx`: the control qubit, 0 to `qubits − 1`, different from `target`. |

The gate names are the lowercase names Qiskit uses, and the qubit numbers follow the little-endian convention of
[conventions.md](conventions.md): qubit 0 is the rightmost digit of a basis label.

Rules for a circuit as a whole:

- Operations in the same step must not share a qubit. A `cx` also occupies every qubit between its control and its
  target in its step, because the editor draws a line across them.
- A measured qubit takes nothing after its measurement: no gate, no `cx` as control or target, no second
  measurement.
- If a circuit has no `measure`, every qubit is measured.

Operations are written sorted by step and then by qubit, so the same circuit always gives the same file apart from
`exportedAt`.

## Validation

An imported file is untrusted data. Quantum Lab:

1. refuses a file larger than 1 MiB before reading it;
2. parses it with `JSON.parse` only; nothing in a file is ever executed, evaluated or inserted as HTML;
3. checks the envelope, then every circuit and every operation against the rules above: types, ranges, the gate
   whitelist, the qubit limit, the number of circuits and operations, overlapping operations, operations after a
   measurement, and duplicate ids within the file;
4. imports **all circuits or none**: if anything is wrong, nothing is stored, and the page lists the problems (at most
   20, then how many more), each with the circuit's number and name and the operation's number, in the chosen
   language;
5. stores the circuits in one transaction. A circuit whose id is already in the library is added with a new id, so
   an import never overwrites a saved circuit; the page says how many got a new id.

Example messages:

- `Circuit 1 (“Toffoli”), operation 1: the gate “ccx” is not supported. Supported: x, y, z, h, s, t, cx, measure.`
- `Circuit 2 (“Big”): 25 qubits is more than the limit of 12 (see Settings).`

## Using the files elsewhere

The format is meant to be easy to read in other tools. A circuit can be rebuilt in Qiskit like this:

```python
import json
from qiskit import QuantumCircuit

doc = json.load(open("quantum-lab-bell-state-2026-12-18.json", encoding="utf-8"))
assert doc["format"] == "quantum-lab-circuits" and doc["formatVersion"] == 1
for c in doc["data"]["circuits"]:
    qc = QuantumCircuit(c["qubits"])
    for op in c["operations"]:  # already sorted by step
        if op["gate"] == "cx":
            qc.cx(op["control"], op["target"])
        elif op["gate"] != "measure":
            getattr(qc, op["gate"])(op["target"])
    print(c["name"])
    print(qc)
```

`measure` is left out above because measurements in Quantum Lab only choose which qubits are reported; add
`qc.measure_all()` or classical bits as your workflow needs.
