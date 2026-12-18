import { describe, expect, it } from 'vitest';
import { circuitFromExample } from '../src/circuit/examples';
import { exportDocument, fileName, FORMAT, MAX_FILE_BYTES, parseImport, validateDocument, type ImportIssue, type ImportOptions } from '../src/circuit/format';
import { HARD_MAX_QUBITS } from '../src/circuit/types';
import { issueText } from '../src/pages/LibraryPage';
import { translator } from '../src/i18n';

const options = { maxQubits: 12, now: new Date('2026-12-18T10:00:00Z') };
const NOW = new Date('2026-12-18T10:00:00Z');

function doc(circuits: unknown[], extra: Record<string, unknown> = {}) {
  return { format: FORMAT, formatVersion: 1, app: 'quantum-lab', appVersion: '0.1.0', exportedAt: NOW.toISOString(), data: { circuits }, ...extra };
}

function circuit(fields: Record<string, unknown> = {}) {
  return { id: 'c-1', version: 2, name: 'Bell', qubits: 2, shots: 500, seed: 7, operations: [{ step: 0, gate: 'h', target: 0 }, { step: 1, gate: 'cx', control: 0, target: 1 }], ...fields };
}

function issues(value: unknown, opts: ImportOptions = options): ImportIssue[] {
  const r = validateDocument(value, opts);
  return r.ok ? [] : r.issues;
}

const en = translator('en');

describe('export', () => {
  it('writes the versioned envelope, and the same circuit gives the same document', () => {
    const bell = { ...circuitFromExample('bell', 'Bell state', NOW), id: 'bell-1' };
    const a = exportDocument([bell], '0.1.0', NOW);
    expect(a).toMatchObject({ format: 'quantum-lab-circuits', formatVersion: 1, app: 'quantum-lab', appVersion: '0.1.0', exportedAt: NOW.toISOString(), counts: { circuits: 1 } });
    expect(Object.keys(a.data.circuits[0]!)).toEqual(['id', 'version', 'name', 'qubits', 'shots', 'seed', 'example', 'createdAt', 'updatedAt', 'operations']);
    expect(JSON.stringify(exportDocument([bell], '0.1.0', NOW))).toBe(JSON.stringify(a));
  });

  it('round-trips: an exported file imports to the same circuits, with their ids', () => {
    const circuits = (['bell', 'ghz', 'hzh'] as const).map((id, i) => ({ ...circuitFromExample(id, `Example ${i}`, NOW), id: `c${i}`, version: i + 1 }));
    const text = JSON.stringify(exportDocument(circuits, '0.1.0', NOW));
    const result = parseImport(text, options);
    expect(result).toEqual({ ok: true, circuits });
    if (result.ok) expect(JSON.stringify(exportDocument(result.circuits, '0.1.0', NOW))).toBe(text);
  });

  it('makes safe file names', () => {
    expect(fileName('Bellin tila: ÄÖ / <test>', NOW)).toBe('quantum-lab-bellin-tila-ao-test-2026-12-18.json');
    expect(fileName('???', NOW)).toBe('quantum-lab-circuit-2026-12-18.json');
  });
});

