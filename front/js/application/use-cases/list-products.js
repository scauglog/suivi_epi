/**
 * Factory: makeListProducts({ repo })
 * Returns all products from the repository.
 * @param {Object} deps
 * @param {ProductRepository} deps.repo
 * @returns {function(): Promise<Product[]>}
 */
export function makeListProducts({ repo }) {
  return async function listProducts() {
    return repo.list();
  };
}
