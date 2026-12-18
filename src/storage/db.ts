// The circuit library: IndexedDB in this browser, on this device only. Nothing is sent anywhere.

import { newId } from '../circuit/model';
import type { Circuit } from '../circuit/types';

const DB_NAME = 'quantum-lab';
const DB_VERSION = 1;
const STORE = 'circuits';

let opening: Promise<IDBDatabase> | undefined;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      opening = undefined;
      reject(request.error ?? new Error('IndexedDB is not available'));
    };
  });
  return opening;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
  });
}

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('request failed'));
  });
}

/** Every saved circuit, the most recently changed first. */
export async function listCircuits(): Promise<Circuit[]> {
  const db = await open();
  const all = await result(db.transaction(STORE).objectStore(STORE).getAll() as IDBRequest<Circuit[]>);
  return all.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.name.localeCompare(b.name));
}

export async function getCircuit(id: string): Promise<Circuit | undefined> {
  const db = await open();
  return result(db.transaction(STORE).objectStore(STORE).get(id) as IDBRequest<Circuit | undefined>);
}

/** Saves a circuit. A circuit that is already in the library gets the next version. */
export async function saveCircuit(circuit: Circuit, now = new Date()): Promise<Circuit> {
  const db = await open();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const existing = await result(store.get(circuit.id) as IDBRequest<Circuit | undefined>);
  const saved: Circuit = { ...circuit, version: existing ? existing.version + 1 : circuit.version, updatedAt: now.toISOString() };
  store.put(saved);
  await done(tx);
  return saved;
}

export async function deleteCircuit(id: string): Promise<void> {
  const db = await open();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).delete(id);
  await done(tx);
}

export async function deleteAll(): Promise<void> {
  const db = await open();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).clear();
  await done(tx);
}

/**
 * Adds imported circuits in one transaction: all or nothing. Ids are kept; a circuit whose id is already in the
 * library is added as a new circuit with a new id, so nothing saved is overwritten. Returns how many got a new id.
 */
export async function importCircuits(circuits: readonly Circuit[]): Promise<{ added: Circuit[]; renamed: number }> {
  const db = await open();
  const tx = db.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const keys = new Set((await result(store.getAllKeys())).map(String));
  const added: Circuit[] = [];
  let renamed = 0;
  for (const c of circuits) {
    const taken = keys.has(c.id);
    const record = taken ? { ...c, id: newId(), version: 1 } : c;
    if (taken) renamed++;
    keys.add(record.id);
    store.put(record);
    added.push(record);
  }
  await done(tx);
  return { added, renamed };
}

/** For the tests: closes the connection so that the database can be deleted. */
export async function closeForTests(): Promise<void> {
  if (!opening) return;
  const db = await opening;
  db.close();
  opening = undefined;
}
