import { describe, expect, it } from 'vitest';
import { toSimOps } from '../src/circuit/model';
import type { Circuit, Operation } from '../src/circuit/types';
import { EngineError } from '../src/sim/engine';
import { FakeWorker, loadEngine, qiskitCases, testClient } from './helpers';

const LIMITS = { maxQubits: 20, maxOperations: 1280 };
const CODES: Record<string, number> = { x: 0, y: 1, z: 2, h: 3, s: 4, t: 5, cx: 6, measure: 7 };

function opsOf(operations: (string | number)[][], measured: number[] = []): Uint32Array {
  const out: number[] = [];
  for (const [name, a, b] of operations) out.push(CODES[name as string]!, a as number, name === 'cx' ? (b as number) : 0);
  for (const q of measured) out.push(7, q, 0);
  return Uint32Array.from(out);
}

function circuit(qubits: number, operations: Operation[]): Circuit {
  return { id: 'c1', version: 1, name: 'Test', qubits, operations, shots: 1000, seed: 42, createdAt: '', updatedAt: '' };
}

describe('the WebAssembly simulator', () => {
  it('matches the Qiskit reference state vectors and probabilities within 1e-10', async () => {
    const engine = await loadEngine();
    const cases = qiskitCases();
    expect(cases.length).toBeGreaterThanOrEqual(20);
    for (const c of cases) {
      const result = engine.simulate(c.qubits, opsOf(c.operations, c.measured), LIMITS, 1 << 20);
      const amplitudes = new Map(result.amplitudes.map(([i, re, im]) => [i, [re, im]]));
      c.statevector.forEach(([re, im], i) => {
        const [gotRe, gotIm] = amplitudes.get(i) ?? [0, 0];
        expect(Math.abs(gotRe! - re), `${c.name} amplitude ${i} (re)`).toBeLessThan(1e-10);
        expect(Math.abs(gotIm! - im), `${c.name} amplitude ${i} (im)`).toBeLessThan(1e-10);
      });
      if (c.probabilities) {
        expect(result.measured).toEqual(c.measured);
        const probabilities = new Map(result.probabilities);
        c.probabilities.forEach((p, outcome) => expect(Math.abs((probabilities.get(outcome) ?? 0) - p), `${c.name} outcome ${outcome}`).toBeLessThan(1e-10));
      }
      expect(Math.abs(result.total - 1)).toBeLessThan(1e-12);
    }
  });

  it('runs circuits from the editor model in simulation order', async () => {
    const engine = await loadEngine();
    // Operations listed out of order are sorted by step: H, then CNOT.
    const bell = circuit(2, [
      { step: 1, gate: 'cx', control: 0, target: 1 },
      { step: 0, gate: 'h', target: 0 },
    ]);
    const result = engine.simulate(2, toSimOps(bell), LIMITS);
    expect(result.probabilities.map(([o, p]) => [o, Number(p.toFixed(12))])).toEqual([
      [0, 0.5],
      [3, 0.5],
    ]);
    expect(result.measured).toEqual([0, 1]);
    expect(result.nonZeroAmplitudes).toBe(2);
  });

  it('samples reproducibly: the same seed gives the same counts, in any batches', async () => {
    const engine = await loadEngine();
    const ops = toSimOps(circuit(3, [0, 1, 2].map((q) => ({ step: 0, gate: 'h' as const, target: q }))));
    engine.simulate(3, ops, LIMITS);
    engine.startSampling(2026);
    engine.sample(10_000);
    const once = engine.counts();
    engine.startSampling(2026);
    engine.sample(1);
    engine.sample(4_999);
    engine.sample(5_000);
    expect(engine.counts()).toEqual(once);
    expect(once.reduce((s, [, c]) => s + c, 0)).toBe(10_000);
    engine.startSampling(2027);
    engine.sample(10_000);
    expect(engine.counts()).not.toEqual(once);
  });

  it('keeps only the largest amplitudes when asked to', async () => {
    const engine = await loadEngine();
    const ops = toSimOps(circuit(10, Array.from({ length: 10 }, (_, q) => ({ step: 0, gate: 'h' as const, target: q }))));
    const result = engine.simulate(10, ops, LIMITS, 100);
    expect(result.amplitudes).toHaveLength(100);
    expect(result.nonZeroAmplitudes).toBe(1024);
    expect(result.amplitudes.map(([i]) => i)).toEqual([...result.amplitudes.map(([i]) => i)].sort((a, b) => a - b));
  });

  it('refuses circuits beyond the limits, with the code and the operation', async () => {
    const engine = await loadEngine();
    expect(engine.maxQubits).toBe(20);
    const run = (qubits: number, ops: number[], limits = LIMITS) => {
      try {
        engine.simulate(qubits, Uint32Array.from(ops), limits);
        return undefined;
      } catch (e) {
        return (e as EngineError).info;
      }
    };
    expect(run(13, [], { maxQubits: 12, maxOperations: 10 })).toEqual({ code: 'tooManyQubits' });
    expect(run(21, [], { maxQubits: 99, maxOperations: 10 })).toEqual({ code: 'tooManyQubits' });
    expect(run(2, [3, 0, 0, 3, 0, 0], { maxQubits: 12, maxOperations: 1 })).toEqual({ code: 'tooManyOperations' });
    expect(run(2, [3, 0, 0, 6, 1, 1])).toEqual({ code: 'sameControlAndTarget', operationIndex: 1 });
    expect(run(2, [7, 0, 0, 0, 0, 0])).toEqual({ code: 'afterMeasurement', operationIndex: 1 });
    expect(run(2, [3, 5, 0])).toEqual({ code: 'qubitOutOfRange', operationIndex: 0 });
    expect(run(1, [42, 0, 0])).toEqual({ code: 'unknownGate', operationIndex: 0 });
    expect(() => engine.sample(10)).toThrow(EngineError);
  });
});

