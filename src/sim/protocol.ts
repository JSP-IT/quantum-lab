// Messages between the page and the simulation worker.

import type { Entry, EngineErrorInfo, Limits, SimResult } from './engine';

export interface CircuitInput {
  qubits: number;
  /** (kind, a, b) triples, see toSimOps. */
  ops: number[];
  limits: Limits;
}

export type WorkerRequest =
  | { type: 'init'; wasmUrl: string }
  | { type: 'simulate'; id: number; circuit: CircuitInput }
  | { type: 'sample'; id: number; circuit: CircuitInput; shots: number; seed: number };

export interface SampleResult {
  shots: number;
  seed: number;
  /** Non-zero counts, sorted by outcome. */
  counts: Entry[];
}

export type WorkerResponse =
  | { type: 'simulated'; id: number; result: SimResult; ms: number }
  | { type: 'progress'; id: number; done: number; total: number }
  | { type: 'sampled'; id: number; result: SampleResult; ms: number }
  | { type: 'error'; id: number; error: EngineErrorInfo };

/** Shots per batch: progress is reported after each one. */
export const SAMPLE_BATCH = 50_000;
