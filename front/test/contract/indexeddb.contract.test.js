import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeIndexedDB } from '../helpers/fake-indexeddb.js';
import { makeIndexedDbProductRepository } from '../../js/adapters/driven/storage/indexeddb-product-repository.js';
import { repositoryContractTests } from './product-repository.contract.js';

repositoryContractTests(() => {
  globalThis.indexedDB = createFakeIndexedDB();
  return makeIndexedDbProductRepository();
});

test('indexeddb adapter persists data across adapter instances (same DB)', async () => {
  globalThis.indexedDB = createFakeIndexedDB();
  const repo1 = makeIndexedDbProductRepository();
  await repo1.add({
    id: 'persist-1',
    productName: 'Descendeur',
    manufacturer: 'PETZL',
    productType: 'Descendeur',
    description: '',
    buyingDate: '2025-02-01',
    lifetimeYears: 10,
    epiChecks: [],
  });
  const repo2 = makeIndexedDbProductRepository();
  const got = await repo2.get('persist-1');
  assert.equal(got.productName, 'Descendeur');
});
