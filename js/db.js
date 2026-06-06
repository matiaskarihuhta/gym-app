/* Minimal promise-based IndexedDB wrapper for GymLog */
const DB = (() => {
  const NAME = 'gymapp';
  const VERSION = 1;
  let _db = null;

  function open() {
    if (_db) return Promise.resolve(_db);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(NAME, VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('bodyweight')) {
          db.createObjectStore('bodyweight', { keyPath: 'date' });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('sessions')) {
          const s = db.createObjectStore('sessions', { keyPath: 'id', autoIncrement: true });
          s.createIndex('byDate', 'date');
        }
      };
      req.onsuccess = () => { _db = req.result; resolve(_db); };
      req.onerror = () => reject(req.error);
    });
  }

  function tx(store, mode) {
    return open().then(db => db.transaction(store, mode).objectStore(store));
  }

  function reqProm(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  const STORES = ['bodyweight', 'settings', 'sessions'];

  return {
    open,
    STORES,
    get: (store, key) => tx(store, 'readonly').then(s => reqProm(s.get(key))),
    getAll: (store) => tx(store, 'readonly').then(s => reqProm(s.getAll())),
    put: (store, value) => tx(store, 'readwrite').then(s => reqProm(s.put(value))),
    del: (store, key) => tx(store, 'readwrite').then(s => reqProm(s.delete(key))),
    clear: (store) => tx(store, 'readwrite').then(s => reqProm(s.clear())),

    // Settings helpers (key/value style)
    getSetting: (key) => tx('settings', 'readonly')
      .then(s => reqProm(s.get(key)))
      .then(r => r ? r.value : null),
    setSetting: (key, value) => tx('settings', 'readwrite')
      .then(s => reqProm(s.put({ key, value }))),

    // Bulk replace used by Import
    replaceAll: async (data) => {
      const db = await open();
      return new Promise((resolve, reject) => {
        const t = db.transaction(STORES, 'readwrite');
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
        for (const store of STORES) {
          t.objectStore(store).clear();
          const rows = data[store] || [];
          for (const row of rows) t.objectStore(store).put(row);
        }
      });
    },

    dumpAll: async () => {
      const out = {};
      for (const store of STORES) out[store] = await tx(store, 'readonly').then(s => reqProm(s.getAll()));
      return out;
    },
  };
})();
