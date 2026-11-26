/* Almacenamiento local: IndexedDB. Todo queda en el móvil; nada sale de él. */
'use strict';
const DB = (() => {
  const NAME = 'derecho-uned-2027', VER = 1;
  const STORES = ['packs', 'items', 'progress', 'logs', 'sims', 'settings', 'videos'];
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(NAME, VER);
      r.onupgradeneeded = () => {
        const d = r.result;
        if (!d.objectStoreNames.contains('packs')) d.createObjectStore('packs', { keyPath: 'asig' });
        if (!d.objectStoreNames.contains('items')) { const s = d.createObjectStore('items', { keyPath: 'id' }); s.createIndex('asig', 'asig'); }
        if (!d.objectStoreNames.contains('progress')) d.createObjectStore('progress', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('logs')) { const s = d.createObjectStore('logs', { keyPath: 'k', autoIncrement: true }); s.createIndex('day', 'day'); }
        if (!d.objectStoreNames.contains('sims')) d.createObjectStore('sims', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('settings')) d.createObjectStore('settings', { keyPath: 'k' });
        if (!d.objectStoreNames.contains('videos')) d.createObjectStore('videos', { keyPath: 'id' });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return open().then(d => new Promise((res, rej) => {
      const t = d.transaction(store, mode); const s = t.objectStore(store);
      let out; const r = fn(s);
      if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    }));
  }
  const get = (s, k) => tx(s, 'readonly', st => st.get(k));
  const put = (s, v) => tx(s, 'readwrite', st => st.put(v));
  const del = (s, k) => tx(s, 'readwrite', st => st.delete(k));
  const all = (s) => tx(s, 'readonly', st => st.getAll());
  const clear = (s) => tx(s, 'readwrite', st => st.clear());
  function putMany(s, arr) {
    return open().then(d => new Promise((res, rej) => {
      const t = d.transaction(s, 'readwrite'); const st = t.objectStore(s);
      arr.forEach(v => st.put(v)); t.oncomplete = () => res(); t.onerror = () => rej(t.error);
    }));
  }
  async function setting(k, def) { const r = await get('settings', k); return r ? r.v : def; }
  const setSetting = (k, v) => put('settings', { k, v });
  async function exportAll(includePacks) {
    const out = { formato: 'derecho-uned-copia', version: 1, fecha: new Date().toISOString() };
    for (const s of STORES) { if (s === 'packs' && !includePacks) continue; out[s] = await all(s); }
    return out;
  }
  async function importAll(data) {
    if (!data || data.formato !== 'derecho-uned-copia') throw new Error('El archivo no es una copia de esta aplicación.');
    for (const s of STORES) {
      if (!Array.isArray(data[s])) continue;
      await clear(s); await putMany(s, data[s]);
    }
  }
  return { open, get, put, del, all, clear, putMany, setting, setSetting, exportAll, importAll };
})();
