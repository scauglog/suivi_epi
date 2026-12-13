import { makeHttpProductRepository } from '../../js/adapters/driven/storage/http-product-repository.js';
import { makeFakeApi } from '../helpers/fake-api.js';
import { repositoryContractTests } from './product-repository.contract.js';

repositoryContractTests(() =>
  makeHttpProductRepository({ baseUrl: 'http://test.local', fetchImpl: makeFakeApi().fetch })
);
