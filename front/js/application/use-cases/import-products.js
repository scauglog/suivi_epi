import { parseLifetimeToDays } from '../../domain/lifetime.js';
import { createProduct } from '../../domain/product.js';

/**
 * Factory: makeImportProducts({ repo, clock, idGenerator })
 * Validates all products, normalizes legacy lifetimes, generates missing ids.
 * Does NOT persist; returns { products, stats } for the UI to confirm before replaceAll.
 * @param {Object} deps
 * @param {ProductRepository} deps.repo
 * @param {Clock} deps.clock
 * @param {IdGenerator} deps.idGenerator
 * @returns {function(Product[]): Promise<{products: Product[], stats: {idsGenerated: number, lifetimesNormalized: number}}>}
 */
export function makeImportProducts({ repo, clock, idGenerator }) {
  return async function importProducts(rawProducts) {
    if (!Array.isArray(rawProducts)) {
      throw new Error('JSON root must be an array of product objects.');
    }

    const stats = { idsGenerated: 0, lifetimesNormalized: 0 };
    const products = [];

    for (let i = 0; i < rawProducts.length; i++) {
      const raw = rawProducts[i];
      if (!raw || typeof raw !== 'object') {
        throw new Error('Produit #' + (i + 1) + ' invalide : objet attendu.');
      }

      let id = raw.id;
      if (!id) {
        id = idGenerator.newId();
        stats.idsGenerated += 1;
      }

      let lifetimeYears = raw.lifetimeYears;
      if (lifetimeYears === undefined) lifetimeYears = raw.lifetime;
      if (typeof lifetimeYears === 'string') {
        const days = parseLifetimeToDays(lifetimeYears);
        lifetimeYears = days === null ? 0 : Math.round(days / 365);
        stats.lifetimesNormalized += 1;
      }
      if (typeof lifetimeYears !== 'number' || lifetimeYears < 0) {
        throw new Error('Produit #' + (i + 1) + ' (' + (raw.productName || 'sans nom') + ') : durée de vie invalide.');
      }

      const input = {
        productName: raw.productName || '',
        manufacturer: raw.manufacturer || '',
        productType: raw.productType || '',
        description: raw.description || '',
        buyingDate: raw.buyingDate || '',
        lifetimeYears: lifetimeYears,
        epiChecks: Array.isArray(raw.epiChecks) ? raw.epiChecks : [],
      };

      const result = createProduct(input, id, clock);
      if (result.error) {
        throw new Error('Produit #' + (i + 1) + ' (' + (raw.productName || 'sans nom') + ') : ' + result.error);
      }
      products.push(result.product);
    }

    return { products, stats };
  };
}
