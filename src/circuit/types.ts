// The circuit model shared by the editor, the library, the file format and the simulator client.

/** The single-qubit gates; the names are those of circuit files and of Qiskit. */
export const SINGLE_GATES = ['x', 'y', 'z', 'h', 's', 't'] as const;
export type SingleGate = (typeof SINGLE_GATES)[number];

/** Every operation a circuit can contain: the whitelist of the file format. */
export const OPERATION_GATES = [...SINGLE_GATES, 'cx', 'measure'] as const;
export type OperationGate = (typeof OPERATION_GATES)[number];

export type Operation =
  | { step: number; gate: SingleGate; target: number }
  | { step: number; gate: 'cx'; control: number; target: number }
  | { step: number; gate: 'measure'; target: number };

export const EXAMPLE_IDS = ['bell', 'ghz', 'hh', 'hzh', 'order'] as const;
export type ExampleId = (typeof EXAMPLE_IDS)[number];

export interface Circuit {
  /** Stable, opaque id (a UUID for circuits made in the app); kept by export and import. */
  id: string;
  /** Grows by one every time the circuit is saved in the library. */
  version: number;
  name: string;
  qubits: number;
  /** In the order of their steps; operations of one step act on different qubits. */
  operations: Operation[];
  /** Sampling settings, saved with the circuit so that its counts can be reproduced. */
  shots: number;
  seed: number;
  /** The educational example the circuit was opened from, for its explanation. */
  example?: ExampleId;
  createdAt: string;
  updatedAt: string;
}

/** The hard cap on qubits of the simulator (crates/sim: MAX_QUBITS); see docs/numerical-limitations.md. */
export const HARD_MAX_QUBITS = 20;
/** The default limit, which Settings can raise up to the hard cap. */
export const DEFAULT_MAX_QUBITS = 12;
/** Steps (columns) of a circuit: 0 … MAX_STEPS − 1. */
export const MAX_STEPS = 64;
/** At most one operation per qubit and step. */
export const MAX_OPERATIONS = MAX_STEPS * HARD_MAX_QUBITS;
export const MAX_SHOTS = 1_000_000;
export const MAX_SEED = 4_294_967_295;
export const MAX_NAME_LENGTH = 100;
export const DEFAULT_SHOTS = 1000;
export const DEFAULT_SEED = 42;
/** Resource ids of the JSP-IT interoperability standard. */
export const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,80}$/;

export function isSingleGate(gate: string): gate is SingleGate {
  return (SINGLE_GATES as readonly string[]).includes(gate);
}

/** Bytes of memory the simulator needs for n qubits: the amplitudes (16 bytes each) plus, with every qubit measured,
 * the probabilities, the sampling table (8 bytes each) and the counts (4 bytes each). */
export function memoryBytes(qubits: number): { amplitudes: number; total: number } {
  const states = 2 ** qubits;
  return { amplitudes: states * 16, total: states * (16 + 8 + 8 + 4) };
}
