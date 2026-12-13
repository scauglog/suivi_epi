/**
 * Factory: makeExportProducts({ repo })
 * Returns all products for export. The UI triggers the download.
 * @param {Object} deps
 * @param {ProductRepository} deps.repo
 * @returns {function(): Promise<Product[]>}
 */
export function makeExportProducts({ repo }) {
  return async function exportProducts() {
    return repo.list();
  };
}

/**
 * Build a date-stamped export filename: suivi-epi-YYYY-MM-DD.json
 * @returns {string}
 */
export function exportFilename() {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  return 'suivi-epi-' + y + '-' + m + '-' + d + '.json';
}
