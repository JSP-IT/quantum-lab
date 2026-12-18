// The circuit file format (docs/circuit-format.md): export, and the validation of imported files.
//
// Imported files are untrusted data. They are parsed with JSON.parse only, every field that is used is checked
// (types, ranges, the gate whitelist, sizes), unknown fields are dropped, and nothing in a file is ever executed.

import { newId, sortOperations, span, touched } from './model';
import {
  DEFAULT_SEED,
  DEFAULT_SHOTS,
  EXAMPLE_IDS,
  HARD_MAX_QUBITS,
  ID_PATTERN,
  MAX_NAME_LENGTH,
  MAX_OPERATIONS,
  MAX_SEED,
  MAX_SHOTS,
  MAX_STEPS,
  OPERATION_GATES,
  type Circuit,
  type ExampleId,
  type Operation,
  type OperationGate,
} from './types';

export const FORMAT = 'quantum-lab-circuits';
export const FORMAT_VERSION = 1;
export const APP_ID = 'quantum-lab';
/** Files larger than this are refused before they are read. */
export const MAX_FILE_BYTES = 1024 * 1024;
export const MAX_CIRCUITS_PER_FILE = 200;
const MAX_ISSUES = 20;

export interface CircuitRecord {
  id: string;
  version: number;
  name: string;
  qubits: number;
  shots: number;
  seed: number;
  example?: ExampleId;
  createdAt: string;
  updatedAt: string;
  operations: Operation[];
}

export interface ExportDocument {
  format: typeof FORMAT;
  formatVersion: typeof FORMAT_VERSION;
  app: typeof APP_ID;
  appVersion: string;
  exportedAt: string;
  data: { circuits: CircuitRecord[] };
  counts: { circuits: number };
}

/** An operation with its fields in a fixed order, so the same circuit always gives the same file. */
function operationRecord(op: Operation): Operation {
  return op.gate === 'cx' ? { step: op.step, gate: 'cx', control: op.control, target: op.target } : { step: op.step, gate: op.gate, target: op.target } as Operation;
}

export function circuitRecord(c: Circuit): CircuitRecord {
  return {
    id: c.id,
    version: c.version,
    name: c.name,
    qubits: c.qubits,
    shots: c.shots,
    seed: c.seed,
    ...(c.example ? { example: c.example } : {}),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    operations: sortOperations(c.operations).map(operationRecord),
  };
}

export function exportDocument(circuits: readonly Circuit[], appVersion: string, now = new Date()): ExportDocument {
  return {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    app: APP_ID,
    appVersion,
    exportedAt: now.toISOString(),
    data: { circuits: circuits.map(circuitRecord) },
    counts: { circuits: circuits.length },
  };
}

export type ImportCode =
  | 'fileTooLarge'
  | 'notJson'
  | 'wrongFormat'
  | 'newerVersion'
  | 'badVersion'
  | 'noCircuits'
  | 'tooManyCircuits'
  | 'field'
  | 'tooManyQubits'
  | 'tooManyOperations'
  | 'unsupportedGate'
  | 'qubitRange'
  | 'stepRange'
  | 'sameControlTarget'
  | 'overlap'
  | 'afterMeasurement'
  | 'measuredTwice'
  | 'duplicateId'
  | 'moreIssues';

export interface ImportIssue {
  code: ImportCode;
  /** 1-based number of the circuit in the file, and its name when it has one. */
  circuit?: number;
  name?: string;
  /** 1-based number of the operation in the circuit. */
  operation?: number;
  params: Record<string, string | number>;
}

export type ImportResult = { ok: true; circuits: Circuit[] } | { ok: false; issues: ImportIssue[] };

export interface ImportOptions {
  /** The qubit limit of Settings (at most HARD_MAX_QUBITS). */
  maxQubits: number;
  now?: Date;
}

type Obj = Record<string, unknown>;

