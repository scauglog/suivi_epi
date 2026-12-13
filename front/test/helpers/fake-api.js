/**
 * In-memory implementation of the Rust backend's HTTP contract (API v1).
 * Used to run the ProductRepository contract tests against the HTTP adapter
 * with a stubbed fetch, without starting a real server.
 * Mirrors: camelCase JSON, derived fields ignored, French error messages.
 */
import { createProduct, addCheck } from '../../js/domain/product.js';

const fixedNow = () => new Date('2026-12-13T00:00:00Z');
const clock = { now: fixedNow };

function response(status, body) {
  const text = body === undefined ? '' : JSON.stringify(body);
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => text,
  };
}

function errorBody(code, message) {
  return { error: code, message };
}

export function makeFakeApi() {
  /** @type {Map<string, Object>} */
  const products = new Map();

  async function readJson(options) {
    if (!options.body) return null;
    try {
      return JSON.parse(options.body);
    } catch {
      return { badJson: true };
    }
  }

  function validateProductInput(raw) {
    if (!raw || typeof raw !== 'object') {
      return { error: errorBody('INVALID_JSON', "Corps de requête JSON invalide.") };
    }
    const result = createProduct(raw, raw.id, clock);
    if (result.error) {
      return { error: errorBody(result.error, 'Champ invalide (' + result.error + ').') };
    }
    return { product: result.product };
  }

  async function handler(url, options = {}) {
    const { pathname } = new URL(url);
    const method = options.method || 'GET';

    if (pathname === '/api/products' && method === 'GET') {
      return response(200, [...products.values()]);
    }

    if (pathname === '/api/products' && method === 'POST') {
      const raw = await readJson(options);
      const { product, error } = validateProductInput(raw);
      if (error) return response(400, error);
      if (products.has(product.id)) {
        return response(409, errorBody('CONFLICT', 'Un produit avec cet identifiant existe déjà.'));
      }
      products.set(product.id, product);
      return response(201, product);
    }

    if (pathname === '/api/products' && method === 'PUT') {
      const raw = await readJson(options);
      if (!Array.isArray(raw)) {
        return response(400, errorBody('INVALID_JSON', 'Un tableau de produits est attendu.'));
      }
      const validated = [];
      const seen = new Set();
      for (let i = 0; i < raw.length; i++) {
        const { product, error } = validateProductInput(raw[i]);
        if (error) {
          return response(400, { error: error.error, message: 'Produit #' + (i + 1) + ' : ' + error.message });
        }
        if (seen.has(product.id)) {
          return response(400, { error: 'DUPLICATE_ID', message: 'Produit #' + (i + 1) + ' : identifiant en double.' });
        }
        seen.add(product.id);
        validated.push(product);
      }
      products.clear();
      for (const product of validated) products.set(product.id, product);
      return response(200, validated);
    }

    const checkMatch = pathname.match(/^\/api\/products\/([^/]+)\/checks$/);
    if (checkMatch && method === 'POST') {
      const id = decodeURIComponent(checkMatch[1]);
      const stored = products.get(id);
      if (!stored) return response(404, errorBody('NOT_FOUND', 'Produit introuvable.'));
      const raw = await readJson(options);
      const result = addCheck(stored, raw || {}, clock);
      if (result.error) {
        return response(400, errorBody(result.error, 'Contrôle invalide (' + result.error + ').'));
      }
      products.set(id, result.product);
      return response(201, result.product);
    }

    const oneMatch = pathname.match(/^\/api\/products\/([^/]+)$/);
    if (oneMatch && method === 'GET') {
      const id = decodeURIComponent(oneMatch[1]);
      const product = products.get(id);
      if (!product) return response(404, errorBody('NOT_FOUND', 'Produit introuvable.'));
      return response(200, product);
    }

    return response(404, errorBody('NOT_FOUND', 'Route inconnue.'));
  }

  return { fetch: handler };
}
