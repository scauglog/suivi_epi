use std::collections::HashSet;
use std::sync::{Mutex, MutexGuard};

use application::{ProductRepository, RepoError};
use async_trait::async_trait;
use domain::{EpiCheck, Product};
use uuid::Uuid;

#[derive(Debug, Default)]
pub struct InMemoryProductRepository {
    products: Mutex<Vec<Product>>,
}

impl InMemoryProductRepository {
    pub fn new() -> Self {
        Self::default()
    }

    fn lock(&self) -> MutexGuard<'_, Vec<Product>> {
        self.products
            .lock()
            .expect("in-memory product store poisoned")
    }
}

#[async_trait]
impl ProductRepository for InMemoryProductRepository {
    async fn list(&self) -> Result<Vec<Product>, RepoError> {
        Ok(self.lock().clone())
    }

    async fn get(&self, id: Uuid) -> Result<Option<Product>, RepoError> {
        Ok(self.lock().iter().find(|product| product.id == id).cloned())
    }

    async fn add(&self, product: Product) -> Result<Product, RepoError> {
        let mut products = self.lock();
        if products.iter().any(|existing| existing.id == product.id) {
            return Err(RepoError::Conflict);
        }
        products.push(product.clone());
        Ok(product)
    }

    async fn add_check(&self, id: Uuid, check: EpiCheck) -> Result<Product, RepoError> {
        let mut products = self.lock();
        let product = products
            .iter_mut()
            .find(|product| product.id == id)
            .ok_or(RepoError::NotFound)?;
        product.epi_checks.push(check);
        Ok(product.clone())
    }

    async fn replace_all(&self, products: Vec<Product>) -> Result<Vec<Product>, RepoError> {
        let mut ids = HashSet::with_capacity(products.len());
        if !products.iter().all(|product| ids.insert(product.id)) {
            return Err(RepoError::Conflict);
        }
        *self.lock() = products.clone();
        Ok(products)
    }
}
