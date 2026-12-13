/**
 * HTTP (serveur Rust) ProductRepository implementation.
 *
 * Communication with the API v1 (JSON, camelCase, same shape as the export file).
 * Errors carry a `name` so the UI can map them:
 *   'NotFound'      -> 404
 *   'Conflict'      -> 409 (duplicate id)
 *   'Validation'    -> 400 (body carries the server's French message)
 *   'NetworkError'  -> serveur injoignable (message includes apiBaseUrl)
 *   'StorageError'  -> autre réponse inattendue (5xx ou JSON invalide)
 *
 * The server never stores derived fields (expiryDate, epiStatus, lifetimeDays);
 * it validates and stores the canonical fields only.
 *
 * @param {Object}   deps
 * @param {string}   deps.baseUrl    e.g. 'https://api.example.com' or '' for same-origin
 * @param {Function} [deps.fetchImpl] fetch implementation (defaults to globalThis.fetch)
 */
export function makeHttpProductRepository({ baseUrl, fetchImpl } = {}) {
  const base = baseUrl === undefined ? '' : String(baseUrl).replace(/\/+$/, '');
  const doFetch = fetchImpl || globalThis.fetch;
  if (typeof doFetch !== 'function') {
    throw new Error('Aucune implémentation de fetch disponible');
  }

  async function request(path, { method = 'GET', body } = {}) {
    const url = base + path;
    let response;
    try {
      response = await doFetch(url, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (cause) {
      const err = new Error(
        'Serveur injoignable (' + (base || 'même origine') + ') : ' + (cause && cause.message ? cause.message : cause)
      );
      err.name = 'NetworkError';
      err.cause = cause;
      throw err;
    }

    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (_) {
        data = null;
      }
    }

    if (response.ok) return data;

    const serverMessage = data && typeof data.message === 'string' ? data.message : null;
    let name = 'StorageError';
    if (response.status === 400) name = 'Validation';
    else if (response.status === 404) name = 'NotFound';
    else if (response.status === 409) name = 'Conflict';

    const err = new Error(serverMessage || ('Erreur HTTP ' + response.status + ' sur ' + url));
    err.name = name;
    err.status = response.status;
    err.code = data && data.error ? data.error : undefined;
    throw err;
  }

  return {
    list() {
      return request('/api/products');
    },

    async get(id) {
      try {
        return await request('/api/products/' + encodeURIComponent(id));
      } catch (err) {
        if (err.name === 'NotFound') return undefined;
        throw err;
      }
    },

    add(product) {
      return request('/api/products', { method: 'POST', body: toJsonProduct(product) });
    },

    async addCheck(id, check) {
      const updated = await request('/api/products/' + encodeURIComponent(id) + '/checks', {
        method: 'POST',
        body: {
          date: check.date,
          inspector: check.inspector,
          result: check.result,
          notes: check.notes || '',
        },
      });
      return updated;
    },

    replaceAll(products) {
      return request('/api/products', {
        method: 'PUT',
        body: products.map(toJsonProduct),
      });
    },
  };
}

function toJsonProduct(product) {
  return {
    id: product.id,
    productName: product.productName,
    manufacturer: product.manufacturer,
    productType: product.productType,
    description: product.description || '',
    buyingDate: product.buyingDate,
    lifetimeYears: product.lifetimeYears,
    epiChecks: (product.epiChecks || []).map(function (check) {
      return {
        date: check.date,
        inspector: check.inspector,
        result: check.result,
        notes: check.notes || '',
      };
    }),
  };
}
