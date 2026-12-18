// The page's side of the simulation worker: requests, progress, results and cancellation.

import { EngineError, type SimResult } from './engine';
import type { CircuitInput, SampleResult, WorkerRequest, WorkerResponse } from './protocol';

export interface WorkerLike {
  postMessage(message: WorkerRequest): void;
  terminate(): void;
  onmessage: ((event: MessageEvent<WorkerResponse>) => void) | null;
  onerror: ((event: Event) => void) | null;
}

interface Pending {
  resolve(value: { result: unknown; ms: number }): void;
  reject(error: EngineError): void;
  progress?: (done: number, total: number) => void;
  kind: 'simulate' | 'sample';
}

export interface Timed<T> {
  result: T;
  ms: number;
}

export class SimClient {
  private worker: WorkerLike | undefined;
  private readonly pending = new Map<number, Pending>();
  private nextId = 1;
  private readonly factory: () => WorkerLike;
  private readonly wasmUrl: string;

  constructor(factory: () => WorkerLike, wasmUrl: string) {
    this.factory = factory;
    this.wasmUrl = wasmUrl;
  }

  private ensure(): WorkerLike {
    if (this.worker) return this.worker;
    const w = this.factory();
    w.onmessage = (event) => this.receive(event.data);
    w.onerror = () => this.restart({ code: 'crashed', detail: 'the worker failed' });
    w.postMessage({ type: 'init', wasmUrl: this.wasmUrl });
    this.worker = w;
    return w;
  }

  private receive(message: WorkerResponse) {
    const p = this.pending.get(message.id);
    if (!p) return;
    if (message.type === 'progress') {
      p.progress?.(message.done, message.total);
      return;
    }
    this.pending.delete(message.id);
    if (message.type === 'error') p.reject(new EngineError(message.error));
    else p.resolve({ result: message.result, ms: message.ms });
  }

  private request<T>(kind: Pending['kind'], build: (id: number) => WorkerRequest, progress?: Pending['progress']): Promise<Timed<T>> {
    const worker = this.ensure();
    const id = this.nextId++;
    return new Promise<Timed<T>>((resolve, reject) => {
      this.pending.set(id, { kind, resolve: resolve as Pending['resolve'], reject, progress });
      worker.postMessage(build(id));
    });
  }

  /** Simulates a circuit. A newer simulation makes an older one that has not finished answer `cancelled`. */
  simulate(circuit: CircuitInput): Promise<Timed<SimResult>> {
    for (const [id, p] of this.pending) {
      if (p.kind === 'simulate') {
        this.pending.delete(id);
        p.reject(new EngineError({ code: 'cancelled' }));
      }
    }
    return this.request<SimResult>('simulate', (id) => ({ type: 'simulate', id, circuit }));
  }

  /** Samples shots in batches, reporting progress after each batch. */
  sample(circuit: CircuitInput, shots: number, seed: number, progress?: (done: number, total: number) => void): Promise<Timed<SampleResult>> {
    return this.request<SampleResult>('sample', (id) => ({ type: 'sample', id, circuit, shots, seed }), progress);
  }

  /** Whether a request is waiting for its answer. */
  get busy(): boolean {
    return this.pending.size > 0;
  }

  /** Stops whatever the worker is doing: ends it, answers every pending request `cancelled`, and starts a new one on
   * the next request. */
  cancel() {
    this.restart({ code: 'cancelled' });
  }

  private restart(error: EngineError['info']) {
    this.worker?.terminate();
    this.worker = undefined;
    const pending = [...this.pending.values()];
    this.pending.clear();
    for (const p of pending) p.reject(new EngineError(error));
  }

  dispose() {
    this.cancel();
  }
}
