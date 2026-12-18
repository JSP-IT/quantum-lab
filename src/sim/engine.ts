// A thin wrapper over the simulator's WebAssembly interface (crates/sim/src/abi.rs). It runs inside the web worker,
// and in Node.js for the tests. The module is plain WebAssembly with no imports: it can compute, nothing else.

export const ABI_VERSION = 1;

interface Exports {
  memory: WebAssembly.Memory;
  ql_abi_version(): number;
  ql_max_qubits(): number;
  ql_max_operations(): number;
  ql_input(len: number): number;
  ql_simulate(qubits: number, maxQubits: number, maxOperations: number): number;
  ql_error_index(): number;
  ql_state_ptr(): number;
  ql_state_len(): number;
  ql_probabilities_ptr(): number;
  ql_probabilities_len(): number;
  ql_measured_mask(): number;
  ql_sample_start(seedLo: number, seedHi: number): number;
  ql_sample(shots: number): number;
  ql_counts_ptr(): number;
}

export type EngineErrorCode =
  | 'noQubits'
  | 'tooManyQubits'
  | 'tooManyOperations'
  | 'qubitOutOfRange'
  | 'sameControlAndTarget'
  | 'afterMeasurement'
  | 'unknownGate'
  | 'outOfMemory'
  | 'invalidRequest'
  | 'abiMismatch'
  | 'crashed'
  | 'loadFailed'
  | 'cancelled';

const CODES: Record<number, EngineErrorCode> = {
  1: 'noQubits',
  2: 'tooManyQubits',
  3: 'tooManyOperations',
  4: 'qubitOutOfRange',
  5: 'sameControlAndTarget',
  6: 'afterMeasurement',
  7: 'unknownGate',
  8: 'outOfMemory',
  9: 'invalidRequest',
};

export interface EngineErrorInfo {
  code: EngineErrorCode;
  /** 0-based index of the operation, in simulation order. */
  operationIndex?: number;
  detail?: string;
}

export class EngineError extends Error {
  readonly info: EngineErrorInfo;
  constructor(info: EngineErrorInfo) {
    super(info.detail ? `${info.code}: ${info.detail}` : info.code);
    this.name = 'EngineError';
    this.info = info;
  }
}

export interface Limits {
  maxQubits: number;
  maxOperations: number;
}

/** [basis index, re, im] */
export type Amplitude = [number, number, number];
/** [outcome, probability] or [outcome, count] */
export type Entry = [number, number];

export interface SimResult {
  qubits: number;
  /** The measured qubits, ascending; every qubit when the circuit has no measurement. */
  measured: number[];
  /** 2^qubits. */
  basisStates: number;
  /** Non-zero amplitudes (|a| ≥ 1e-12), at most `keep`, sorted by basis index. */
  amplitudes: Amplitude[];
  nonZeroAmplitudes: number;
  /** 2^measured. */
  outcomes: number;
  /** Non-zero outcome probabilities, at most `keep`, sorted by outcome. */
  probabilities: Entry[];
  nonZeroOutcomes: number;
  /** The sum of all probabilities: 1 up to rounding. */
  total: number;
}

const ZERO = 1e-24; // |a|² below this (|a| < 1e-12) counts as zero.

/** Keeps the `keep` entries with the largest weight, in index order. */
function largest<T extends [number, ...number[]]>(entries: T[], weight: (e: T) => number, keep: number): T[] {
  if (entries.length <= keep) return entries;
  return [...entries].sort((a, b) => weight(b) - weight(a) || a[0] - b[0]).slice(0, keep).sort((a, b) => a[0] - b[0]);
}

export class Engine {
  private readonly x: Exports;
  readonly maxQubits: number;
  readonly maxOperations: number;

  private constructor(x: Exports) {
    this.x = x;
    this.maxQubits = x.ql_max_qubits();
    this.maxOperations = x.ql_max_operations();
  }

  /** Compiles and starts the module from its bytes. */
  static async load(bytes: BufferSource): Promise<Engine> {
    const { instance } = await WebAssembly.instantiate(bytes, {});
    const x = instance.exports as unknown as Exports;
    if (typeof x.ql_abi_version !== 'function' || x.ql_abi_version() !== ABI_VERSION) {
      throw new EngineError({ code: 'abiMismatch' });
    }
    return new Engine(x);
  }

  private check(status: number): void {
    if (status === 0) return;
    // WebAssembly returns i32: u32::MAX (no operation) arrives as −1.
    const index = this.x.ql_error_index() >>> 0;
    throw new EngineError({ code: CODES[status] ?? 'invalidRequest', ...(index !== 0xffffffff ? { operationIndex: index } : {}) });
  }

  /** Simulates a circuit given as (kind, a, b) triples; see toSimOps. */
  simulate(qubits: number, ops: Uint32Array, limits: Limits, keep = 4096): SimResult {
    const ptr = this.x.ql_input(ops.length);
    if (ptr === 0) throw new EngineError({ code: ops.length > this.maxOperations * 3 ? 'tooManyOperations' : 'outOfMemory' });
    new Uint32Array(this.x.memory.buffer, ptr, ops.length).set(ops);
    this.check(this.x.ql_simulate(qubits, limits.maxQubits, limits.maxOperations));

    // Views are made after the call: the memory may have grown, which replaces its buffer.
    const memory = this.x.memory.buffer;
    const len = this.x.ql_state_len();
    const state = new Float64Array(memory, this.x.ql_state_ptr(), len * 2);
    const amplitudes: Amplitude[] = [];
    for (let i = 0; i < len; i++) {
      const re = state[i * 2]!;
      const im = state[i * 2 + 1]!;
      if (re * re + im * im >= ZERO) amplitudes.push([i, re, im]);
    }
    const plen = this.x.ql_probabilities_len();
    const probs = new Float64Array(memory, this.x.ql_probabilities_ptr(), plen);
    const probabilities: Entry[] = [];
    let total = 0;
    for (let i = 0; i < plen; i++) {
      const p = probs[i]!;
      total += p;
      if (p >= ZERO) probabilities.push([i, p]);
    }
    const mask = this.x.ql_measured_mask();
    const measured = Array.from({ length: qubits }, (_, q) => q).filter((q) => (mask >>> q) & 1);
    return {
      qubits,
      measured,
      basisStates: len,
      amplitudes: largest(amplitudes, (a) => a[1] * a[1] + a[2] * a[2], keep),
      nonZeroAmplitudes: amplitudes.length,
      outcomes: plen,
      probabilities: largest(probabilities, (e) => e[1], keep),
      nonZeroOutcomes: probabilities.length,
      total,
    };
  }

  /** Starts sampling the outcomes of the last simulation; seeds are 0 … 2^32 − 1. */
  startSampling(seed: number): void {
    this.check(this.x.ql_sample_start(seed >>> 0, 0));
  }

  /** Draws more shots; the counts add up. */
  sample(shots: number): void {
    this.check(this.x.ql_sample(shots));
  }

  /** The non-zero counts, at most `keep` (the largest), sorted by outcome. */
  counts(keep = 4096): Entry[] {
    const len = this.x.ql_probabilities_len();
    const counts = new Uint32Array(this.x.memory.buffer, this.x.ql_counts_ptr(), len);
    const out: Entry[] = [];
    for (let i = 0; i < len; i++) if (counts[i]) out.push([i, counts[i]!]);
    return largest(out, (e) => e[1], keep);
  }
}
