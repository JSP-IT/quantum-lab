import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SimClient, type WorkerLike } from '../src/sim/client';
import { Engine } from '../src/sim/engine';
import { createHandler } from '../src/sim/handler';
import type { WorkerRequest, WorkerResponse } from '../src/sim/protocol';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const WASM = join(ROOT, 'src/sim/generated/quantum_lab_sim.wasm');
const FIXTURE = join(ROOT, 'crates/sim/tests/fixtures/qiskit-reference.json');

let bytes: Uint8Array | undefined;

/** The WebAssembly module built by `npm run wasm`. */
export function wasmBytes(): Uint8Array {
  try {
    bytes ??= new Uint8Array(readFileSync(WASM));
  } catch {
    throw new Error('src/sim/generated/quantum_lab_sim.wasm is missing. Build the simulator first: npm run wasm');
  }
  return bytes;
}

export function loadEngine(): Promise<Engine> {
  return Engine.load(wasmBytes().slice());
}

export interface ReferenceCase {
  name: string;
  qubits: number;
  operations: (string | number)[][];
  statevector: [number, number][];
  measured?: number[];
  probabilities?: number[];
}

export function qiskitCases(): ReferenceCase[] {
  return (JSON.parse(readFileSync(FIXTURE, 'utf8')) as { cases: ReferenceCase[] }).cases;
}

/** A stand-in for the browser's Worker: the same handler as src/sim/worker.ts, run asynchronously in this thread. */
export class FakeWorker implements WorkerLike {
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  terminated = false;
  readonly received: WorkerRequest[] = [];
  private readonly handle: (request: WorkerRequest) => Promise<void>;

  constructor(load: () => Promise<Engine> = loadEngine) {
    this.handle = createHandler(
      () => load(),
      (response) =>
        setTimeout(() => {
          if (!this.terminated) this.onmessage?.({ data: response } as MessageEvent<WorkerResponse>);
        }, 0),
    );
  }

  postMessage(message: WorkerRequest) {
    this.received.push(message);
    setTimeout(() => {
      if (!this.terminated) void this.handle(message);
    }, 0);
  }

  terminate() {
    this.terminated = true;
  }
}

export function testClient(workers: FakeWorker[] = []): SimClient {
  return new SimClient(() => {
    const w = new FakeWorker();
    workers.push(w);
    return w;
  }, 'quantum_lab_sim.wasm');
}
