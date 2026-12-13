import { test } from 'node:test';
import { repositoryContractTests } from './product-repository.contract.js';
import { makeInMemoryProductRepository } from '../../js/adapters/driven/storage/in-memory-product-repository.js';

repositoryContractTests(makeInMemoryProductRepository);
