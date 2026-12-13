import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLifetimeToDays, formatLifetime } from '../js/domain/lifetime.js';
import { computeExpiry, expiryStatus } from '../js/domain/expiry.js';
import { computeEpiStatus } from '../js/domain/epi-status.js';
import { formatDate, yearOf, thisYear } from '../js/domain/dates.js';

test('parseLifetimeToDays: integer 0 -> null', () => {
  assert.equal(parseLifetimeToDays(0), null);
});

test('parseLifetimeToDays: integer N -> N*365', () => {
  assert.equal(parseLifetimeToDays(1), 365);
  assert.equal(parseLifetimeToDays(5), 1825);
});

test('parseLifetimeToDays: legacy string year', () => {
  assert.equal(parseLifetimeToDays('2 years'), 730);
});

test('formatLifetime: 0 -> illimité', () => {
  assert.equal(formatLifetime(0), 'illimité');
});

test('formatLifetime: 1 -> 1 année', () => {
  assert.equal(formatLifetime(1), '1 année');
});

test('formatLifetime: N -> N années', () => {
  assert.equal(formatLifetime(5), '5 années');
});

test('computeExpiry: null lifetime -> null', () => {
  assert.equal(computeExpiry('2025-01-01', null), null);
});

test('computeExpiry: returns date', () => {
  const d = computeExpiry('2025-01-01', 365);
  assert.ok(d instanceof Date);
});

test('expiryStatus: expired', () => {
  const past = new Date(Date.now() - 86400000);
  assert.equal(expiryStatus(past), 'expired');
});

test('expiryStatus: soon', () => {
  const soon = new Date(Date.now() + 10 * 86400000);
  assert.equal(expiryStatus(soon), 'soon');
});

test('expiryStatus: ok', () => {
  const far = new Date(Date.now() + 60 * 86400000);
  assert.equal(expiryStatus(far), 'ok');
});

test('computeEpiStatus: none', () => {
  assert.equal(computeEpiStatus([]), 'none');
  assert.equal(computeEpiStatus(null), 'none');
});

test('yearOf: extracts year', () => {
  assert.equal(yearOf('2025-06-15'), '2025');
  assert.equal(yearOf(null), null);
});

test('formatDate: formats UTC date', () => {
  const d = new Date('2025-03-15T00:00:00Z');
  assert.equal(formatDate(d), '2025-03-15');
});