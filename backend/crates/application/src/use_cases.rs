use std::collections::HashSet;
use std::sync::Arc;

use domain::{EpiCheck, EpiCheckDraft, Product, ProductDraft, ValidationError};
use uuid::Uuid;

use crate::error::AppError;
use crate::ports::ProductRepository;

#[derive(Clone)]
pub struct ListProducts {
    repo: Arc<dyn ProductRepository>,
}

impl ListProducts {
    pub fn new(repo: Arc<dyn ProductRepository>) -> Self {
        Self { repo }
    }

    pub async fn execute(&self) -> Result<Vec<Product>, AppError> {
        Ok(self.repo.list().await?)
    }
}

#[derive(Clone)]
pub struct GetProduct {
    repo: Arc<dyn ProductRepository>,
}

impl GetProduct {
    pub fn new(repo: Arc<dyn ProductRepository>) -> Self {
        Self { repo }
    }

    pub async fn execute(&self, id: Uuid) -> Result<Product, AppError> {
        self.repo.get(id).await?.ok_or(AppError::NotFound)
    }
}

#[derive(Clone)]
pub struct AddProduct {
    repo: Arc<dyn ProductRepository>,
}

impl AddProduct {
    pub fn new(repo: Arc<dyn ProductRepository>) -> Self {
        Self { repo }
    }

    pub async fn execute(&self, draft: ProductDraft) -> Result<Product, AppError> {
        let product = Product::from_draft(draft)?;
        Ok(self.repo.add(product).await?)
    }
}

#[derive(Clone)]
pub struct AddEpiCheck {
    repo: Arc<dyn ProductRepository>,
}

impl AddEpiCheck {
    pub fn new(repo: Arc<dyn ProductRepository>) -> Self {
        Self { repo }
    }

    pub async fn execute(&self, id: Uuid, draft: EpiCheckDraft) -> Result<Product, AppError> {
        let check = EpiCheck::from_draft(draft)?;
        Ok(self.repo.add_check(id, check).await?)
    }
}

#[derive(Clone)]
pub struct ImportProducts {
    repo: Arc<dyn ProductRepository>,
}

impl ImportProducts {
    pub fn new(repo: Arc<dyn ProductRepository>) -> Self {
        Self { repo }
    }

    pub async fn execute(&self, drafts: Vec<ProductDraft>) -> Result<Vec<Product>, AppError> {
        let mut seen = HashSet::with_capacity(drafts.len());
        let mut products = Vec::with_capacity(drafts.len());
        for (index, draft) in drafts.into_iter().enumerate() {
            let position = index + 1;
            let product = Product::from_draft(draft)
                .map_err(|source| AppError::Import { position, source })?;
            if !seen.insert(product.id) {
                return Err(AppError::Import {
                    position,
                    source: ValidationError::DuplicateId,
                });
            }
            products.push(product);
        }
        Ok(self.repo.replace_all(products).await?)
    }
}
