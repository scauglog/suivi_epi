/**
 * In-memory ProductRepository implementation.
 * Used for tests and as the default adapter before IndexedDB/HTTP exist.
 */
export function makeInMemoryProductRepository() {
  /** @type {Map<string, Object>} */
  const products = new Map();

  return {
    async list() {
      return Array.from(products.values()).map((p) => structuredClone(p));
    },

    async get(id) {
      const p = products.get(id);
      return p ? structuredClone(p) : undefined;
    },

    async add(product) {
      if (products.has(product.id)) {
        const err = new Error('Product already exists');
        err.name = 'Conflict';
        throw err;
      }
      products.set(product.id, structuredClone(product));
      return structuredClone(product);
    },

    async addCheck(id, check) {
      const product = products.get(id);
      if (!product) {
        const err = new Error('Product not found');
        err.name = 'NotFound';
        throw err;
      }
      const checks = product.epiChecks || [];
      checks.push(structuredClone(check));
      product.epiChecks = checks;
      products.set(id, structuredClone(product));
      return structuredClone(product);
    },

    async replaceAll(nextProducts) {
      products.clear();
      for (const p of nextProducts) {
        products.set(p.id, structuredClone(p));
      }
      return nextProducts.map((p) => structuredClone(p));
    },
  };
}
