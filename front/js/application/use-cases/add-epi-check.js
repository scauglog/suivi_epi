import { addCheck } from '../../domain/product.js';

/**
 * Factory: makeAddEpiCheck({ repo, clock })
 * Adds a check to an existing product identified by id.
 * @param {Object} deps
 * @param {ProductRepository} deps.repo
 * @param {Clock} deps.clock
 * @returns {function(string, EpiCheck): Promise<{product: Object} | {error: string}>}
 */
export function makeAddEpiCheck({ repo, clock }) {
  return async function addEpiCheck(productId, check) {
    const product = await repo.get(productId);
    if (!product) return { error: 'NOT_FOUND' };
    const result = addCheck(product, check, clock);
    if (result.error) return { error: result.error };
    await repo.addCheck(productId, check);
    return { product: result.product };
  };
}