describe('import validation', () => {
  it('accepts a minimal circuit and fills in the defaults', () => {
    const r = validateDocument(doc([{ name: '  Minimal  ', qubits: 1, operations: [] }]), options);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.circuits[0]).toMatchObject({ name: 'Minimal', qubits: 1, version: 1, shots: 1000, seed: 42, operations: [], createdAt: NOW.toISOString() });
    expect(r.circuits[0]!.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('drops unknown fields and keeps nothing but data', () => {
    const r = validateDocument(doc([circuit({ script: 'alert(1)', __proto__: { polluted: true }, example: 'not-an-example' })]), options);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.circuits[0]).not.toHaveProperty('script');
    expect(r.circuits[0]).not.toHaveProperty('example');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('refuses files that are not circuit files', () => {
    expect(parseImport('{ not json', options)).toEqual({ ok: false, issues: [{ code: 'notJson', params: {} }] });
    expect(parseImport('x'.repeat(MAX_FILE_BYTES + 1), options)).toMatchObject({ ok: false, issues: [{ code: 'fileTooLarge' }] });
    expect(issues([])).toEqual([{ code: 'wrongFormat', params: { found: '—', expected: FORMAT } }]);
    expect(issues({ format: 'cashflow-planner-backup', formatVersion: 1 })).toEqual([{ code: 'wrongFormat', params: { found: 'cashflow-planner-backup', expected: FORMAT } }]);
    expect(issues(doc([circuit()], { formatVersion: 2 }))).toEqual([{ code: 'newerVersion', params: { found: 2, supported: 1 } }]);
    expect(issues(doc([circuit()], { formatVersion: '1' }))).toEqual([{ code: 'badVersion', params: {} }]);
    expect(issues(doc([circuit()], { formatVersion: 0 }))).toEqual([{ code: 'badVersion', params: {} }]);
    expect(issues(doc([]))).toEqual([{ code: 'noCircuits', params: {} }]);
    expect(issues({ format: FORMAT, formatVersion: 1, data: {} })).toEqual([{ code: 'field', params: { field: 'data.circuits' } }]);
    expect(issues(doc(Array.from({ length: 201 }, () => circuit())))).toEqual([{ code: 'tooManyCircuits', params: { count: 201, max: 200 } }]);
  });

  it.each([
    ['an unsupported gate', { operations: [{ step: 0, gate: 'ccx', target: 0 }] }, { code: 'unsupportedGate', operation: 1, params: { gate: 'ccx', list: 'x, y, z, h, s, t, cx, measure' } }],
    ['a gate given in capitals', { operations: [{ step: 0, gate: 'H', target: 0 }] }, { code: 'unsupportedGate', params: { gate: 'H' } }],
    ['a gate that is not a string', { operations: [{ step: 0, gate: { evil: true }, target: 0 }] }, { code: 'unsupportedGate', params: { gate: '{"evil":true}' } }],
    ['a qubit out of range', { operations: [{ step: 0, gate: 'x', target: 2 }] }, { code: 'qubitRange', params: { qubit: 2, qubits: 2 } }],
    ['a negative qubit', { operations: [{ step: 0, gate: 'x', target: -1 }] }, { code: 'qubitRange', params: { qubit: -1 } }],
    ['a fractional qubit', { operations: [{ step: 0, gate: 'x', target: 0.5 }] }, { code: 'field', params: { field: 'target' } }],
    ['a step out of range', { operations: [{ step: 64, gate: 'x', target: 0 }] }, { code: 'stepRange', params: { step: '64', max: 63 } }],
    ['a CNOT on one qubit', { operations: [{ step: 0, gate: 'cx', control: 1, target: 1 }] }, { code: 'sameControlTarget' }],
    ['a CNOT without a control', { operations: [{ step: 0, gate: 'cx', target: 1 }] }, { code: 'field', params: { field: 'control' } }],
    ['two gates on one qubit in one step', { operations: [{ step: 0, gate: 'x', target: 0 }, { step: 0, gate: 'z', target: 0 }] }, { code: 'overlap', params: { step: 0 } }],
    ['a gate across a CNOT', { qubits: 3, operations: [{ step: 0, gate: 'cx', control: 0, target: 2 }, { step: 0, gate: 'z', target: 1 }] }, { code: 'overlap' }],
    ['a gate after a measurement', { operations: [{ step: 0, gate: 'measure', target: 0 }, { step: 1, gate: 'x', target: 0 }] }, { code: 'afterMeasurement', params: { qubit: 0, step: 1 } }],
    ['a qubit measured twice', { operations: [{ step: 0, gate: 'measure', target: 1 }, { step: 3, gate: 'measure', target: 1 }] }, { code: 'measuredTwice', params: { qubit: 1 } }],
    ['too many qubits for the limit', { qubits: 13 }, { code: 'tooManyQubits', params: { qubits: 13, max: 12 } }],
    ['no qubits', { qubits: 0 }, { code: 'field', params: { field: 'qubits' } }],
    ['too many operations', { operations: Array.from({ length: 1281 }, () => ({ step: 0, gate: 'x', target: 0 })) }, { code: 'tooManyOperations', params: { count: 1281, max: 1280 } }],
    ['a missing name', { name: '   ' }, { code: 'field', params: { field: 'name' } }],
    ['a long name', { name: 'x'.repeat(101) }, { code: 'field', params: { field: 'name' } }],
    ['an invalid id', { id: 'has spaces' }, { code: 'field', params: { field: 'id' } }],
    ['too many shots', { shots: 1_000_001 }, { code: 'field', params: { field: 'shots' } }],
    ['a negative seed', { seed: -1 }, { code: 'field', params: { field: 'seed' } }],
    ['a version of 0', { version: 0 }, { code: 'field', params: { field: 'version' } }],
    ['operations that are not a list', { operations: 'h 0' }, { code: 'field', params: { field: 'operations' } }],
  ])('refuses %s', (_name, fields, expected) => {
    const found = issues(doc([circuit(fields)]));
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ circuit: 1, ...expected });
  });

  it('applies the qubit limit of Settings, never above the hard cap', () => {
    expect(issues(doc([circuit({ qubits: 13 })]), { maxQubits: 20 })).toEqual([]);
    expect(issues(doc([circuit({ qubits: 21 })]), { maxQubits: 99 })).toMatchObject([{ code: 'tooManyQubits', params: { max: HARD_MAX_QUBITS } }]);
  });

  it('refuses duplicate ids, and lists at most 20 problems', () => {
    expect(issues(doc([circuit(), circuit()]))).toMatchObject([{ code: 'duplicateId', circuit: 2, params: { id: 'c-1' } }]);
    const many = issues(doc(Array.from({ length: 30 }, (_, i) => circuit({ id: `c${i}`, qubits: 'two' }))));
    expect(many).toHaveLength(21);
    expect(many[20]).toEqual({ code: 'moreIssues', params: { count: 10 } });
  });

  it('removes control characters from names and shows untrusted values shortened', () => {
    const r = validateDocument(doc([circuit({ name: 'Be\u0000ll\u0007 ' })]), options);
    expect(r.ok && r.circuits[0]!.name).toBe('Bell');
    const found = issues(doc([circuit({ operations: [{ step: 0, gate: 'g'.repeat(100), target: 0 }] })]));
    expect(String(found[0]!.params.gate)).toHaveLength(30);
  });

  it('explains every problem in words', () => {
    const found = issues(doc([circuit({ name: 'Toffoli', operations: [{ step: 0, gate: 'ccx', target: 0 }] })]));
    expect(issueText(found[0]!, en)).toBe('Circuit 1 (“Toffoli”), operation 1: the gate “ccx” is not supported. Supported: x, y, z, h, s, t, cx, measure.');
    expect(issueText({ code: 'newerVersion', params: { found: 3, supported: 1 } }, translator('fi'))).toBe(
      'Tiedoston muodon versio on 3. Tämä Kvanttilaboratorion versio lukee version 1 ja sitä vanhemmat; päivitä Kvanttilaboratorio tuodaksesi tiedoston.',
    );
  });
});
