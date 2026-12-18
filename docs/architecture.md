# Architecture

Quantum Lab is a static web page. Everything happens in the browser: the circuit editor, the simulation, the
sampling and the library. There is no server side, no account and no network request after the page has loaded.

```
┌─────────────────────────── browser tab ───────────────────────────┐
│ main thread                                 Web Worker            │
│ ┌───────────────────────────────┐  messages ┌───────────────────┐ │
│ │ React UI (src/pages,          │ ────────► │ src/sim/worker.ts │ │
│ │ src/components)               │ ◄──────── │  └ handler.ts     │ │
│ │ circuit model (src/circuit)   │           │     └ engine.ts   │ │
│ │ SimClient (src/sim/client.ts) │           │        └ WASM     │ │
│ │ IndexedDB, localStorage       │           │  (crates/sim)     │ │
│ └───────────────────────────────┘           └───────────────────┘ │
└───────────────────────────────────────────────────────────────────┘
```

## Parts

| Path | Contents |
|---|---|
| `crates/sim` | The simulator, a Rust library crate (`quantum-lab-sim`) with **no dependencies**: complex numbers, gate matrices, circuit validation, the state vector, measurement probabilities, the seeded generator and sampling, and a small WebAssembly interface (`abi.rs`). It knows nothing about the web app and can be used and tested on its own. |
| `src/sim` | The page's side of the simulator: `engine.ts` wraps the WebAssembly exports, `handler.ts` is the worker's logic, `worker.ts` the worker itself, `client.ts` the promise-based client used by the UI, `protocol.ts` the messages. |
| `src/circuit` | The circuit model as pure functions (placing and removing gates, the editor grid, the order of operations, basis labels), the examples and the file format with its validation. No UI, storage or simulator code; ESLint enforces this. |
| `src/storage` | The library in IndexedDB and the preferences and the current draft in localStorage. |
| `src/components`, `src/pages` | The React user interface: the circuit grid, the gate palette, the inspector, the result tables and their SVG bars and phase dials. |
| `src/i18n` | Finnish and English texts, including the explanations and formulas of the examples, and the number and date formats. |
| `scripts/reference` | The Qiskit script that writes the reference state vectors the tests compare against. |

## The simulator

