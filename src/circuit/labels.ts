// Basis-state labels and phases. Labels are never translated.
//
// Little-endian order (docs/conventions.md): the label of a basis state lists qubit n−1 first and qubit 0 last, so the
// label read as a binary number is the basis index, as in Qiskit.

/** Amplitudes and probabilities smaller than this are shown as 0. */
export const ZERO_TOLERANCE = 1e-12;

/** The digits of a basis index or an outcome, most significant (highest qubit) first. */
export function bits(index: number, width: number): string {
  return index.toString(2).padStart(width, '0');
}

/** `|010⟩`. */
export function ket(label: string): string {
  return `|${label}⟩`;
}

/** The qubits of a label, in the order of its digits: `q2 q1 q0`, or `q2 q0` for the measured qubits 0 and 2. */
export function labelOrder(qubits: readonly number[]): string {
  return [...qubits]
    .sort((a, b) => b - a)
    .map((q) => `q${q}`)
    .join(' ');
}

/** The phase of an amplitude in degrees, in (−180, 180]; undefined for an amplitude that is 0. */
export function phaseDegrees(re: number, im: number): number | undefined {
  if (Math.hypot(re, im) < ZERO_TOLERANCE) return undefined;
  const d = (Math.atan2(im, re) * 180) / Math.PI;
  const rounded = Math.abs(d) < 1e-9 ? 0 : d;
  return rounded <= -180 + 1e-9 ? 180 : rounded;
}

/** The phase as a multiple of π/4 when it is one (`π/2`, `−3π/4`, `π`), otherwise undefined. */
export function phaseAsPi(degrees: number): string | undefined {
  const k = degrees / 45;
  const n = Math.round(k);
  if (Math.abs(k - n) > 1e-7) return undefined;
  const names: Record<number, string> = { 0: '0', 1: 'π/4', 2: 'π/2', 3: '3π/4', 4: 'π', [-1]: '−π/4', [-2]: '−π/2', [-3]: '−3π/4' };
  return names[n];
}
