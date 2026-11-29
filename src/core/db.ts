/** Tiny IndexedDB key–value wrapper with an in-memory fallback (private mode, old browsers, tests). */
const DB = 'mindforge', STORE = 'kv';
let dbp: Promise<IDBDatabase | null> | null = null;
const mem = new Map<string, unknown>();

function open(): Promise<IDBDatabase | null> {
  if (dbp) return dbp;
  dbp = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbp;
}
export async function get<T>(key: string): Promise<T | undefined> {
  const db = await open();
  if (!db) return mem.get(key) as T | undefined;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readonly'); const r = tx.objectStore(STORE).get(key);
      r.onsuccess = () => resolve(r.result as T); r.onerror = () => resolve(mem.get(key) as T);
    } catch { resolve(mem.get(key) as T); }
  });
}
export async function set(key: string, value: unknown): Promise<void> {
  mem.set(key, value);
  const db = await open();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(value, key);
      tx.oncomplete = () => resolve(); tx.onerror = () => resolve(); tx.onabort = () => resolve();
    } catch { resolve(); }
  });
}
export async function del(key: string): Promise<void> {
  mem.delete(key);
  const db = await open(); if (!db) return;
  return new Promise((resolve) => { try { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).delete(key); tx.oncomplete = () => resolve(); tx.onerror = () => resolve(); } catch { resolve(); } });
}
/** Ask the browser to keep our storage (helps prevent eviction on iOS/Safari). */
export async function requestPersistence() { try { if (navigator.storage?.persist) return await navigator.storage.persist(); } catch { /* ignore */ } return false; }
