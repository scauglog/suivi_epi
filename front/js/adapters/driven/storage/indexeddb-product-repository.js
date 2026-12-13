/**
 * IndexedDB ProductRepository adapter.
 * DB: suivi-epi, store: products (keyPath id), versioned via onupgradeneeded.
 */
export function makeIndexedDbProductRepository() {
  const DB_NAME = 'suivi-epi';
  const STORE_NAME = 'products';
  const DB_VERSION = 1;

  /** @type {IDBDatabase | null} */
  let db = null;

  function open() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function () {
        const database = req.result;
        if (!database.objectStoreNames.contains(STORE_NAME)) {
          database.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = function () {
        db = req.result;
        resolve(db);
      };
      req.onerror = function () {
        const err = new Error('Impossible d\'ouvrir IndexedDB');
        err.name = 'StorageError';
        reject(err);
      };
    });
  }

  function ensureDb() {
    if (!db) return open();
    return Promise.resolve(db);
  }

  function tx(mode, fn) {
    return ensureDb().then(function (database) {
      return new Promise(function (resolve, reject) {
        const store = database.transaction([STORE_NAME], mode).objectStore(STORE_NAME);
        const result = fn(store);
        const done = result instanceof Promise ? result : Promise.resolve(result);
        done.then(resolve, reject);
        database.transaction.oncomplete = null; // avoid noise
        database.transaction.onerror = function () {
          reject(database.transaction.error);
        };
      });
    });
  }

  return {
    async list() {
      return tx('readonly', function (store) {
        return new Promise(function (resolve, reject) {
          const req = store.getAll();
          req.onsuccess = function () {
            resolve(req.result.map(function (p) { return structuredClone(p); }));
          };
          req.onerror = function () { reject(req.error); };
        });
      });
    },

    async get(id) {
      return tx('readonly', function (store) {
        return new Promise(function (resolve, reject) {
          const req = store.get(id);
          req.onsuccess = function () {
            resolve(req.result ? structuredClone(req.result) : undefined);
          };
          req.onerror = function () { reject(req.error); };
        });
      });
    },

    async add(product) {
      return tx('readwrite', function (store) {
        return new Promise(function (resolve, reject) {
          const req = store.get(product.id);
          req.onsuccess = function () {
            if (req.result !== undefined) {
              const err = new Error('Product already exists');
              err.name = 'Conflict';
              reject(err);
              return;
            }
            const addReq = store.add(structuredClone(product));
            addReq.onsuccess = function () {
              resolve(structuredClone(product));
            };
            addReq.onerror = function () { reject(addReq.error); };
          };
          req.onerror = function () { reject(req.error); };
        });
      });
    },

    async addCheck(id, check) {
      return tx('readwrite', function (store) {
        return new Promise(function (resolve, reject) {
          const req = store.get(id);
          req.onsuccess = function () {
            const product = req.result;
            if (!product) {
              const err = new Error('Product not found');
              err.name = 'NotFound';
              reject(err);
              return;
            }
            product.epiChecks = product.epiChecks || [];
            product.epiChecks.push(structuredClone(check));
            const putReq = store.put(structuredClone(product));
            putReq.onsuccess = function () {
              resolve(structuredClone(product));
            };
            putReq.onerror = function () { reject(putReq.error); };
          };
          req.onerror = function () { reject(req.error); };
        });
      });
    },

    async replaceAll(nextProducts) {
      return tx('readwrite', function (store) {
        return new Promise(function (resolve, reject) {
          const clearReq = store.clear();
          clearReq.onsuccess = function () {
            let pending = nextProducts.length;
            let errored = null;
            const results = [];
            if (pending === 0) {
              resolve([]);
              return;
            }
            for (const p of nextProducts) {
              const addReq = store.add(structuredClone(p));
              addReq.onsuccess = function () {
                results.push(structuredClone(p));
                pending -= 1;
                if (pending === 0 && !errored) resolve(results);
              };
              addReq.onerror = function () {
                if (!errored) errored = addReq.error;
                pending -= 1;
                if (pending === 0) reject(errored);
              };
            }
          };
          clearReq.onerror = function () { reject(clearReq.error); };
        });
      });
    },
  };
}
