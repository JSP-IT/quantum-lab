// Numbers are formatted with the browser's locale data (Intl), never by hand.

export type Language = 'en' | 'fi';

const LOCALES: Record<Language, string> = { en: 'en-GB', fi: 'fi-FI' };

export function locale(language: Language): string {
  return LOCALES[language];
}

export function formatInteger(n: number, language: Language): string {
  return new Intl.NumberFormat(locale(language), { maximumFractionDigits: 0 }).format(n);
}

export function formatDecimal(x: number, digits: number, language: Language): string {
  const value = Math.abs(x) < 0.5 * 10 ** -digits ? 0 : x;
  return new Intl.NumberFormat(locale(language), { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

export function formatPercent(p: number, language: Language, digits = 2): string {
  const value = Math.abs(p) < 0.5 * 10 ** -(digits + 2) ? 0 : p;
  return new Intl.NumberFormat(locale(language), { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
}

/** `0.7071 + 0.0000i`, `−0.5000 − 0.5000i` (Finnish: `0,7071 + 0,0000i`). */
export function formatComplex(re: number, im: number, language: Language, digits = 4): string {
  const imag = formatDecimal(Math.abs(im), digits, language);
  const negative = im < 0 && Math.abs(im) >= 0.5 * 10 ** -digits;
  return `${formatDecimal(re, digits, language)} ${negative ? '−' : '+'} ${imag}i`;
}

/** 16 KiB, 1 MiB, 16 MiB. */
export function formatBytes(bytes: number, language: Language): string {
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  const digits = value < 10 && unit > 0 && !Number.isInteger(value) ? 1 : 0;
  return `${new Intl.NumberFormat(locale(language), { maximumFractionDigits: digits }).format(value)} ${units[unit]}`;
}

export function formatDateTime(iso: string, language: Language): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(locale(language), { dateStyle: 'medium', timeStyle: 'short' }).format(d);
}
