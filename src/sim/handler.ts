// The work of the simulation worker, separate from the worker itself so that the tests can run it in Node.js.

import { Engine, EngineError } from './engine';
import { SAMPLE_BATCH, type CircuitInput, type WorkerRequest, type WorkerResponse } from './protocol';

export type Loader = (wasmUrl: string) => Promise<Engine>;

export function createHandler(load: Loader, post: (response: WorkerResponse) => void, now: () => number = () => performance.now()) {
  let wasmUrl = '';
  let engine: Promise<Engine> | undefined;
  let simulated = '';

  const start = () => {
    engine = load(wasmUrl);
    engine.catch(() => undefined);
    simulated = '';
  };

  const ready = async (): Promise<Engine> => {
    if (!engine) throw new EngineError({ code: 'loadFailed', detail: 'the worker was not initialised' });
    try {
      return await engine;
    } catch (e) {
      throw new EngineError({ code: 'loadFailed', detail: e instanceof Error ? e.message : String(e) });
    }
  };

  const run = (e: Engine, circuit: CircuitInput) => {
    const result = e.simulate(circuit.qubits, Uint32Array.from(circuit.ops), circuit.limits);
    simulated = JSON.stringify(circuit);
    return result;
  };

  return async (request: WorkerRequest): Promise<void> => {
    if (request.type === 'init') {
      wasmUrl = request.wasmUrl;
      start();
      return;
    }
    const { id } = request;
    try {
      const e = await ready();
      const t0 = now();
      if (request.type === 'simulate') {
        const result = run(e, request.circuit);
        post({ type: 'simulated', id, result, ms: now() - t0 });
        return;
      }
      if (simulated !== JSON.stringify(request.circuit)) run(e, request.circuit);
      e.startSampling(request.seed);
      let done = 0;
      while (done < request.shots) {
        const batch = Math.min(SAMPLE_BATCH, request.shots - done);
        e.sample(batch);
        done += batch;
        post({ type: 'progress', id, done, total: request.shots });
      }
      post({ type: 'sampled', id, result: { shots: request.shots, seed: request.seed, counts: e.counts() }, ms: now() - t0 });
    } catch (err) {
      if (err instanceof EngineError) {
        post({ type: 'error', id, error: err.info });
        return;
      }
      // The module stopped (a trap, for example when memory runs out): start a fresh copy for the next request.
      post({ type: 'error', id, error: { code: 'crashed', detail: err instanceof Error ? err.message : String(err) } });
      start();
    }
  };
}
