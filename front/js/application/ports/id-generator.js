/**
 * Driven port: stable id generation.
 * Products receive a client-generated UUID; the generator is injected
 * so tests can use a fake IdGenerator.
 */

/** @typedef {Object} IdGenerator
 * @property {function(): string} newId
 */