describe('the simulation client', () => {
  const input = { qubits: 2, ops: [3, 0, 0, 6, 0, 1], limits: LIMITS };

  it('simulates and samples through the worker, with progress', async () => {
    const client = testClient();
    const { result } = await client.simulate(input);
    expect(result.probabilities).toHaveLength(2);
    const progress: number[] = [];
    const sampled = await client.sample(input, 120_000, 7, (done) => progress.push(done));
    expect(progress).toEqual([50_000, 100_000, 120_000]);
    expect(sampled.result.counts.map(([o]) => o)).toEqual([0, 3]);
    expect(sampled.result.counts.reduce((s, [, c]) => s + c, 0)).toBe(120_000);
    const again = await client.sample(input, 120_000, 7);
    expect(again.result.counts).toEqual(sampled.result.counts);
  });

  it('cancels by ending the worker, and starts a new one for the next request', async () => {
    const workers: FakeWorker[] = [];
    const client = testClient(workers);
    const pending = client.sample(input, 1_000_000, 1);
    expect(client.busy).toBe(true);
    client.cancel();
    await expect(pending).rejects.toMatchObject({ info: { code: 'cancelled' } });
    expect(workers[0]!.terminated).toBe(true);
    expect(client.busy).toBe(false);
    const { result } = await client.simulate(input);
    expect(result.qubits).toBe(2);
    expect(workers).toHaveLength(2);
    expect(workers[1]!.received[0]).toEqual({ type: 'init', wasmUrl: 'quantum_lab_sim.wasm' });
  });

  it('answers a superseded simulation as cancelled', async () => {
    const client = testClient();
    const first = client.simulate(input);
    const second = client.simulate({ ...input, ops: [0, 0, 0] });
    await expect(first).rejects.toMatchObject({ info: { code: 'cancelled' } });
    expect((await second).result.probabilities).toEqual([[1, 1]]);
  });

  it('reports a module that cannot be loaded', async () => {
    const client = new (await import('../src/sim/client')).SimClient(() => new FakeWorker(() => Promise.reject(new Error('HTTP 404'))), 'missing.wasm');
    await expect(client.simulate(input)).rejects.toMatchObject({ info: { code: 'loadFailed', detail: 'HTTP 404' } });
  });

  it('reports errors of the simulator with their codes', async () => {
    const client = testClient();
    await expect(client.simulate({ ...input, qubits: 13, limits: { maxQubits: 12, maxOperations: 10 } })).rejects.toMatchObject({ info: { code: 'tooManyQubits' } });
  });
});
