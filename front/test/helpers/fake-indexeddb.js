/**
 * Minimal in-memory fake of the IndexedDB API, sufficient for the
 * indexeddb-product-repository adapter contract tests.
 * Supports: open (with onupgradeneeded), objectStoreNames.contains,
 * createObjectStore, transaction/objectStore, get/getAll/add/put/clear.
 */
export function createFakeIndexedDB() {
  const databases = new Map();

  function makeRequest() {
    const req = {};
    req.onsuccess = null;
    req.onerror = null;
    req.onupgradeneeded = null;
    return req;
  }

  function succeed(req, result) {
    req.result = result;
    queueMicrotask(() => req.onsuccess && req.onsuccess({ target: req }));
  }

  function fail(req, error) {
    req.error = error;
    queueMicrotask(() => req.onerror && req.onerror({ target: req }));
  }

  function makeStore(dbState, name) {
    const data = dbState.stores.get(name);
    return {
      get(key) {
        const req = makeRequest();
        const value = data.get(key);
        succeed(req, value === undefined ? undefined : structuredClone(value));
        return req;
      },
      getAll() {
        const req = makeRequest();
        succeed(req, [...data.values()].map((v) => structuredClone(v)));
        return req;
      },
      add(value) {
        const req = makeRequest();
        const key = value[dbState.keyPaths.get(name)];
        if (data.has(key)) {
          const err = new Error('Key already exists');
          err.name = 'ConstraintError';
          fail(req, err);
          return req;
        }
        data.set(key, structuredClone(value));
        succeed(req, key);
        return req;
      },
      put(value) {
        const req = makeRequest();
        const key = value[dbState.keyPaths.get(name)];
        data.set(key, structuredClone(value));
        succeed(req, key);
        return req;
      },
      clear() {
        const req = makeRequest();
        data.clear();
        succeed(req, undefined);
        return req;
      },
    };
  }

  function makeDatabase(dbState) {
    return {
      objectStoreNames: {
        contains: (name) => dbState.stores.has(name),
      },
      createObjectStore(name, options) {
        dbState.stores.set(name, new Map());
        dbState.keyPaths.set(name, options && options.keyPath);
      },
      transaction() {
        return {
          objectStore(name) {
            return makeStore(dbState, name);
          },
        };
      },
    };
  }

  return {
    open(name, version) {
      const req = makeRequest();
      let dbState = databases.get(name);
      const needsUpgrade = !dbState || dbState.version < version;
      if (!dbState) {
        dbState = { version, stores: new Map(), keyPaths: new Map() };
        databases.set(name, dbState);
      }
      const db = makeDatabase(dbState);
      if (needsUpgrade) {
        dbState.version = version;
        queueMicrotask(() => {
          req.result = db;
          if (req.onupgradeneeded) req.onupgradeneeded({ target: req });
          succeed(req, db);
        });
      } else {
        succeed(req, db);
      }
      return req;
    },
  };
}
