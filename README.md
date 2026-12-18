# Quantum Lab

[![CI](https://github.com/JSP-IT/quantum-lab/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JSP-IT/quantum-lab/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/JSP-IT/quantum-lab)](https://github.com/JSP-IT/quantum-lab/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Rust](https://img.shields.io/badge/Rust-1.100-b7410e)
![WebAssembly](https://img.shields.io/badge/WebAssembly-654ff0)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178c6)
![React 19](https://img.shields.io/badge/React-19-149eca)

An **educational quantum circuit editor and simulator** that runs in the browser. Build a circuit from the gates
**X, Y, Z, H, S, T and CNOT**, measure qubits in the computational basis and see at once the **state vector**
(amplitudes with magnitude and phase) and the **probability of every outcome**. Run **seeded shots** to see how
counts from repeated measurements approach the probabilities, and open **worked examples** (Bell state, GHZ state,
interference with H·H = I and H·Z·H = X) whose explanations derive every number step by step. Circuits are saved in a
**library in your browser** and move in and out as **JSON files**. The interface is in **Finnish and English**, in
light and dark, and every part of it works with the **keyboard alone**.

The simulator is written in **Rust** and compiled to **WebAssembly**; it runs in a Web Worker, so the page stays
responsive and long runs can be cancelled. There is **no server, no account and no external service**: the
application is a static web page, and after the first visit it also works **offline**.

> **A classical simulation, not a quantum computer.** Quantum Lab computes every amplitude with ordinary
> floating-point arithmetic on your own computer. It does not use, connect to or imitate quantum hardware, it has
> none of the noise of real devices, and it makes no claim of speed or of any quantum advantage: the memory and time
> it needs double with every qubit. It is a tool for learning how quantum circuits transform states.

![The circuit editor with the Bell state, its explanation, the measurement probabilities with 1,000 shots and the state vector](docs/screenshots/editor.png)

## Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Quick start](#quick-start)
- [Using the editor](#using-the-editor)
- [Conventions](#conventions)
- [Limits and precision](#limits-and-precision)
- [Saving, files and offline use](#saving-files-and-offline-use)
- [How it compares](#how-it-compares)
- [Deployment](#deployment)
- [Development](#development)
- [Interoperability](#interoperability)
- [What Quantum Lab is not](#what-quantum-lab-is-not)
- [Security](#security)
- [License](#license)

## Features

- **Circuit editor:** a grid of qubits and steps. Choose a gate and click a cell, or move with the arrow keys and type
  the gate's letter. CNOTs get their control and target from the cell and the next qubit and can be changed in the
  inspector. Add or remove qubits, clear the circuit or start a new one.
- **Gates:** X, Y, Z, H, S, T and CNOT, with their matrices documented and checked against Qiskit; measurement in the
  computational basis, terminal and per qubit.
- **Live results:** every change is simulated at once. The state vector shows each basis state with its amplitude,
  magnitude, phase (in degrees and as a dial) and probability; the measurement table shows the probability of every
  outcome of the measured qubits. Every bar and dial also has its value as text.
- **Seeded sampling:** run 1 to 1,000,000 shots with a seed. The same circuit, number of shots and seed always give
  the same counts, in every browser. Progress is shown and a run can be cancelled.
- **Worked examples:** the Bell state, a three-qubit GHZ state, H·H = I, H·Z·H = X and the qubit order, each with a
  step-by-step explanation whose formulas also have a spoken form for screen readers.
- **Library:** save circuits in the browser, open, duplicate, delete, and export one or all of them as JSON.
  Imported files are validated completely before anything is stored.
- **Qubit limit:** 12 qubits by default, adjustable up to 20 in *Settings*, which also shows the memory each size
  needs.
- **Finnish and English**, light and dark theme following the device, desktop and mobile layouts, print styles,
  WCAG 2.2 AA as the design target, checked with axe in both themes and both languages.
- **Offline** after the first visit (service worker), and installable as a web app.

## Screenshots

| | |
|---|---|
| ![The editor in the dark theme](docs/screenshots/editor-dark.png) | ![The H·Z·H = X interference example in the dark theme](docs/screenshots/interference-dark.png) |
| The editor with the Bell state, dark theme | Interference: H·Z·H = X, with its explanation |
| ![The examples page with the GHZ explanation open](docs/screenshots/examples.png) | ![The GHZ state with 10,000 shots](docs/screenshots/ghz.png) |
| Examples, with the GHZ derivation open | The GHZ state with 10,000 seeded shots |
| ![The library of saved circuits](docs/screenshots/library.png) | ![Settings with the qubit limit and its memory table](docs/screenshots/settings.png) |
| The library | Settings: language, qubit limit and memory |

The same views in Finnish are in [docs/screenshots/fi](docs/screenshots/fi).

## Quick start

**Docker:**

```bash
docker run -d -p 8080:8080 --read-only --tmpfs /tmp ghcr.io/jsp-it/quantum-lab:0.1.0
```

Then open http://localhost:8080. Or build it yourself with `docker compose up -d --build`.

**Static files:** download `quantum-lab-v0.1.0.zip` from the [releases](https://github.com/JSP-IT/quantum-lab/releases),
check it against `SHA256SUMS`, and copy its contents to any web server (see [Deployment](#deployment)).

**From source:** see [Development](#development).

The editor opens with the Bell state. Choose **Examples** for the other worked examples, or **New circuit** to start
from two empty qubits.

## Using the editor

1. **Place gates.** Choose a gate in the palette and click a cell, or focus the grid and use the keyboard. The hint
   under the palette explains the chosen gate.
2. **CNOT.** Choose CNOT and click the control qubit's cell: the target goes to the next qubit (or the previous one on
   the last qubit). Change either in the inspector on the right.
3. **Measure.** Place `M` on the qubits you want to measure; nothing can follow a measurement on that qubit. Without
   any `M`, all qubits are measured.
4. **Read the results.** *Measurement probabilities* lists the outcomes of the measured qubits; *State vector* lists
   the amplitudes of the state before measurement. Both say how their labels are ordered.
5. **Sample.** Set the number of shots and a seed and choose **Run shots**. The counts and frequencies appear next to
   the probabilities, and are marked as stale when the circuit changes.
6. **Save or export.** **Save** keeps the circuit in the library; **Export JSON** downloads it.

Keyboard in the circuit grid:

| Key | Action |
|---|---|
| Tab | Moves into the grid (one stop) and out of it |
| Arrow keys, Home, End | Move between cells |
| X, Y, Z, H, S, T | Place that gate |
| C | Place a CNOT with its control on the cell and its target on the next qubit |
| M | Place a measurement |
| Delete, Backspace | Remove the operation |
| Enter, Space | Use the tool chosen in the palette |

Every cell has an accessible name such as *q1, step 2, CNOT target, control q0*, and refused placements (for example a
gate after a measurement) are announced with the reason.

## Conventions

Quantum Lab uses the same conventions as Qiskit; [docs/conventions.md](docs/conventions.md) has the details.

- **Little-endian qubit order:** qubit 0 is the least significant bit of a basis index and the **rightmost** digit of
  a label. With three qubits, `|001⟩` means q0 = 1 (index 1), and `|100⟩` means q2 = 1 (index 4).
- **Gate matrices** are those of Qiskit's `XGate` … `TGate`, without any global phase. CNOT flips its target when its
  control is 1.
- **Measurement** is terminal and in the computational basis. Outcomes of the measured qubits keep their order:
  measuring q0 and q2 gives two-bit outcomes `|q2 q0⟩`.
- **Sampling** uses the xoshiro256** generator seeded through SplitMix64; the same seed gives the same counts
  everywhere.

## Limits and precision

| Limit | Value | Why |
|---|---|---|
| Qubits | 12 by default, up to 20 in Settings | `2^n` amplitudes: 20 qubits need about 36 MiB, and each further qubit doubles memory and time |
| Steps | 64 | Keeps circuits readable |
| Operations | 1,280 (64 steps × 20 qubits) | |
| Shots per run | 1,000,000 | |
| Import file | 1 MiB, 200 circuits | |

Amplitudes are double-precision floating-point numbers. Rounding errors are around `1e-16`, the tests compare every
amplitude with Qiskit within `1e-10`, and amplitudes below `1e-12` count as zero. See
[docs/numerical-limitations.md](docs/numerical-limitations.md) for the memory table, rounding and the statistics of
sampling.

## Saving, files and offline use

- **Library:** saved circuits are stored in the browser's IndexedDB, on this device only. Each save increases the
  circuit's version. The circuit being edited and the settings are kept in localStorage, so a reload continues where
  you were.
- **Files:** *Export JSON* (one circuit) and *Export all* (the library) write `quantum-lab-circuits` files, format
  version 1, documented in [docs/circuit-format.md](docs/circuit-format.md) with an example of reading them in
  Qiskit. *Import JSON* checks the whole file first and imports all circuits or none; ids are kept, and a circuit
  whose id is already in the library gets a new id instead of overwriting it.
- **Offline:** after the first visit the application, including the simulator, is cached by a service worker and
  opens without a network connection.

Clearing the browser's site data deletes the library. Export the circuits you want to keep.

## How it compares

Several good tools let you build and simulate quantum circuits; Quantum Lab does not replace them.

| Tool | What it is | When to choose it |
|---|---|---|
| [Quirk](https://algassert.com/quirk) | A drag-and-drop circuit simulator in the browser by Craig Gidney (Apache-2.0), with a large set of gates, live displays inside the circuit and shareable links | Exploring many gates and seeing intermediate states, interactively, in English |
| [IBM Quantum Composer](https://quantum.cloud.ibm.com/composer) | IBM's graphical circuit editor, connected to Qiskit and to IBM's quantum computers | Running circuits on real quantum hardware, and moving between the graphical editor and Qiskit code |
| [Qiskit](https://www.ibm.com/quantum/qiskit) | IBM's open-source Python SDK (Apache-2.0) for building, transpiling, simulating and running circuits | Programming, research, larger simulations and hardware access |
| [Cirq](https://quantumai.google/cirq) | Google's open-source Python framework (Apache-2.0) for circuits and noisy simulation, aimed at near-term devices | Programming with fine control over gates, devices and noise models |

Quantum Lab is meant for **learning the basics**: a small gate set, step-by-step explanations of the examples, the
same conventions stated everywhere, a fully keyboard- and screen-reader-accessible editor, **Finnish and English**,
and **reproducible seeded sampling**. It runs entirely **locally**, needs no account, sends nothing anywhere, and
can be hosted as a few static files, also inside a school's own network.

## Deployment

The application is a static site: `npm run build` (or a release archive) produces `index.html`, an `assets` folder
with the script, the worker and the WebAssembly module, `sw.js`, `manifest.webmanifest` and `favicon.svg`. It uses
relative paths and hash-based addresses (`#/examples`), so it works from any folder or subpath and needs no rewrite
rules. Serve it over **HTTPS**: browsers keep IndexedDB data per origin, and service workers (offline use) need HTTPS
except on `localhost`. The server must send `.wasm` files as `application/wasm` (nginx, Caddy and most hosts do).

**Docker** (unprivileged nginx with security headers and a health check at `/healthz`, see [nginx.conf](nginx.conf)):

```bash
docker compose up -d --build            # http://localhost:8080 (PORT=9000 for another port)
docker build -t quantum-lab . && docker run -d -p 8080:8080 --read-only --tmpfs /tmp quantum-lab
```

The image is published for `linux/amd64` and `linux/arm64` as `ghcr.io/jsp-it/quantum-lab:<version>`. It stores no
data and needs no settings.

**nginx:** copy the files to the web root and use the headers from [nginx.conf](nginx.conf), in particular the
Content-Security-Policy, and serve `index.html` and `sw.js` with `Cache-Control: no-cache` so that new versions are
picked up. The policy needs `'wasm-unsafe-eval'` so that the browser may compile the simulator; it does not allow
`eval` of JavaScript:

```nginx
add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" always;
```

**Caddy:**

```caddyfile
quantum.example.com {
    root * /srv/quantum-lab
    file_server
    header Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    header X-Content-Type-Options nosniff
    header Referrer-Policy no-referrer
    @fresh path / /index.html /sw.js /manifest.webmanifest
    header @fresh Cache-Control no-cache
}
```

**GitHub Pages or any static host:** publish the contents of `dist/`. Static hosts that cannot set headers still
work, without the extra protection of the Content-Security-Policy header.

**On one computer:** run `npx vite preview` after `npm run build`, or any local static file server. Opening
`index.html` directly from the file system does not work, because browsers do not load JavaScript modules, workers
or WebAssembly from `file://` addresses.

## Development

Requirements: Node.js 24 or later, and [rustup](https://rustup.rs). The Rust version (1.100.1) is pinned in
`rust-toolchain.toml`, with the `wasm32-unknown-unknown` target, rustfmt and Clippy; rustup installs it on first use.

```bash
npm ci
npm run wasm         # the simulator, Rust → src/sim/generated/quantum_lab_sim.wasm
npm run dev          # development server with hot reload, http://localhost:3313
cargo test           # Rust: gates, states, sampling statistics, invalid circuits, Qiskit reference
cargo clippy --all-targets -- -D warnings
npm run lint         # ESLint
npm run typecheck    # TypeScript
npm test             # Vitest: WebAssembly engine and worker, circuit model, file format, storage, translations, UI
npm run build        # static site in dist/
npm run test:e2e     # Playwright: mouse and keyboard editing, examples, files, offline, CSP and axe checks
npm run licenses     # licence check of production npm dependencies (cargo deny check for the Rust side)
```

The browser tests build the site and serve it with `vite preview` (port 3313, or `E2E_PORT`). They use Chromium from
`npx playwright install chromium`, or an installed browser with `E2E_CHANNEL=msedge` or `E2E_CHANNEL=chrome`;
`E2E_BASE_URL=http://localhost:8080/` tests a running copy such as the Docker image. `node scripts/screenshots.mjs`
retakes the README screenshots in both languages from a running copy.

Project layout:

| Path | Contents |
|---|---|
| `crates/sim` | The simulator crate (Rust, no dependencies) and its WebAssembly interface |
| `scripts/reference` | Qiskit script (pinned version, run in Docker) that writes the reference state vectors in `crates/sim/tests/fixtures` |
| `src/sim` | The WebAssembly wrapper, the worker and its client |
| `src/circuit` | Circuit model, examples and file format: pure functions |
| `src/storage` | IndexedDB library, preferences and draft |
| `src/components`, `src/pages` | React user interface |
| `src/i18n` | Finnish and English texts and example explanations |
| `test`, `e2e` | Unit and UI tests (Vitest), browser tests (Playwright) |

[docs/architecture.md](docs/architecture.md) explains the parts, the worker and cancellation, and why the module is
built without wasm-bindgen.

## Interoperability

Quantum Lab adopts areas 1, 3, 7, 8, 9 and 10 of the
[JSP-IT application interoperability standard](https://github.com/JSP-IT-Solutions-Group/.github/blob/main/docs/interoperability/README.md),
version **1.0.0**. It is a standalone static application with no server API, no sign-in, no events or webhooks, so
areas 2 (REST APIs), 4 (OpenID Connect), 5 (events and webhooks) and 6 (idempotency) do not apply.

| Area | In Quantum Lab | Tests |
|---|---|---|
| 1. Independent deployment | A static site with its own data store (IndexedDB in each browser), no settings, no other app or service needed; a `linux/amd64` and `linux/arm64` image with OCI labels, and a release archive for any static web server | The Docker smoke test and the arm64 build in CI; `e2e`: *keeps working offline after the first visit* |
| 3. Identifiers | App id `quantum-lab` (repository, image and file format prefix). Circuits have random UUIDs in the resource id format, kept by export and import and never reused; an id collision on import gives the imported circuit a new id instead of overwriting | `test/format.test.ts`: ids and duplicates; `test/storage.test.ts`: *imports circuits with their ids…* |
| 7. Data import and export | The library and single circuits export as `quantum-lab-circuits`, `formatVersion` 1, in the standard envelope (`format`, `formatVersion`, `app`, `appVersion`, `exportedAt`, `data`, `counts`); the same circuits give the same document apart from `exportedAt`. Import refuses newer versions, checks everything before writing anything and is all or nothing. Documented in [docs/circuit-format.md](docs/circuit-format.md) | `test/format.test.ts`; `e2e`: *saves circuits in the library, exports them and imports them again* |
| 8. Finnish and English | Complete in both languages, also the example explanations and the spoken forms of formulas; numbers and dates through `Intl`; `lang` follows the language; the choice is kept in the browser | `test/i18n.test.ts`: key parity and placeholders; `e2e`: *switches to Finnish and keeps the choice* |
| 9. Accessibility | WCAG 2.2 AA as the design target (not an audited claim): skip link, labelled controls, a keyboard-operable circuit grid with named cells, text for every bar and dial, light and dark themes, no meaning by colour alone, `prefers-reduced-motion` | `e2e`: axe in light and dark in both languages, *builds a circuit with the keyboard alone*; `test/app.test.tsx` |
| 10. Security and privacy | No data leaves the browser, no telemetry or third-party requests; strict Content-Security-Policy; imported files validated as untrusted data and never executed; the simulator module has no imports; `SECURITY.md`, licence checks and CI | `e2e`: *serves the strict Content-Security-Policy*, *refuses an imported file with an unsupported gate…*; `test/format.test.ts`; CI licence and audit jobs |

## What Quantum Lab is not

Quantum Lab is a learning tool. It is **not a quantum computer** and does not connect to one; it does not model
**noise, decoherence or the gate set of any real device**; it supports a **small gate set** (no rotations, no
multi-controlled gates, no mid-circuit measurement or classical control); and it is **not meant for research-scale
simulation**. For those, use Qiskit, Cirq or a hardware provider's tools.

## Security

See [SECURITY.md](SECURITY.md) for how to report vulnerabilities and how the application handles your data.

## License

[MIT](LICENSE). The licences of the dependencies were reviewed before release; see
[docs/dependency-licenses.md](docs/dependency-licenses.md).
