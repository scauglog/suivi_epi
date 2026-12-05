/**
 * Factory: makeGetProduct({ repo })
 * Returns a single product by id, or undefined if not found.
 * @param {Object} deps
 * @param {ProductRepository} deps.repo
 * @returns {function(string): Promise<Product | undefined>}
 */
export function makeGetProduct({ repo }) {
  return async function getProduct(id) {
    return repo.get(id);
  };
}
