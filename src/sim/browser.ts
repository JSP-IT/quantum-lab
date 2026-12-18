// The simulation client of the web page: a module worker and the WebAssembly module built by scripts/build-wasm.mjs.

import wasmUrl from './generated/quantum_lab_sim.wasm?url';
import { SimClient, type WorkerLike } from './client';

export function createBrowserClient(): SimClient {
  return new SimClient(() => new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }) as unknown as WorkerLike, wasmUrl);
}
