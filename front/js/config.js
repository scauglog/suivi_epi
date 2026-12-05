/**
 * Static deploy configuration.
 * Chosen by the deployer. Unknown `storage` values show a blocking error in main.js.
 *
 * @typedef {Object} AppConfig
 * @property {'indexeddb' | 'http'} storage   # which driven adapter to use
 * @property {string} [apiBaseUrl]            # required when storage === 'http'
 */

/** @type {AppConfig} */
export const config = {
  storage: 'indexeddb',
  // apiBaseUrl: 'https://api.example.com',
};
