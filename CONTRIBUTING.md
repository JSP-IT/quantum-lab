# Contributing

Thank you for helping to improve Quantum Lab. Bug reports, translations, explanations, documentation and code are
all welcome.

## Reporting issues

- Search the existing issues first.
- For bugs, describe what you did, what you expected and what happened, and include the version, browser and
  operating system. If a result looks wrong, export the circuit (*Export JSON*) and attach the file, and say which
  amplitude or probability you expected and why (a Qiskit snippet is ideal).
- Report security problems privately as described in [SECURITY.md](SECURITY.md), not in public issues.

## Development setup

Requirements: Node.js 24 or later and npm, and [rustup](https://rustup.rs). The Rust version is pinned in
`rust-toolchain.toml`; rustup installs it, with the `wasm32-unknown-unknown` target, rustfmt and Clippy, the first
time you run `cargo` in the repository (or run `rustup toolchain install` there).

```bash
npm ci
npm run wasm   # builds the simulator into src/sim/generated/quantum_lab_sim.wasm
npm run dev    # http://localhost:3313
```

Run `npm run wasm` again after changing the Rust code.

## Before you open a pull request

```bash
cargo fmt --all --check
cargo clippy --all-targets -- -D warnings
cargo test
npm run wasm
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium   # once
npm run test:e2e
```

CI runs the same steps, plus Clippy for the WebAssembly target, `cargo deny`, a dependency licence check,
`npm audit`, a check that the build has no inline scripts or styles and that the offline copy lists every file, and
a Docker smoke test.

## Guidelines

- **Small, focused pull requests** with a clear description of the change and why it is needed.
- **Tests:** add or update tests with every behaviour change. Simulator changes need Rust tests in `crates/sim`; a new
  gate or convention also needs Qiskit reference cases in `scripts/reference/generate.py` and regenerated fixtures.
  Circuit model, file format and storage changes need unit tests in `test/`; user interface changes need a test in
  `test/app.test.tsx` when they change a workflow, and `e2e/` covers what only a real browser can show (the worker,
  offline use, accessibility).
- **Conventions:** the qubit order, gate matrices and measurement rules are documented in
  [docs/conventions.md](docs/conventions.md) and shown on the pages. Do not change them without updating the
  documentation, the examples and their explanations in both languages.
- **Simulator crate:** no dependencies, no `unsafe` outside `abi.rs`, and every allocation that depends on the circuit
  size goes through `try_reserve`. A change to the WebAssembly interface increases `ABI_VERSION` in both
  `crates/sim/src/abi.rs` and `src/sim/engine.ts`.
- **Circuit model** stays in `src/circuit` as pure functions: no React, no storage, no simulator. ESLint enforces this.
- **File format:** a change to exported files needs a new `formatVersion` if older readers would misread it,
  validation in `src/circuit/format.ts` and an update of [docs/circuit-format.md](docs/circuit-format.md).
- **Security:** never insert raw HTML, never add inline scripts or styles (the Content-Security-Policy refuses them),
  never execute anything from an imported file, and do not add network requests: the application must work without
  any server or external service.
- **Translations:** every text is in `src/i18n/en.ts` and `src/i18n/fi.ts`, the example explanations in
  `src/i18n/examples.ts`; TypeScript and the tests check that both languages have the same keys. Every formula has a
  spoken form for screen readers.
- **Accessibility:** controls need visible labels or `aria-label`s, keyboard access and visible focus; the circuit
  grid must stay usable with the keyboard alone, and every visual (bars, phase dials) has its value in text. Colours
  come from the CSS variables in `src/styles.css` and must pass WCAG AA in light and dark (the browser tests check
  this with axe-core).
- **Claims:** Quantum Lab is a classical simulation for learning. Do not add texts that suggest speed, quantum
  advantage or the behaviour of real quantum hardware.
- **Dependencies:** only add a dependency when it is clearly needed. npm licences must be on the allow list in
  `scripts/check-licenses.mjs`, Rust licences on the one in `deny.toml`.
- **Screenshots:** when the user interface changes visibly, update them with `scripts/screenshots.mjs`, which takes
  the English and Finnish screenshots.

## Commit messages

Use the imperative mood and explain why, for example "Show the phase of amplitudes in degrees".

## License

By contributing you agree that your contributions are licensed under the [MIT License](LICENSE).
