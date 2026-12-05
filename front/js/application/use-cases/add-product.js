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
    const product = await repo.add(result.product);
    return { product };
  };
}
