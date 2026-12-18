# Dependency license review

Quantum Lab is released under the [MIT License](../LICENSE). Before choosing MIT, the licenses of all dependencies
were reviewed: those that are bundled into the application, and the tools used to build and test it.

## Distributed with the application

| Component | License | Compatible with MIT distribution |
|---|---|---|
| react, react-dom, scheduler (npm, the only production packages) | MIT | Yes |
| `quantum-lab-sim` (the simulator crate, compiled to WebAssembly) | MIT, this project | Yes |
| Rust standard library (`core`, `alloc`, `std`), parts of which are compiled into the WebAssembly module | MIT OR Apache-2.0 | Yes |

The simulator crate has **no dependencies**: the complex numbers, the gate matrices and the pseudo-random number
generator are written in this project. The generator implements the published algorithms xoshiro256** and
SplitMix64 (Blackman, Vigna; Steele, Lea and Flood), whose reference implementations are dedicated to the public
domain; no code was copied.

There are no copyleft (GPL, LGPL, AGPL, MPL) or unknown licenses among the distributed components. The bars, phase
dials and circuit diagram are drawn by the application itself as SVG; no chart or UI library is used.

## Build and test tools (not distributed)

| Tool | License | Use |
|---|---|---|
| TypeScript, Vite, @vitejs/plugin-react, Vitest, ESLint and its plugins, Testing Library, jsdom, fake-indexeddb | MIT or Apache-2.0 (and BSD for some of their dependencies) | Build, type check, lint, unit tests |
| Playwright | Apache-2.0 | Browser tests and screenshots |
| axe-core | MPL-2.0 | Accessibility checks in the browser tests |
| serde_json and its dependencies (itoa, memchr, serde, serde_core, serde_derive, proc-macro2, quote, syn, unicode-ident, zmij) | MIT OR Apache-2.0; memchr Unlicense OR MIT; unicode-ident also Unicode-3.0 | Reading the Qiskit fixtures in the Rust tests (a dev-dependency) |
| Rust toolchain (rustc, cargo, rustfmt, Clippy) | MIT OR Apache-2.0 | Build and checks |
| Qiskit 2.6.3 and NumPy | Apache-2.0; BSD-3-Clause | Generating the reference state vectors in `scripts/reference` (run by hand in Docker) |

axe-core's MPL-2.0 is a file-level copyleft license; axe-core is only loaded into the test browser during
`npm run test:e2e`, is never bundled into the application or the release archives, and is not modified, so it places
no obligations on the distributed application. The Qiskit fixtures (`crates/sim/tests/fixtures/qiskit-reference.json`)
are numbers computed by this project's script, not part of Qiskit.

## Automated checks

- `npm run licenses` (in CI) lists every production npm package and fails if a license is not on the allow list in
  [scripts/check-licenses.mjs](../scripts/check-licenses.mjs): MIT, MIT-0, ISC, BSD-2-Clause, BSD-3-Clause, Zlib,
  Apache-2.0, 0BSD, BlueOak-1.0.0, CC0-1.0, Unlicense.
- `cargo deny check` (in CI, configuration in [deny.toml](../deny.toml)) checks every crate, also the
  dev-dependencies, against the allow list Apache-2.0, MIT and Unicode-3.0, refuses crates from other sources than
  crates.io and checks the RustSec advisory database.
- `npm audit --omit=dev` checks the production packages for known vulnerabilities.

## Container image

The Docker image is based on `nginxinc/nginx-unprivileged` (nginx: BSD-2-Clause; Alpine Linux packages under their
own licenses). It only serves the static files. The build stages use the official `rust` and `node` images, which
are not part of the published image.

The favicon, the examples and their explanations were made for this project.

Last reviewed for v0.1.0.
