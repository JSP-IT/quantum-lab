First release of Quantum Lab: an educational quantum circuit editor and simulator that runs in the browser. Build circuits from X, Y, Z, H, S, T and CNOT, see the state vector and the measurement probabilities at once, and run seeded shots. There is no server, account or external service; circuits stay in your own browser, and the application also works offline.

Quantum Lab is a classical simulation for learning. It computes every amplitude with ordinary floating-point arithmetic on your computer, does not use or imitate quantum hardware, and makes no claim of speed or of any quantum advantage.

## Highlights

- **Rust simulator in WebAssembly:** an exact statevector simulator with no dependencies, running in a Web Worker so that the page stays responsive; long runs can be cancelled.
- **Checked against Qiskit:** the same little-endian qubit order and gate matrices as Qiskit, with the simulator's state vectors compared with Qiskit 2.6.3 within 1e-10.
- **Accessible circuit editor:** place gates with the mouse or with the keyboard alone; every cell has a name, and refused placements are explained.
- **State vector and probabilities:** amplitudes with magnitude, phase and probability, and the probability of every outcome of the measured qubits, with every visual also as text.
- **Seeded sampling:** up to 1,000,000 shots; the same circuit, shots and seed always give the same counts in every browser.
- **Worked examples:** Bell state, GHZ state, H·H = I, H·Z·H = X and the qubit order, each with a step-by-step derivation and spoken formulas.
- **Library and files:** save circuits in the browser, export one or all as JSON (`quantum-lab-circuits`, format version 1) and import them again after complete validation.
- **Finnish and English**, light and dark, desktop and mobile.

## Limits

- 12 qubits by default, up to 20 in Settings (about 36 MiB); every further qubit would double memory and time.
- 64 steps, 1,280 operations and 1,000,000 shots per run. See `docs/numerical-limitations.md`.

## Security

- No server, accounts, telemetry or external services; circuits are stored only in the browser.
- Strict Content-Security-Policy; its only relaxation is `'wasm-unsafe-eval'` for compiling the simulator. The WebAssembly module has no imports and can only compute.
- Imported files are validated field by field against a gate whitelist and size limits; nothing in them is ever executed.

## Getting started

- Docker: `docker run -d -p 8080:8080 --read-only --tmpfs /tmp ghcr.io/jsp-it/quantum-lab:0.1.0`, then open http://localhost:8080.
- Static hosting: download `quantum-lab-v0.1.0.zip`, verify it with `SHA256SUMS` and copy its contents to any web server. The included `nginx.conf` shows the recommended security headers.
- The editor opens with the Bell state; **Examples** has the others.

## Assets

- `quantum-lab-v0.1.0.zip` and `quantum-lab-v0.1.0.tar.gz`: the built static site with the license, documentation and `nginx.conf`.
- `SHA256SUMS`: checksums of the archives.
- Container image `ghcr.io/jsp-it/quantum-lab:0.1.0` (also `:0.1`) for `linux/amd64` and `linux/arm64`.
