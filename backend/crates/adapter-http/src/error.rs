use application::AppError;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use domain::ValidationError;
use serde_json::json;

pub struct ApiError {
    status: StatusCode,
    code: &'static str,
    message: String,
}

impl ApiError {
    fn new(status: StatusCode, code: &'static str, message: &str) -> Self {
        Self {
            status,
            code,
            message: message.to_owned(),
        }
    }

    pub fn invalid_json() -> Self {
        Self::new(
            StatusCode::BAD_REQUEST,
            "INVALID_JSON",
            "Corps de requête JSON invalide.",
        )
    }

    pub fn not_found() -> Self {
        Self::new(StatusCode::NOT_FOUND, "NOT_FOUND", "Produit introuvable.")
    }

    fn validation(error: ValidationError, position: Option<usize>) -> Self {
        let message = validation_message(error);
        let message = match position {
            Some(position) => format!("Produit #{position} : {message}"),
            None => message.to_owned(),
        };
        Self {
            status: StatusCode::BAD_REQUEST,
            code: error.code(),
            message,
        }
    }
}

fn validation_message(error: ValidationError) -> &'static str {
    match error {
        ValidationError::RequiredField => "Champ obligatoire manquant.",
        ValidationError::InvalidId => "Identifiant de produit invalide (UUID attendu).",
        ValidationError::InvalidDate => "Date invalide (format AAAA-MM-JJ attendu).",
        ValidationError::InvalidLifetime => {
            "Durée de vie invalide (entier positif, 0 = illimitée)."
        }
        ValidationError::InvalidResult => "Résultat invalide (pass ou fail attendu).",
        ValidationError::DuplicateId => "Identifiant de produit en double.",
    }
}

impl From<AppError> for ApiError {
    fn from(error: AppError) -> Self {
        match error {
            AppError::Validation(error) => Self::validation(error, None),
            AppError::Import { position, source } => Self::validation(source, Some(position)),
            AppError::NotFound => Self::not_found(),
            AppError::Conflict => Self::new(
                StatusCode::CONFLICT,
                "CONFLICT",
                "Un produit avec cet identifiant existe déjà.",
            ),
            AppError::Storage(detail) => {
                tracing::error!(%detail, "storage failure");
                Self::new(
                    StatusCode::INTERNAL_SERVER_ERROR,
                    "STORAGE_ERROR",
                    "Erreur de stockage.",
                )
            }
        }
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        (
            self.status,
            Json(json!({ "error": self.code, "message": self.message })),
        )
            .into_response()
    }
}
