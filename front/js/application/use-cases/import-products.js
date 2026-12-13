/**
 * Factory: makeImportProducts({ repo })
 * Replaces all products with the given array.
 * @param {Object} deps
 * @param {ProductRepository} deps.repo
 * @returns {function(Product[]): Promise<Product[]>}
 */
export function makeImportProducts({ repo }) {
  return async function importProducts(products) {
    return repo.replaceAll(products);
  };
}
