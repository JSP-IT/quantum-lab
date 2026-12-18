// Pure functions that edit circuits. They never change their input; every edit returns a new circuit.

import {
  DEFAULT_SEED,
  DEFAULT_SHOTS,
  MAX_STEPS,
  type Circuit,
  type Operation,
  type OperationGate,
} from './types';

export function newId(): string {
  return crypto.randomUUID();
}

export function emptyCircuit(name: string, qubits = 2, now = new Date()): Circuit {
  const iso = now.toISOString();
  return { id: newId(), version: 1, name, qubits, operations: [], shots: DEFAULT_SHOTS, seed: DEFAULT_SEED, createdAt: iso, updatedAt: iso };
}

/** The qubits an operation acts on. */
export function touched(op: Operation): number[] {
  return op.gate === 'cx' ? [op.control, op.target] : [op.target];
}

/** The lowest and highest qubit an operation occupies in its step (a CNOT also occupies the wires between). */
export function span(op: Operation): [number, number] {
  const qs = touched(op);
  return [Math.min(...qs), Math.max(...qs)];
}

function overlaps(a: Operation, b: Operation): boolean {
  if (a.step !== b.step) return false;
  const [a0, a1] = span(a);
  const [b0, b1] = span(b);
  return a0 <= b1 && b0 <= a1;
}

/** Operations in the order they are simulated: by step, then by lowest qubit. */
export function sortOperations(ops: readonly Operation[]): Operation[] {
  return [...ops].sort((a, b) => a.step - b.step || span(a)[0] - span(b)[0]);
}

export type CellRole = 'gate' | 'measure' | 'control' | 'target' | 'through';

export interface Cell {
  op: Operation;
  role: CellRole;
}

/** What occupies the cell of a qubit and a step, if anything. */
export function cellAt(circuit: Circuit, qubit: number, step: number): Cell | undefined {
  for (const op of circuit.operations) {
    if (op.step !== step) continue;
    if (op.gate === 'cx') {
      if (op.control === qubit) return { op, role: 'control' };
      if (op.target === qubit) return { op, role: 'target' };
      const [lo, hi] = span(op);
      if (qubit > lo && qubit < hi) return { op, role: 'through' };
    } else if (op.target === qubit) {
      return { op, role: op.gate === 'measure' ? 'measure' : 'gate' };
    }
  }
  return undefined;
}

/** The measurement of a qubit, if it has one. */
export function measurementOf(circuit: Circuit, qubit: number): Operation | undefined {
  return circuit.operations.find((op) => op.gate === 'measure' && op.target === qubit);
}

/** The measured qubits in ascending order; all qubits when there is no measurement (as the simulator does). */
export function measuredQubits(circuit: Circuit): number[] {
  const measured = [...new Set(circuit.operations.filter((op) => op.gate === 'measure').map((op) => op.target))].sort((a, b) => a - b);
  return measured.length ? measured : Array.from({ length: circuit.qubits }, (_, q) => q);
}

/** The number of columns the editor shows: at least 8, and one free column after the last operation. */
export function stepCount(circuit: Circuit): number {
  const last = circuit.operations.reduce((m, op) => Math.max(m, op.step), -1);
  return Math.min(MAX_STEPS, Math.max(8, last + 2));
}

export type PlaceError =
  | { code: 'afterMeasurement'; qubit: number; step: number }
  | { code: 'gatesAfterMeasurement'; qubit: number; step: number }
  | { code: 'needsTwoQubits' }
  | { code: 'outOfRange' };

export type PlaceResult = { ok: true; circuit: Circuit; removed: number } | { ok: false; error: PlaceError };

/** The default target of a CNOT whose control is `qubit`: the next qubit, or the one before on the last wire. */
export function defaultCnotTarget(qubit: number, qubits: number): number {
  return qubit + 1 < qubits ? qubit + 1 : qubit - 1;
}

/** Places a gate on a cell: a CNOT gets its control there and its target on the next qubit. */
export function place(circuit: Circuit, gate: OperationGate, qubit: number, step: number): PlaceResult {
  if (gate === 'cx') {
    if (circuit.qubits < 2) return { ok: false, error: { code: 'needsTwoQubits' } };
    return insert(circuit, { step, gate, control: qubit, target: defaultCnotTarget(qubit, circuit.qubits) });
  }
  return insert(circuit, gate === 'measure' ? { step, gate, target: qubit } : { step, gate, target: qubit });
}

