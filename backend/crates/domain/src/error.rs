use thiserror::Error;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum ValidationError {
    #[error("required field missing")]
    RequiredField,
    #[error("invalid product id")]
    InvalidId,
    #[error("invalid date")]
    InvalidDate,
    #[error("invalid lifetime")]
    InvalidLifetime,
    #[error("invalid check result")]
    InvalidResult,
    #[error("duplicate product id")]
    DuplicateId,
}

impl ValidationError {
    pub fn code(self) -> &'static str {
        match self {
            Self::RequiredField => "REQUIRED_FIELD",
            Self::InvalidId => "INVALID_ID",
            Self::InvalidDate => "INVALID_DATE",
            Self::InvalidLifetime => "INVALID_LIFETIME",
            Self::InvalidResult => "INVALID_RESULT",
            Self::DuplicateId => "DUPLICATE_ID",
        }
    }
}
