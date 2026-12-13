mod dto;
mod error;
mod handlers;

use std::sync::Arc;

use application::{
    AddEpiCheck, AddProduct, GetProduct, ImportProducts, ListProducts, ProductRepository,
};
use axum::http::{header, HeaderValue, Method};
use axum::routing::{get, post};
use axum::Router;
use tower_http::cors::{AllowOrigin, CorsLayer};
use tower_http::trace::TraceLayer;

#[derive(Clone)]
pub struct AppState {
    list_products: ListProducts,
    get_product: GetProduct,
    add_product: AddProduct,
    add_epi_check: AddEpiCheck,
    import_products: ImportProducts,
}

impl AppState {
    pub fn new(repo: Arc<dyn ProductRepository>) -> Self {
        Self {
            list_products: ListProducts::new(repo.clone()),
            get_product: GetProduct::new(repo.clone()),
            add_product: AddProduct::new(repo.clone()),
            add_epi_check: AddEpiCheck::new(repo.clone()),
            import_products: ImportProducts::new(repo),
        }
    }
}

pub fn router(state: AppState, allowed_origins: &[HeaderValue]) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(AllowOrigin::list(allowed_origins.iter().cloned()))
        .allow_methods([Method::GET, Method::POST, Method::PUT, Method::OPTIONS])
        .allow_headers([header::CONTENT_TYPE]);

    Router::new()
        .route("/api/health", get(handlers::health))
        .route(
            "/api/products",
            get(handlers::list)
                .post(handlers::add)
                .put(handlers::import),
        )
        .route("/api/products/{id}", get(handlers::get_one))
        .route("/api/products/{id}/checks", post(handlers::add_check))
        .with_state(state)
        .layer(cors)
        .layer(TraceLayer::new_for_http())
}