/**
 * Adds an operation. Operations it overlaps in its step are removed (and counted); a measurement that moves replaces
 * the qubit's earlier measurement. Refused when a gate would follow a measurement of the same qubit, or a measurement
 * would come before gates on its qubit.
 */
export function insert(circuit: Circuit, op: Operation): PlaceResult {
  const qs = touched(op);
  if (op.step < 0 || op.step >= MAX_STEPS || !Number.isInteger(op.step) || qs.some((q) => q < 0 || q >= circuit.qubits || !Number.isInteger(q))) {
    return { ok: false, error: { code: 'outOfRange' } };
  }
  if (op.gate === 'cx' && op.control === op.target) return { ok: false, error: { code: 'outOfRange' } };
  const kept = circuit.operations.filter((o) => !overlaps(o, op) && !(op.gate === 'measure' && o.gate === 'measure' && o.target === op.target));
  for (const q of qs) {
    if (op.gate === 'measure') {
      const later = kept.find((o) => o.step > op.step && touched(o).includes(q));
      if (later) return { ok: false, error: { code: 'gatesAfterMeasurement', qubit: q, step: op.step } };
    } else {
      const m = kept.find((o) => o.gate === 'measure' && o.target === q);
      if (m && m.step < op.step) return { ok: false, error: { code: 'afterMeasurement', qubit: q, step: m.step } };
    }
  }
  const removed = circuit.operations.length - kept.length;
  return { ok: true, circuit: { ...circuit, operations: sortOperations([...kept, op]) }, removed };
}

/** Removes the operation on a cell (not when the cell is only crossed by a CNOT). */
export function removeAt(circuit: Circuit, qubit: number, step: number): { circuit: Circuit; removed?: Operation } {
  const cell = cellAt(circuit, qubit, step);
  if (!cell || cell.role === 'through') return { circuit };
  return { circuit: { ...circuit, operations: circuit.operations.filter((o) => o !== cell.op) }, removed: cell.op };
}

/** Changes the control and target of a CNOT. */
export function setCnot(circuit: Circuit, op: Operation, control: number, target: number): PlaceResult {
  if (op.gate !== 'cx' || control === target) return { ok: false, error: { code: 'outOfRange' } };
  const without = { ...circuit, operations: circuit.operations.filter((o) => o !== op) };
  return insert(without, { step: op.step, gate: 'cx', control, target });
}

/** Changes the number of qubits; operations on qubits that no longer exist are removed. */
export function setQubits(circuit: Circuit, qubits: number): { circuit: Circuit; removed: number } {
  const kept = circuit.operations.filter((op) => touched(op).every((q) => q < qubits));
  return { circuit: { ...circuit, qubits, operations: kept }, removed: circuit.operations.length - kept.length };
}

/** The number of operations that touch a qubit. */
export function operationsOn(circuit: Circuit, qubit: number): number {
  return circuit.operations.filter((op) => touched(op).includes(qubit)).length;
}

const SIM_CODES: Record<OperationGate, number> = { x: 0, y: 1, z: 2, h: 3, s: 4, t: 5, cx: 6, measure: 7 };

/** The operations as the simulator's input: three numbers each (kind, a, b), in simulation order. */
export function toSimOps(circuit: Circuit): Uint32Array {
  const ops = sortOperations(circuit.operations);
  const out = new Uint32Array(ops.length * 3);
  ops.forEach((op, i) => {
    out[i * 3] = SIM_CODES[op.gate];
    out[i * 3 + 1] = op.gate === 'cx' ? op.control : op.target;
    out[i * 3 + 2] = op.gate === 'cx' ? op.target : 0;
  });
  return out;
}

/** The short symbol of an operation, as drawn in the editor. */
export function symbol(gate: OperationGate): string {
  return gate === 'cx' ? 'CNOT' : gate === 'measure' ? 'M' : gate.toUpperCase();
}
