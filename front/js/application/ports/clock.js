/**
 * Driven port: application clock.
 * Domain code must not call Date.now() / new Date() directly;
 * it receives a Clock instance and calls clock.now().
 */

/** @typedef {Object} Clock
 * @property {function(): Date} now
 */
