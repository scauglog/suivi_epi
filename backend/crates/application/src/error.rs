use domain::ValidationError;
use thiserror::Error;

use crate::ports::RepoError;

#[derive(Debug, Clone, PartialEq, Eq, Error)]
pub enum AppError {
    #[error("validation failed: {0}")]
    Validation(#[from] ValidationError),
    #[error("import item #{position} invalid: {source}")]
    Import {
        position: usize,
        source: ValidationError,
    },
    #[error("product not found")]
    NotFound,
    #[error("product already exists")]
    Conflict,
    #[error("storage failure: {0}")]
    Storage(String),
}

impl From<RepoError> for AppError {
    fn from(error: RepoError) -> Self {
        match error {
            RepoError::Conflict => Self::Conflict,
            RepoError::NotFound => Self::NotFound,
            RepoError::Storage(detail) => Self::Storage(detail),
        }
    }
}