function isObject(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function isInt(v: unknown, min: number, max: number): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

/** Removes control characters and surrounding white space. */
export function cleanText(s: string): string {
  return [...s]
    .filter((ch) => {
      const c = ch.codePointAt(0) ?? 0;
      return c >= 32 && c !== 127;
    })
    .join('')
    .trim();
}

/** A short, printable version of an untrusted value for an error message. */
function shown(v: unknown): string {
  const s = typeof v === 'string' ? v : JSON.stringify(v) ?? String(v);
  const clean = cleanText(s);
  return clean.length > 30 ? `${clean.slice(0, 29)}…` : clean;
}

function isoOr(v: unknown, fallback: string): string {
  if (typeof v !== 'string' || v.length > 40) return fallback;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? fallback : d.toISOString();
}

/** Checks one circuit; adds its problems to `issues` and returns it when it has none. */
export function validateCircuit(value: unknown, index: number, options: ImportOptions, issues: ImportIssue[]): Circuit | undefined {
  const start = issues.length;
  const now = (options.now ?? new Date()).toISOString();
  const at = { circuit: index + 1 };
  if (!isObject(value)) {
    issues.push({ code: 'field', ...at, params: { field: 'circuit' } });
    return undefined;
  }
  const name = typeof value.name === 'string' ? cleanText(value.name) : '';
  const where = { ...at, ...(name ? { name: name.slice(0, 60) } : {}) };
  const field = (f: string) => issues.push({ code: 'field', ...where, params: { field: f } });

  if (!name || name.length > MAX_NAME_LENGTH) field('name');
  let id = newId();
  if (value.id !== undefined) {
    if (typeof value.id === 'string' && ID_PATTERN.test(value.id)) id = value.id;
    else field('id');
  }
  let version = 1;
  if (value.version !== undefined) {
    if (isInt(value.version, 1, 1_000_000_000)) version = value.version;
    else field('version');
  }
  let shots = DEFAULT_SHOTS;
  if (value.shots !== undefined) {
    if (isInt(value.shots, 1, MAX_SHOTS)) shots = value.shots;
    else field('shots');
  }
  let seed = DEFAULT_SEED;
  if (value.seed !== undefined) {
    if (isInt(value.seed, 0, MAX_SEED)) seed = value.seed;
    else field('seed');
  }
  const example = (EXAMPLE_IDS as readonly unknown[]).includes(value.example) ? (value.example as ExampleId) : undefined;

  const qubits = value.qubits;
  if (!isInt(qubits, 1, Number.MAX_SAFE_INTEGER)) {
    field('qubits');
    return undefined;
  }
  const limit = Math.min(options.maxQubits, HARD_MAX_QUBITS);
  if (qubits > limit) {
    issues.push({ code: 'tooManyQubits', ...where, params: { qubits, max: limit } });
    return undefined;
  }
  if (!Array.isArray(value.operations)) {
    field('operations');
    return undefined;
  }
  if (value.operations.length > MAX_OPERATIONS) {
    issues.push({ code: 'tooManyOperations', ...where, params: { count: value.operations.length, max: MAX_OPERATIONS } });
    return undefined;
  }

  const operations: Operation[] = [];
  value.operations.forEach((raw: unknown, i: number) => {
    const opAt = { ...where, operation: i + 1 };
    if (!isObject(raw)) {
      issues.push({ code: 'field', ...opAt, params: { field: 'operation' } });
      return;
    }
    const gate = raw.gate;
    if (typeof gate !== 'string' || !(OPERATION_GATES as readonly string[]).includes(gate)) {
      issues.push({ code: 'unsupportedGate', ...opAt, params: { gate: shown(gate), list: OPERATION_GATES.join(', ') } });
      return;
    }
    if (!isInt(raw.step, 0, MAX_STEPS - 1)) {
      issues.push({ code: 'stepRange', ...opAt, params: { step: shown(raw.step), max: MAX_STEPS - 1 } });
      return;
    }
    const qubitOk = (q: unknown, f: string): q is number => {
      if (isInt(q, 0, qubits - 1)) return true;
      if (typeof q === 'number' && Number.isInteger(q)) issues.push({ code: 'qubitRange', ...opAt, params: { qubit: q, qubits } });
      else issues.push({ code: 'field', ...opAt, params: { field: f } });
      return false;
    };
    if (!qubitOk(raw.target, 'target')) return;
    if (gate === 'cx') {
      if (!qubitOk(raw.control, 'control')) return;
      if (raw.control === raw.target) {
        issues.push({ code: 'sameControlTarget', ...opAt, params: {} });
        return;
      }
      operations.push({ step: raw.step, gate: 'cx', control: raw.control, target: raw.target });
    } else {
      operations.push({ step: raw.step, gate: gate as Exclude<OperationGate, 'cx'>, target: raw.target } as Operation);
    }
  });

  if (issues.length === start) {
    // Operations of one step must act on separate wires, and nothing may follow a qubit's measurement.
    const sorted = sortOperations(operations);
    const measuredAt = new Map<number, number>();
    sorted.forEach((op, i) => {
      const prev = sorted.slice(0, i).find((o) => o.step === op.step && span(o)[0] <= span(op)[1] && span(op)[0] <= span(o)[1]);
      if (prev) issues.push({ code: 'overlap', ...where, params: { step: op.step } });
      for (const q of touched(op)) {
        const m = measuredAt.get(q);
        if (m !== undefined) {
          issues.push({ code: op.gate === 'measure' ? 'measuredTwice' : 'afterMeasurement', ...where, params: { qubit: q, step: op.step } });
        }
      }
      if (op.gate === 'measure') measuredAt.set(op.target, op.step);
    });
  }
  if (issues.length > start) return undefined;
  return {
    id,
    version,
    name,
    qubits,
    shots,
    seed,
    ...(example ? { example } : {}),
    createdAt: isoOr(value.createdAt, now),
    updatedAt: isoOr(value.updatedAt, now),
    operations: sortOperations(operations),
  };
}

function limitIssues(issues: ImportIssue[]): ImportIssue[] {
  if (issues.length <= MAX_ISSUES) return issues;
  return [...issues.slice(0, MAX_ISSUES), { code: 'moreIssues', params: { count: issues.length - MAX_ISSUES } }];
}

/** Checks a parsed document completely; returns every circuit, or the problems and no circuits. */
export function validateDocument(doc: unknown, options: ImportOptions): ImportResult {
  const fail = (code: ImportCode, params: Record<string, string | number> = {}): ImportResult => ({ ok: false, issues: [{ code, params }] });
  if (!isObject(doc) || doc.format !== FORMAT) {
    return fail('wrongFormat', { found: isObject(doc) && doc.format !== undefined ? shown(doc.format) : '—', expected: FORMAT });
  }
  if (typeof doc.formatVersion !== 'number' || !Number.isInteger(doc.formatVersion) || doc.formatVersion < 1) return fail('badVersion');
  if (doc.formatVersion > FORMAT_VERSION) return fail('newerVersion', { found: doc.formatVersion, supported: FORMAT_VERSION });
  const circuits = isObject(doc.data) ? doc.data.circuits : undefined;
  if (!Array.isArray(circuits)) return fail('field', { field: 'data.circuits' });
  if (circuits.length === 0) return fail('noCircuits');
  if (circuits.length > MAX_CIRCUITS_PER_FILE) return fail('tooManyCircuits', { count: circuits.length, max: MAX_CIRCUITS_PER_FILE });

  const issues: ImportIssue[] = [];
  const out: Circuit[] = [];
  const ids = new Set<string>();
  circuits.forEach((value, i) => {
    const c = validateCircuit(value, i, options, issues);
    if (!c) return;
    if (ids.has(c.id)) issues.push({ code: 'duplicateId', circuit: i + 1, name: c.name, params: { id: c.id } });
    ids.add(c.id);
    out.push(c);
  });
  return issues.length ? { ok: false, issues: limitIssues(issues) } : { ok: true, circuits: out };
}

/** Parses and checks the text of a file. */
export function parseImport(text: string, options: ImportOptions): ImportResult {
  if (text.length > MAX_FILE_BYTES) return { ok: false, issues: [{ code: 'fileTooLarge', params: { max: '1 MiB' } }] };
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    return { ok: false, issues: [{ code: 'notJson', params: {} }] };
  }
  return validateDocument(doc, options);
}

/** A file name for an export: letters, digits and hyphens only. */
export function fileName(name: string, now = new Date()): string {
  const slug = name
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 40);
  return `quantum-lab-${slug || 'circuit'}-${now.toISOString().slice(0, 10)}.json`;
}
