/**
 * Factory: makeExportProducts({ repo })
 * Returns all products for export/download.
 * @param {Object} deps
 * @param {ProductRepository} deps.repo
 * @returns {function(): Promise<Product[]>}
 */
export function makeExportProducts({ repo }) {
  return async function exportProducts() {
    return repo.list();
  };
}
