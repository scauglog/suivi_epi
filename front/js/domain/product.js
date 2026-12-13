import { parseLifetimeToDays } from '../domain/lifetime.js';
import { computeExpiry } from '../domain/expiry.js';
import { computeEpiStatus } from '../domain/epi-status.js';
import { formatDate } from '../domain/dates.js';

/** @typedef {Object} ProductInput
 * @property {string} productName
 * @property {string} manufacturer
 * @property {string} productType
 * @property {string} description
 * @property {string} buyingDate
 * @property {number} lifetimeYears
 * @property {Array<EpiCheck>} [epiChecks]
 */

/**
 * Validation error codes mapped to French UI messages by the call site.
 */
export const ValidationError = {
  REQUIRED_FIELD: 'REQUIRED_FIELD',
  NEGATIVE_LIFETIME: 'NEGATIVE_LIFETIME',
  INVALID_DATE: 'INVALID_DATE',
};

/**
 * Create a product domain object from raw input.
 * @param {ProductInput} input
 * @param {string} id
 * @param {Clock} clock
 * @returns {{ product: Object, error: null } | { product: null, error: string }}
 */
export function createProduct(input, id, clock) {
  if (!input.productName || !input.productName.trim()) {
    return { product: null, error: ValidationError.REQUIRED_FIELD };
  }
  if (!input.manufacturer || !input.manufacturer.trim()) {
    return { product: null, error: ValidationError.REQUIRED_FIELD };
  }
  if (!input.productType || !input.productType.trim()) {
    return { product: null, error: ValidationError.REQUIRED_FIELD };
  }
  if (!input.buyingDate) {
    return { product: null, error: ValidationError.REQUIRED_FIELD };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.buyingDate)) {
    return { product: null, error: ValidationError.INVALID_DATE };
  }
  if (typeof input.lifetimeYears !== 'number' || input.lifetimeYears < 0) {
    return { product: null, error: ValidationError.NEGATIVE_LIFETIME };
  }

  const lifetimeDays = parseLifetimeToDays(input.lifetimeYears);
  const expiryDate = computeExpiry(input.buyingDate, lifetimeDays);
  const now = clock.now();
  const expiryStr = formatDate(expiryDate);

  const product = {
    id,
    productName: input.productName.trim(),
    manufacturer: input.manufacturer.trim(),
    productType: input.productType.trim(),
    description: input.description ? input.description.trim() : '',
    buyingDate: input.buyingDate,
    lifetimeYears: input.lifetimeYears,
    lifetimeDays,
    expiryDate: expiryStr,
    epiChecks: input.epiChecks || [],
  };

  product.epiStatus = computeEpiStatus(product.epiChecks, now);
  return { product, error: null };
}

/**
 * Add a check to a product.
 * @param {Object} product
 * @param {EpiCheck} check
 * @param {Clock} clock
 * @returns {{ product: Object, error: null } | { product: null, error: string }}
 */
export function addCheck(product, check, clock) {
  if (!check.date || !/^\d{4}-\d{2}-\d{2}$/.test(check.date)) {
    return { product: null, error: ValidationError.INVALID_DATE };
  }
  if (!check.inspector || !check.inspector.trim()) {
    return { product: null, error: ValidationError.REQUIRED_FIELD };
  }
  if (check.result !== 'pass' && check.result !== 'fail') {
    return { product: null, error: ValidationError.REQUIRED_FIELD };
  }

  const next = {
    ...product,
    epiChecks: [...(product.epiChecks || []), {
      date: check.date,
      inspector: check.inspector.trim(),
      result: check.result,
      notes: check.notes ? check.notes.trim() : '',
    }],
  };
  const now = clock.now();
  next.epiStatus = computeEpiStatus(next.epiChecks, now);
  return { product: next, error: null };
}
