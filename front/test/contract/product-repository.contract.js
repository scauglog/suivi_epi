import { test } from 'node:test';
import assert from 'node:assert/strict';

/**
 * Shared repository contract test suite.
 * Every ProductRepository adapter (memory, indexeddb, http, json-file) must pass these.
 *
 * @param {function(): Object} makeRepo  - factory that returns a fresh repository
 */
export function repositoryContractTests(makeRepo) {
  const baseProduct = {
    id: 'prod-1',
    productName: 'Gilet de sauvetage',
    manufacturer: 'Marin',
    productType: 'Vêtement',
    description: 'Gilet jaune',
    buyingDate: '2025-01-01',
    lifetimeYears: 5,
    epiChecks: [],
  };

  test('list() returns empty array on fresh repo', async () => {
    const repo = makeRepo();
    const products = await repo.list();
    assert.deepEqual(products, []);
  });

  test('add() then get() returns the product', async () => {
    const repo = makeRepo();
    await repo.add(baseProduct);
    const got = await repo.get(baseProduct.id);
    assert.equal(got.productName, baseProduct.productName);
  });

  test('get() returns undefined for missing id', async () => {
    const repo = makeRepo();
    const got = await repo.get('nope');
    assert.equal(got, undefined);
  });

  test('add() with duplicate id throws Conflict', async () => {
    const repo = makeRepo();
    await repo.add(baseProduct);
    let threw = false;
    try {
      await repo.add({ ...baseProduct, id: baseProduct.id });
    } catch (err) {
      threw = err.name === 'Conflict';
    }
    assert.equal(threw, true);
  });

  test('list() returns all added products', async () => {
    const repo = makeRepo();
    await repo.add(baseProduct);
    await repo.add({ ...baseProduct, id: 'prod-2', productName: 'Casque' });
    const products = await repo.list();
    assert.equal(products.length, 2);
  });

  test('addCheck appends a check to the product', async () => {
    const repo = makeRepo();
    await repo.add(baseProduct);
    const updated = await repo.addCheck('prod-1', {
      date: '2025-06-15',
      inspector: 'Jean',
      result: 'pass',
      notes: '',
    });
    assert.equal(updated.epiChecks.length, 1);
    assert.equal(updated.epiChecks[0].inspector, 'Jean');
  });

  test('addCheck on missing product throws NotFound', async () => {
    const repo = makeRepo();
    let threw = false;
    try {
      await repo.addCheck('missing', { date: '2025-06-15', inspector: 'J', result: 'pass', notes: '' });
    } catch (err) {
      threw = err.name === 'NotFound';
    }
    assert.equal(threw, true);
  });

  test('replaceAll replaces all products', async () => {
    const repo = makeRepo();
    await repo.add(baseProduct);
    const replaced = await repo.replaceAll([
      { ...baseProduct, id: 'prod-2', productName: 'Nouveau' },
    ]);
    assert.equal(replaced.length, 1);
    assert.equal(replaced[0].productName, 'Nouveau');
    const all = await repo.list();
    assert.equal(all.length, 1);
  });

  test('list() returns clones (mutations do not affect repo)', async () => {
    const repo = makeRepo();
    await repo.add(baseProduct);
    const got = await repo.get('prod-1');
    got.productName = 'mutated';
    const again = await repo.get('prod-1');
    assert.equal(again.productName, baseProduct.productName);
  });
}
