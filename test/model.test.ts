import { describe, expect, it } from 'vitest';
import { EXAMPLES, circuitFromExample } from '../src/circuit/examples';
import { bits, ket, labelOrder, phaseAsPi, phaseDegrees } from '../src/circuit/labels';
import { cellAt, emptyCircuit, measuredQubits, place, removeAt, setCnot, setQubits, stepCount, toSimOps } from '../src/circuit/model';
import { MAX_STEPS, memoryBytes, type Circuit } from '../src/circuit/types';

function apply(c: Circuit, gate: Parameters<typeof place>[1], qubit: number, step: number): Circuit {
  const r = place(c, gate, qubit, step);
  if (!r.ok) throw new Error(r.error.code);
  return r.circuit;
}

describe('the circuit model', () => {
  it('places gates and a CNOT with its target on the next qubit', () => {
    let c = emptyCircuit('Bell', 2);
    c = apply(c, 'h', 0, 0);
    c = apply(c, 'cx', 0, 1);
    expect(c.operations).toEqual([
      { step: 0, gate: 'h', target: 0 },
      { step: 1, gate: 'cx', control: 0, target: 1 },
    ]);
    expect(cellAt(c, 1, 1)).toMatchObject({ role: 'target' });
    expect(Array.from(toSimOps(c))).toEqual([3, 0, 0, 6, 0, 1]);
  });

  it('puts the target of a CNOT on the last wire above it', () => {
    const c = apply(emptyCircuit('x', 3), 'cx', 2, 0);
    expect(c.operations[0]).toEqual({ step: 0, gate: 'cx', control: 2, target: 1 });
    expect(place(emptyCircuit('x', 1), 'cx', 0, 0)).toEqual({ ok: false, error: { code: 'needsTwoQubits' } });
  });

  it('replaces what a new operation overlaps, and counts it', () => {
    let c = apply(emptyCircuit('x', 3), 'cx', 0, 0);
    c = apply(c, 'h', 2, 0);
    // Widening the CNOT to q0 → q2 covers the H on q2, which is removed.
    const widened = setCnot(c, c.operations[0]!, 0, 2);
    expect(widened).toMatchObject({ ok: true, removed: 1 });
    if (!widened.ok) return;
    expect(widened.circuit.operations).toEqual([{ step: 0, gate: 'cx', control: 0, target: 2 }]);
    expect(cellAt(widened.circuit, 1, 0)).toMatchObject({ role: 'through' });
    // A gate on a cell the CNOT crosses replaces the CNOT.
    expect(place(widened.circuit, 'x', 1, 0)).toMatchObject({ ok: true, removed: 1 });
    expect(setCnot(widened.circuit, widened.circuit.operations[0]!, 1, 1)).toEqual({ ok: false, error: { code: 'outOfRange' } });
  });

  it('keeps measurements at the end of their wires', () => {
    let c = emptyCircuit('x', 2);
    c = apply(c, 'h', 0, 0);
    c = apply(c, 'measure', 0, 1);
    expect(place(c, 'x', 0, 2)).toEqual({ ok: false, error: { code: 'afterMeasurement', qubit: 0, step: 1 } });
    expect(place(c, 'cx', 1, 3)).toEqual({ ok: false, error: { code: 'afterMeasurement', qubit: 0, step: 1 } });
    expect(place(c, 'measure', 0, 0)).toMatchObject({ ok: true, removed: 2 });
    c = apply(c, 'x', 1, 4);
    expect(place(c, 'measure', 1, 2)).toEqual({ ok: false, error: { code: 'gatesAfterMeasurement', qubit: 1, step: 2 } });
    // Moving a measurement later replaces the earlier one.
    const moved = apply(c, 'measure', 0, 5);
    expect(moved.operations.filter((o) => o.gate === 'measure')).toEqual([{ step: 5, gate: 'measure', target: 0 }]);
    expect(measuredQubits(moved)).toEqual([0]);
    expect(measuredQubits(emptyCircuit('x', 3))).toEqual([0, 1, 2]);
  });

  it('removes operations, and operations on removed qubits', () => {
    let c = emptyCircuit('x', 3);
    c = apply(c, 'h', 2, 0);
    c = apply(c, 'cx', 0, 1);
    expect(removeAt(c, 1, 1).removed).toMatchObject({ gate: 'cx' });
    expect(removeAt(c, 1, 5).removed).toBeUndefined();
    const smaller = setQubits(c, 2);
    expect(smaller.removed).toBe(1);
    expect(smaller.circuit.operations).toEqual([{ step: 1, gate: 'cx', control: 0, target: 1 }]);
  });

  it('refuses cells outside the circuit', () => {
    const c = emptyCircuit('x', 2);
    expect(place(c, 'h', 2, 0)).toEqual({ ok: false, error: { code: 'outOfRange' } });
    expect(place(c, 'h', 0, MAX_STEPS)).toEqual({ ok: false, error: { code: 'outOfRange' } });
  });

  it('shows at least eight steps and one free step after the last operation', () => {
    expect(stepCount(emptyCircuit('x', 1))).toBe(8);
    expect(stepCount(apply(emptyCircuit('x', 1), 'h', 0, 10))).toBe(12);
    expect(stepCount(apply(emptyCircuit('x', 1), 'h', 0, MAX_STEPS - 1))).toBe(MAX_STEPS);
  });

  it('builds valid example circuits', () => {
    for (const e of EXAMPLES) {
      const c = circuitFromExample(e.id, 'Example');
      expect(c.example).toBe(e.id);
      expect(c.qubits).toBe(e.qubits);
      for (const op of c.operations) expect(place({ ...c, operations: c.operations.filter((o) => o !== op) }, op.gate, op.gate === 'cx' ? op.control : op.target, op.step).ok).toBe(true);
    }
  });
});

describe('labels', () => {
  it('write basis states with qubit 0 last (little-endian)', () => {
    expect(ket(bits(1, 3))).toBe('|001⟩');
    expect(ket(bits(4, 3))).toBe('|100⟩');
    expect(labelOrder([0, 1, 2])).toBe('q2 q1 q0');
    expect(labelOrder([2, 0])).toBe('q2 q0');
  });

  it('give phases in degrees and as multiples of π/4', () => {
    expect(phaseDegrees(0, 0)).toBeUndefined();
    expect(phaseDegrees(0, 1)).toBeCloseTo(90);
    expect(phaseDegrees(-1, 0)).toBe(180);
    expect(phaseDegrees(-1, -1e-18)).toBe(180);
    expect(phaseDegrees(Math.SQRT1_2, -Math.SQRT1_2)).toBeCloseTo(-45);
    expect(phaseAsPi(90)).toBe('π/2');
    expect(phaseAsPi(-135)).toBe('−3π/4');
    expect(phaseAsPi(180)).toBe('π');
    expect(phaseAsPi(30)).toBeUndefined();
  });

  it('estimate the memory of the simulator', () => {
    expect(memoryBytes(20)).toEqual({ amplitudes: 16 * 2 ** 20, total: 36 * 2 ** 20 });
  });
});
