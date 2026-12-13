/**
 * Driven port: persistent storage of products.
 *
 * Implementations:
 *   - adapters/driven/storage/in-memory-product-repository.js
 *   - adapters/driven/storage/json-file-product-repository.js (wraps json-file-storage)
 *   - adapters/driven/storage/indexeddb-product-repository.js
 *   - adapters/driven/storage/http-product-repository.js
 */

/** @typedef {Object} Product
 * @property {string} id
 * @property {string} productName
 * @property {string} manufacturer
 * @property {string} productType
 * @property {string} description
 * @property {string} buyingDate        # YYYY-MM-DD
 * @property {number} lifetimeYears     # integer years, 0 = unlimited
 * @property {Array<EpiCheck>} epiChecks
 */

/** @typedef {Object} EpiCheck
 * @property {string} date        # YYYY-MM-DD
 * @property {string} inspector
 * @property {'pass'|'fail'} result
 * @property {string} notes
 */

/**
 * @typedef {Object} ProductRepository
 * @property {function(): Promise<Product[]>} list               # all products
 * @property {function(string): Promise<Product | undefined>} get
 * @property {function(Product): Promise<Product>} add
 * @property {function(string, EpiCheck): Promise<Product>} addCheck
 * @property {function(Product[]): Promise<Product[]>} replaceAll # import / replace
 */

/**
 * Contract errors (thrown/rejected by implementations):
 *   { name: 'NotFound', message }
 *   { name: 'Conflict', message }       # duplicate id
 *   { name: 'Invalid', message }        # validation failure
 *   { name: 'StorageError', message }   # underlying I/O failure
 */
