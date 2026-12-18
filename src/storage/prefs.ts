// Preferences and the circuit being edited, in the browser's localStorage. A stored draft is checked like an imported
// file before it is used.

import { validateCircuit } from '../circuit/format';
import { DEFAULT_MAX_QUBITS, HARD_MAX_QUBITS, type Circuit } from '../circuit/types';
import type { Language } from '../i18n/format';

const PREFS = 'quantum-lab:prefs';
const DRAFT = 'quantum-lab:draft';

export interface Prefs {
  language: Language;
  maxQubits: number;
}

function storage(): Storage | undefined {
  try {
    return typeof localStorage === 'undefined' ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

export function loadPrefs(fallbackLanguage: Language): Prefs {
  const defaults: Prefs = { language: fallbackLanguage, maxQubits: DEFAULT_MAX_QUBITS };
  try {
    const raw = JSON.parse(storage()?.getItem(PREFS) ?? 'null') as Partial<Prefs> | null;
    if (!raw || typeof raw !== 'object') return defaults;
    return {
      language: raw.language === 'fi' || raw.language === 'en' ? raw.language : defaults.language,
      maxQubits: Number.isInteger(raw.maxQubits) && raw.maxQubits! >= 1 && raw.maxQubits! <= HARD_MAX_QUBITS ? raw.maxQubits! : defaults.maxQubits,
    };
  } catch {
    return defaults;
  }
}

export function savePrefs(prefs: Prefs) {
  try {
    storage()?.setItem(PREFS, JSON.stringify(prefs));
  } catch {
    // Storage may be full or disabled; the preferences then last for this visit only.
  }
}

export interface Draft {
  circuit: Circuit;
  /** Whether the draft differs from the copy in the library. */
  dirty: boolean;
}

export function loadDraft(): Draft | undefined {
  try {
    const raw = JSON.parse(storage()?.getItem(DRAFT) ?? 'null') as { circuit?: unknown; dirty?: unknown } | null;
    if (!raw) return undefined;
    const circuit = validateCircuit(raw.circuit, 0, { maxQubits: HARD_MAX_QUBITS }, []);
    return circuit ? { circuit, dirty: raw.dirty === true } : undefined;
  } catch {
    return undefined;
  }
}

export function saveDraft(draft: Draft) {
  try {
    storage()?.setItem(DRAFT, JSON.stringify(draft));
  } catch {
    // As above.
  }
}
