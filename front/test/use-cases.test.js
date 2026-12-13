import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeAddProduct } from '../js/application/use-cases/add-product.js';
import { makeAddEpiCheck } from '../js/application/use-cases/add-epi-check.js';
import { makeListProducts } from '../js/application/use-cases/list-products.js';
import { makeGetProduct } from '../js/application/use-cases/get-product.js';
import { makeInMemoryProductRepository } from '../js/adapters/driven/storage/in-memory-product-repository.js';

function fakeClock() {
  return { now: () => new Date('2025-06-15T00:00:00Z') };
}

function fakeIdGenerator() {
  let n = 0;
  return { newId: () => 'id-' + (++n) };
}

test('addProduct: creates and persists product', async () => {
  const repo = makeInMemoryProductRepository();
  const addProduct = makeAddProduct({ repo, clock: fakeClock(), idGenerator: fakeIdGenerator() });
  const result = await addProduct({
    productName: 'Gilet',
    manufacturer: 'Marx',
    productType: 'Vêtement',
    buyingDate: '2025-01-01',
    lifetimeYears: 5,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.product.id, 'id-1');
  assert.equal(result.product.lifetimeYears, 5);
  assert.equal(result.product.lifetimeDays, 1825);
  assert.equal(result.product.epiStatus, 'none');

  const all = await repo.list();
  assert.equal(all.length, 1);
  assert.equal(all[0].productName, 'Gilet');
});

test('addProduct: validation error is returned', async () => {
  const repo = makeInMemoryProductRepository();
  const addProduct = makeAddProduct({ repo, clock: fakeClock(), idGenerator: fakeIdGenerator() });
  const result = await addProduct({
    productName: '',
    manufacturer: 'Marx',
    productType: 'Vêtement',
    buyingDate: '2025-01-01',
    lifetimeYears: 5,
  });
  assert.equal(result.error, 'REQUIRED_FIELD');
  const all = await repo.list();
  assert.equal(all.length, 0);
});

test('listProducts: returns all products', async () => {
  const repo = makeInMemoryProductRepository();
  await repo.add({ id: 'a', productName: 'A', manufacturer: 'M', productType: 'T', buyingDate: '2025-01-01', lifetimeYears: 1, epiChecks: [] });
  await repo.add({ id: 'b', productName: 'B', manufacturer: 'M', productType: 'T', buyingDate: '2025-01-01', lifetimeYears: 2, epiChecks: [] });
  const listProducts = makeListProducts({ repo });
  const products = await listProducts();
  assert.equal(products.length, 2);
});

test('getProduct: returns product by id', async () => {
  const repo = makeInMemoryProductRepository();
  await repo.add({ id: 'a', productName: 'A', manufacturer: 'M', productType: 'T', buyingDate: '2025-01-01', lifetimeYears: 1, epiChecks: [] });
  const getProduct = makeGetProduct({ repo });
  const p = await getProduct('a');
  assert.equal(p.productName, 'A');
  const missing = await getProduct('nope');
  assert.equal(missing, undefined);
});

test('addEpiCheck: adds check to product', async () => {
  const repo = makeInMemoryProductRepository();
  await repo.add({ id: 'a', productName: 'A', manufacturer: 'M', productType: 'T', buyingDate: '2025-01-01', lifetimeYears: 1, epiChecks: [] });
  const addEpiCheck = makeAddEpiCheck({ repo, clock: fakeClock() });
  const result = await addEpiCheck('a', {
    date: '2025-06-15',
    inspector: 'Jean',
    result: 'pass',
    notes: '',
  });
  assert.equal(result.error, undefined);
  assert.equal(result.product.epiChecks.length, 1);
  assert.equal(result.product.epiStatus, 'done');
});

test('addEpiCheck: not found', async () => {
  const repo = makeInMemoryProductRepository();
  const addEpiCheck = makeAddEpiCheck({ repo, clock: fakeClock() });
  const result = await addEpiCheck('nope', {
    date: '2025-06-15',
    inspector: 'Jean',
    result: 'pass',
    notes: '',
  });
  assert.equal(result.error, 'NOT_FOUND');
});

test('addProduct: retries with a new id on Conflict', async () => {
  const repo = makeInMemoryProductRepository();
  await repo.add({ id: 'id-1', productName: 'Pris', manufacturer: 'M', productType: 'T', buyingDate: '2025-01-01', lifetimeYears: 1, epiChecks: [] });
  const addProduct = makeAddProduct({ repo, clock: fakeClock(), idGenerator: fakeIdGenerator() });
  const result = await addProduct({
    productName: 'Gilet',
    manufacturer: 'Marx',
    productType: 'Vêtement',
    buyingDate: '2025-01-01',
    lifetimeYears: 5,
  });
  assert.equal(result.error, undefined);
  assert.equal(result.product.id, 'id-2');
  assert.equal((await repo.list()).length, 2);
});
