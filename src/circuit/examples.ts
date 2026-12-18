// The educational example circuits. Their explanations are in src/i18n/examples.ts.

import { emptyCircuit } from './model';
import type { Circuit, ExampleId, Operation } from './types';

export interface ExampleDefinition {
  id: ExampleId;
  qubits: number;
  operations: Operation[];
  /** The exact outcome probabilities the explanation derives, as [outcome label, probability]. */
  expected: [string, number][];
}

export const EXAMPLES: readonly ExampleDefinition[] = [
  {
    id: 'bell',
    qubits: 2,
    operations: [
      { step: 0, gate: 'h', target: 0 },
      { step: 1, gate: 'cx', control: 0, target: 1 },
      { step: 2, gate: 'measure', target: 0 },
      { step: 2, gate: 'measure', target: 1 },
    ],
    expected: [['00', 0.5], ['11', 0.5]],
  },
  {
    id: 'ghz',
    qubits: 3,
    operations: [
      { step: 0, gate: 'h', target: 0 },
      { step: 1, gate: 'cx', control: 0, target: 1 },
      { step: 2, gate: 'cx', control: 1, target: 2 },
      { step: 3, gate: 'measure', target: 0 },
      { step: 3, gate: 'measure', target: 1 },
      { step: 3, gate: 'measure', target: 2 },
    ],
    expected: [['000', 0.5], ['111', 0.5]],
  },
  {
    id: 'hh',
    qubits: 1,
    operations: [
      { step: 0, gate: 'h', target: 0 },
      { step: 1, gate: 'h', target: 0 },
      { step: 2, gate: 'measure', target: 0 },
    ],
    expected: [['0', 1]],
  },
  {
    id: 'hzh',
    qubits: 1,
    operations: [
      { step: 0, gate: 'h', target: 0 },
      { step: 1, gate: 'z', target: 0 },
      { step: 2, gate: 'h', target: 0 },
      { step: 3, gate: 'measure', target: 0 },
    ],
    expected: [['1', 1]],
  },
  {
    id: 'order',
    qubits: 3,
    operations: [
      { step: 0, gate: 'x', target: 0 },
      { step: 1, gate: 'measure', target: 0 },
      { step: 1, gate: 'measure', target: 1 },
      { step: 1, gate: 'measure', target: 2 },
    ],
    expected: [['001', 1]],
  },
];

export function exampleById(id: ExampleId): ExampleDefinition {
  const found = EXAMPLES.find((e) => e.id === id);
  if (!found) throw new Error(`unknown example ${id}`);
  return found;
}

/** A new, unsaved circuit from an example. */
export function circuitFromExample(id: ExampleId, name: string, now = new Date()): Circuit {
  const e = exampleById(id);
  return { ...emptyCircuit(name, e.qubits, now), operations: e.operations.map((op) => ({ ...op })), example: id };
}
