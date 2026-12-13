import { createProduct } from '../../domain/product.js';

/**
 * Factory: makeAddProduct({ repo, clock, idGenerator })
 * Validates input, creates a product domain object, and persists it.
 * @param {Object} deps
 * @param {ProductRepository} deps.repo
 * @param {Clock} deps.clock
 * @param {IdGenerator} deps.idGenerator
 * @returns {function(ProductInput): Promise<{product: Object} | {error: string}>}
 */
export function makeAddProduct({ repo, clock, idGenerator }) {
  return async function addProduct(input) {
    const id = idGenerator.newId();
    const result = createProduct(input, id, clock);
    if (result.error) return { error: result.error };
    try {
      const product = await repo.add(result.product);
      return { product };
    } catch (err) {
      // 409 : id généré en doublon — on retente une fois avec un nouvel id.
      if (!err || err.name !== 'Conflict') throw err;
      const retryId = idGenerator.newId();
      const product = await repo.add({ ...result.product, id: retryId });
      return { product };
    }
  };
}
