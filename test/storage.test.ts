import { afterEach, describe, expect, it } from 'vitest';
import { circuitFromExample } from '../src/circuit/examples';
import { HARD_MAX_QUBITS } from '../src/circuit/types';
import * as db from '../src/storage/db';
import { loadDraft, loadPrefs, saveDraft, savePrefs } from '../src/storage/prefs';

afterEach(async () => {
  await db.deleteAll();
});

describe('the library', () => {
  it('saves circuits and increases the version of a circuit saved again', async () => {
    const bell = circuitFromExample('bell', 'Bell state');
    const first = await db.saveCircuit(bell);
    expect(first.version).toBe(1);
    const second = await db.saveCircuit({ ...first, name: 'Renamed' });
    expect(second.version).toBe(2);
    expect(await db.getCircuit(bell.id)).toEqual(second);
    expect((await db.listCircuits()).map((c) => c.name)).toEqual(['Renamed']);
    await db.deleteCircuit(bell.id);
    expect(await db.listCircuits()).toEqual([]);
  });

  it('imports circuits with their ids, and gives a new id to one whose id is taken', async () => {
    const bell = await db.saveCircuit(circuitFromExample('bell', 'Bell state'));
    const ghz = circuitFromExample('ghz', 'GHZ state');
    const { added, renamed } = await db.importCircuits([ghz, { ...bell, name: 'Imported Bell', version: 5 }]);
    expect(renamed).toBe(1);
    expect(added[0]!.id).toBe(ghz.id);
    expect(added[1]!.id).not.toBe(bell.id);
    expect(added[1]).toMatchObject({ name: 'Imported Bell', version: 1 });
    const names = (await db.listCircuits()).map((c) => c.name).sort();
    expect(names).toEqual(['Bell state', 'GHZ state', 'Imported Bell']);
    // Nothing saved was overwritten.
    expect((await db.getCircuit(bell.id))!.name).toBe('Bell state');
  });
});

describe('preferences and the draft', () => {
  it('keep the language and the qubit limit, and refuse invalid values', () => {
    expect(loadPrefs('fi')).toEqual({ language: 'fi', maxQubits: 12 });
    savePrefs({ language: 'en', maxQubits: 16 });
    expect(loadPrefs('fi')).toEqual({ language: 'en', maxQubits: 16 });
    localStorage.setItem('quantum-lab:prefs', JSON.stringify({ language: 'sv', maxQubits: HARD_MAX_QUBITS + 1 }));
    expect(loadPrefs('en')).toEqual({ language: 'en', maxQubits: 12 });
    localStorage.setItem('quantum-lab:prefs', '{ broken');
    expect(loadPrefs('en')).toEqual({ language: 'en', maxQubits: 12 });
  });

  it('keep the circuit being edited, checked like an imported file', () => {
    const bell = circuitFromExample('bell', 'Bell state');
    saveDraft({ circuit: bell, dirty: true });
    expect(loadDraft()).toEqual({ circuit: bell, dirty: true });
    localStorage.setItem('quantum-lab:draft', JSON.stringify({ circuit: { ...bell, operations: [{ step: 0, gate: 'rx', target: 0 }] } }));
    expect(loadDraft()).toBeUndefined();
  });
});