The simulator keeps the full state vector of `n` qubits: `2^n` complex amplitudes of two `f64` each. A gate on one
qubit updates the amplitudes in pairs (see [conventions.md](conventions.md#gates)), CNOT swaps pairs, and the outcome
probabilities are sums of squared magnitudes. This is the simplest exact method there is, and it is the right one for
an educational tool: every number in the state vector table is the actual state, not an estimate. Its cost doubles
with each qubit, which is why the number of qubits is limited (see
[numerical-limitations.md](numerical-limitations.md)).

The crate is written for this app rather than taken from a library because it is small (a few hundred lines without
tests), it has to follow exactly the conventions the pages explain, and it has to give the same seeded samples in
every browser. Its only `unsafe` code is the `#[unsafe(no_mangle)]` attribute on the exported functions; the rest of
the crate is compiled with `#![deny(unsafe_code)]`.

Every allocation that depends on the circuit size uses `try_reserve`, so a circuit too large for the available
memory is reported as *out of memory* instead of stopping the module. The module's memory is capped at 128 MiB
(`.cargo/config.toml`): the largest circuit needs about 36 MiB, and a mistake cannot take memory from the rest of
the browser.

### Why there is no wasm-bindgen

The interface between JavaScript and the module is a handful of functions that take and return numbers
(`ql_simulate`, `ql_sample`, …), plus pointers into the module's own memory, from which `engine.ts` reads the
amplitudes, probabilities and counts as `Float64Array` and `Uint32Array` views. That is all the app needs, so the
module is built with plain `cargo build --target wasm32-unknown-unknown`:

- no generated JavaScript glue, no extra build tool, and no version of a binding generator that has to match a crate
  version;
- the module has **no imports at all**: it cannot reach the page, the network or anything else, only compute (CI
  checks this);
- it is about 35 KB.

The interface has a version (`ql_abi_version`), and `engine.ts` refuses a module with another one.

## The worker, progress and cancellation

The simulator runs in a dedicated module Web Worker, so the page stays responsive also for the largest circuits.

- **Simulation** runs shortly after every change (40 ms after the last one). A newer change supersedes an older
  request: the client answers the older one *cancelled*, and its result is ignored if it still arrives. If a
  simulation takes longer than 400 ms, the page says so and offers *Cancel*.
- **Sampling** runs in batches of 50,000 shots; after each batch the worker reports progress. The counts do not
  depend on the batch size (see [conventions.md](conventions.md#sampling)).
- **Cancellation** ends the worker (`Worker.terminate()`), which stops even a long computation inside WebAssembly at
  once; every pending request is answered *cancelled*, and the next request starts a new worker, which loads the
  module again. After cancelling, the page simulates the current circuit again on the new worker.
- **Failures:** if the module traps (for example when memory runs out despite the checks), the worker reports the
  error and loads a fresh copy of the module for the next request. If the worker itself fails, the client answers
  every pending request with an error and starts a new worker on the next one.

The worker logic (`handler.ts`) is separate from the worker (`worker.ts`), so the unit tests run the same handler with
the real WebAssembly module in Node.js.

## Storage

- **Library:** IndexedDB database `quantum-lab`, object store `circuits`, keyed by the circuit's id. Saving a circuit
  that is already there increases its `version`. Importing adds circuits in one transaction, all or nothing; a
  circuit whose id is already in the library gets a new id, so nothing is overwritten.
- **Draft and preferences:** the circuit being edited and the language and qubit limit are kept in localStorage
  (`quantum-lab:draft`, `quantum-lab:prefs`), so a reload continues where you were. A stored draft is validated
  like an imported file before it is used.
- **Offline:** a service worker generated at build time caches the page, the script, the worker and the
  WebAssembly module, so the app works offline after the first visit.

Data stays in the browser profile that created it. To move circuits elsewhere, export them as JSON
([circuit-format.md](circuit-format.md)).

## Security

- A strict Content-Security-Policy: scripts only from the site itself, no inline scripts or styles, no `eval`. The
  only addition is `'wasm-unsafe-eval'`, which allows compiling WebAssembly and nothing else.
- Imported files are data: they are read with `JSON.parse`, checked field by field against a whitelist of gates and
  limits before anything is stored, and nothing in them is ever executed (see
  [circuit-format.md](circuit-format.md#validation)). React escapes all text; no raw HTML is used.
- No telemetry, no external fonts or scripts, no requests to other sites.

## Testing

| Level | What | Where |
|---|---|---|
| Rust unit and integration tests | Unitarity of every gate, normalisation after random circuits, Bell and GHZ states, the interference identities H·H = I and H·Z·H = X, the qubit order, CNOT in both directions, marginal probabilities, the generator's reference outputs, seeded sampling statistics (chi-squared), batch independence, invalid circuits and limits | `crates/sim/src`, `crates/sim/tests` |
| Qiskit comparison | 28 circuits built in Qiskit 2.6.3, their exact state vectors and marginal probabilities, committed as fixtures; the Rust tests and the WebAssembly tests in Node.js require every amplitude to match within 1e-10 | `scripts/reference/generate.py`, `crates/sim/tests/qiskit.rs`, `test/engine.test.ts` |
| Vitest | The WebAssembly engine and worker protocol, the circuit model, the file format and import validation, storage, translations (key parity in both languages, also for the examples) and the app's UI | `test` |
| Playwright | Building a Bell circuit with the mouse and with the keyboard, the examples, saving, exporting and importing, a refused import, the language switch, offline use, the Content-Security-Policy, and axe accessibility checks in light and dark themes in both languages | `e2e` |

The Qiskit reference is generated in Docker with a pinned Qiskit version, so the tests never need Python or Qiskit:

```bash
docker run --rm -v /path/to/quantum-lab:/src -w /src python:3.12-slim pip install --no-cache-dir --target scripts/reference/.deps -r scripts/reference/requirements.txt
docker run --rm -v /path/to/quantum-lab:/src -w /src python:3.12-slim python scripts/reference/generate.py
```
