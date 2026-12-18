// Builds the simulator crate as WebAssembly and copies the module to src/sim/generated/, where the web app imports it.
//   node scripts/build-wasm.mjs        (or npm run wasm)
// Needs the Rust toolchain of rust-toolchain.toml with the wasm32-unknown-unknown target; rustup installs both when
// cargo runs in this folder. No other tool (wasm-bindgen, wasm-pack) is needed: the module has no generated glue code.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const built = `${root}target/wasm32-unknown-unknown/release/quantum_lab_sim.wasm`;
const target = `${root}src/sim/generated/quantum_lab_sim.wasm`;

const result = spawnSync(
  'cargo',
  ['build', '--release', '--locked', '--target', 'wasm32-unknown-unknown', '--package', 'quantum-lab-sim'],
  { cwd: root, stdio: 'inherit' },
);
if (result.error) {
  console.error(`Could not run cargo: ${result.error.message}. Install Rust from https://rustup.rs first.`);
  process.exit(1);
}
if (result.status !== 0) process.exit(result.status ?? 1);

mkdirSync(`${root}src/sim/generated`, { recursive: true });
copyFileSync(built, target);
console.log(`src/sim/generated/quantum_lab_sim.wasm: ${statSync(target).size} bytes`);
