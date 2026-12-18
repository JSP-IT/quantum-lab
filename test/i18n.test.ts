import { describe, expect, it } from 'vitest';
import { EXAMPLE_IDS } from '../src/circuit/types';
import { en } from '../src/i18n/en';
import { EXAMPLE_TEXTS } from '../src/i18n/examples';
import { fi } from '../src/i18n/fi';
import { formatBytes, formatComplex, formatDecimal, formatInteger, formatPercent } from '../src/i18n/format';
import { translator } from '../src/i18n';

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('translations', () => {
  it('have the same keys in Finnish and English', () => {
    expect(Object.keys(fi).sort()).toEqual(Object.keys(en).sort());
  });

  it('have the same placeholders in both languages, and no empty texts', () => {
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(placeholders(fi[key]), key).toEqual(placeholders(en[key]));
      expect(en[key].trim(), key).not.toBe('');
      expect(fi[key].trim(), key).not.toBe('');
    }
  });

  it('explain every example in both languages, with the same steps and formulas', () => {
    for (const id of EXAMPLE_IDS) {
      const a = EXAMPLE_TEXTS.en[id];
      const b = EXAMPLE_TEXTS.fi[id];
      expect(b.steps.length, id).toBe(a.steps.length);
      a.steps.forEach((step, i) => {
        expect(!!b.steps[i]!.formula, `${id} step ${i + 1}`).toBe(!!step.formula);
        // The visual formulas are language-neutral apart from words such as "index".
        if (step.formula && !/index/.test(step.formula.visual)) expect(b.steps[i]!.formula!.visual).toBe(step.formula.visual);
        if (step.formula) expect(b.steps[i]!.formula!.spoken).not.toBe(step.formula.spoken);
      });
      for (const text of [a, b]) {
        expect(text.title && text.summary && text.takeaway, id).toBeTruthy();
      }
    }
  });

  it('fill in placeholders', () => {
    expect(translator('en')('results.done', { ms: 3, qubits: 2, operations: 4 })).toBe('Simulated in 3 ms. Qubits: 2, operations: 4.');
    expect(translator('fi')('results.done', { ms: 3, qubits: 2, operations: 4 })).toBe('Simuloitu 3 ms:ssa. Kubitteja: 2, operaatioita: 4.');
    expect(translator('fi')('app.name')).toBe('Kvanttilaboratorio');
  });
});

describe('number formatting', () => {
  it('uses the locale of the language', () => {
    expect(formatPercent(0.5, 'en')).toBe('50.00%');
    expect(formatPercent(0.5, 'fi')).toBe('50,00\u00a0%');
    expect(formatInteger(1000000, 'en')).toBe('1,000,000');
    expect(formatInteger(1000000, 'fi')).toBe('1\u00a0000\u00a0000');
    expect(formatDecimal(Math.SQRT1_2, 4, 'fi')).toBe('0,7071');
  });

  it('writes complex numbers without negative zeros', () => {
    expect(formatComplex(Math.SQRT1_2, 0, 'en')).toBe('0.7071 + 0.0000i');
    expect(formatComplex(-1e-17, -0.5, 'en')).toBe('0.0000 − 0.5000i');
    expect(formatComplex(0.5, -1e-13, 'en')).toBe('0.5000 + 0.0000i');
    expect(formatComplex(-0.5, 0.25, 'fi')).toBe('−0,5000 + 0,2500i');
  });

  it('writes memory sizes in binary units', () => {
    expect(formatBytes(16 * 1024 * 1024, 'en')).toBe('16 MiB');
    expect(formatBytes(1536, 'en')).toBe('1.5 KiB');
    expect(formatBytes(36 * 1024 * 1024, 'fi')).toBe('36 MiB');
  });
});
