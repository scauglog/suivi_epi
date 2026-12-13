use axum::body::Bytes;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::Json;
use serde::de::DeserializeOwned;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::dto::{EpiCheckBody, ProductBody, ProductResponse};
use crate::error::ApiError;
use crate::AppState;
use domain::ProductDraft;

fn parse_json<T: DeserializeOwned>(body: &[u8]) -> Result<T, ApiError> {
    serde_json::from_slice(body).map_err(|_| ApiError::invalid_json())
}

fn parse_id(raw: &str) -> Result<Uuid, ApiError> {
    Uuid::parse_str(raw).map_err(|_| ApiError::not_found())
}

pub async fn health() -> Json<Value> {
    Json(json!({ "status": "ok" }))
}

pub async fn list(State(state): State<AppState>) -> Result<Json<Vec<ProductResponse>>, ApiError> {
    let products = state.list_products.execute().await?;
    Ok(Json(
        products.into_iter().map(ProductResponse::from).collect(),
    ))
}

pub async fn get_one(
    State(state): State<AppState>,
    Path(id): Path<String>,
) -> Result<Json<ProductResponse>, ApiError> {
    let product = state.get_product.execute(parse_id(&id)?).await?;
    Ok(Json(product.into()))
}

pub async fn add(
    State(state): State<AppState>,
    body: Bytes,
) -> Result<(StatusCode, Json<ProductResponse>), ApiError> {
    let body: ProductBody = parse_json(&body)?;
    let product = state.add_product.execute(ProductDraft::from(body)).await?;
    Ok((StatusCode::CREATED, Json(product.into())))
}

pub async fn add_check(
    State(state): State<AppState>,
    Path(id): Path<String>,
    body: Bytes,
) -> Result<(StatusCode, Json<ProductResponse>), ApiError> {
    let id = parse_id(&id)?;
    let body: EpiCheckBody = parse_json(&body)?;
    let product = state.add_epi_check.execute(id, body.into()).await?;
    Ok((StatusCode::CREATED, Json(product.into())))
}

pub async fn import(
    State(state): State<AppState>,
    body: Bytes,
) -> Result<Json<Vec<ProductResponse>>, ApiError> {
    let body: Vec<ProductBody> = parse_json(&body)?;
    let drafts = body.into_iter().map(ProductDraft::from).collect();
    let products = state.import_products.execute(drafts).await?;
    Ok(Json(
        products.into_iter().map(ProductResponse::from).collect(),
    ))
}
