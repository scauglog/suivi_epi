use async_trait::async_trait;
use domain::{EpiCheck, Product};
use thiserror::Error;
use uuid::Uuid;

#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum RepoError {
    #[error("product already exists")]
    Conflict,
    #[error("product not found")]
    NotFound,
    #[error("storage failure: {0}")]
    Storage(String),
}

#[async_trait]
pub trait ProductRepository: Send + Sync {
    async fn list(&self) -> Result<Vec<Product>, RepoError>;
    async fn get(&self, id: Uuid) -> Result<Option<Product>, RepoError>;
    async fn add(&self, product: Product) -> Result<Product, RepoError>;
    async fn add_check(&self, id: Uuid, check: EpiCheck) -> Result<Product, RepoError>;
    async fn replace_all(&self, products: Vec<Product>) -> Result<Vec<Product>, RepoError>;
}
