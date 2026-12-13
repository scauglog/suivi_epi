import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeHttpProductRepository } from '../js/adapters/driven/storage/http-product-repository.js';

const okJson = (status, body) => ({ ok: status < 300, status, text: async () => JSON.stringify(body) });
const fetchWith = (impl) => makeHttpProductRepository({ baseUrl: 'http://api.test/', fetchImpl: impl });

test('uses the base url and sends JSON headers', async () => {
  let seen;
  const repo = fetchWith(async (url, options) => {
    seen = { url, options };
    return okJson(200, []);
  });
  await repo.list();
  assert.equal(seen.url, 'http://api.test/api/products');
  assert.equal(seen.options.method, 'GET');
});

test('add() maps 400 to Validation with server message', async () => {
  const repo = fetchWith(async () => okJson(400, { error: 'REQUIRED_FIELD', message: 'Champ obligatoire manquant.' }));
  await assert.rejects(() => repo.add({ id: 'x' }), (err) => {
    assert.equal(err.name, 'Validation');
    assert.equal(err.message, 'Champ obligatoire manquant.');
    assert.equal(err.status, 400);
    return true;
  });
});

test('add() maps 409 to Conflict', async () => {
  const repo = fetchWith(async () => okJson(409, { error: 'CONFLICT', message: 'Un produit avec cet identifiant existe déjà.' }));
  await assert.rejects(() => repo.add({ id: 'x' }), (err) => err.name === 'Conflict' && err.status === 409);
});

test('get() returns undefined on 404', async () => {
  const repo = fetchWith(async () => okJson(404, { error: 'NOT_FOUND', message: 'Produit introuvable.' }));
  assert.equal(await repo.get('missing'), undefined);
});

test('addCheck() maps 404 to NotFound', async () => {
  const repo = fetchWith(async () => okJson(404, { error: 'NOT_FOUND', message: 'Produit introuvable.' }));
  await assert.rejects(() => repo.addCheck('missing', { date: '2025-06-15', inspector: 'Jean', result: 'pass', notes: '' }),
    (err) => err.name === 'NotFound');
});

test('network failure maps to NetworkError mentioning the server URL', async () => {
  const repo = fetchWith(async () => { throw new TypeError('fetch failed'); });
  await assert.rejects(() => repo.list(), (err) => {
    assert.equal(err.name, 'NetworkError');
    assert.match(err.message, /http:\/\/api\.test/);
    return true;
  });
});

test('invalid JSON response maps to StorageError', async () => {
  const repo = fetchWith(async () => ({ ok: false, status: 500, text: async () => '<html>oops</html>' }));
  await assert.rejects(() => repo.list(), (err) => err.name === 'StorageError' && err.status === 500);
});

test('addCheck() sends the check and returns the updated product', async () => {
  let seen;
  const updated = { id: 'a', epiChecks: [{ date: '2025-06-15', inspector: 'Jean', result: 'pass', notes: '' }] };
  const repo = fetchWith(async (url, options) => {
    seen = { url, options };
    return okJson(201, updated);
  });
  const result = await repo.addCheck('a b', { date: '2025-06-15', inspector: ' Jean ', result: 'pass', notes: '' });
  assert.equal(seen.url, 'http://api.test/api/products/a%20b/checks');
  assert.equal(seen.options.method, 'POST');
  assert.deepEqual(JSON.parse(seen.options.body), { date: '2025-06-15', inspector: ' Jean ', result: 'pass', notes: '' });
  assert.equal(result.epiChecks.length, 1);
});
