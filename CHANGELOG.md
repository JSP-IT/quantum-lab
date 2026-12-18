# Changelog

All notable changes to this project are documented in this file. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.1.1] - 2026-12-18

### Changed

- Updated the Docker image's base image to nginxinc/nginx-unprivileged 1.31-alpine (from 1.29-alpine). No visible
  changes.

## [0.1.0] - 2026-12-18

### Added

- Statevector simulator in Rust (`quantum-lab-sim`, no dependencies) compiled to WebAssembly, with the gates X, Y, Z,
  H, S, T and CNOT, terminal measurement in the computational basis, marginal outcome probabilities and seeded
  sampling (xoshiro256** seeded through SplitMix64).
- Little-endian qubit order and gate matrices as in Qiskit, documented in `docs/conventions.md` and verified against
  Qiskit 2.6.3 reference state vectors within 1e-10.
- Circuit editor with a gate palette, an inspector for CNOT control and target, and a circuit grid that works with
  the mouse and with the keyboard alone.
- Live state vector table (amplitude, magnitude, phase with a dial, probability) and measurement probability table,
  with seeded shots, counts and frequencies, progress and cancellation.
- Simulation in a Web Worker; cancelling ends the worker and starts a new one. Memory checks and a 128 MiB memory
  cap for the module; 12 qubits by default, up to 20 in Settings.
- Worked examples with step-by-step explanations and spoken formulas: Bell state, GHZ state, H·H = I, H·Z·H = X and
  the qubit order.
- Library of circuits in IndexedDB; JSON export and import (`quantum-lab-circuits`, format version 1) with complete
  validation, all or nothing.
- Finnish and English interface, light and dark theme following the device setting, print styles, desktop and
  mobile layouts.
- Offline use after the first visit (service worker).
- Docker image (unprivileged nginx with a strict Content-Security-Policy that allows WebAssembly but no `eval`), CI
  with Rust, unit, browser and accessibility tests and licence checks, and a release workflow with archives,
  checksums and a multi-arch container image.

[Unreleased]: https://github.com/JSP-IT/quantum-lab/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/JSP-IT/quantum-lab/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/JSP-IT/quantum-lab/releases/tag/v0.1.0
