mod config;

use std::sync::Arc;

use adapter_http::{router, AppState};
use adapter_memory::InMemoryProductRepository;
use adapter_postgres::{migrate, PostgresProductRepository};
use application::ProductRepository;
use axum::http::HeaderValue;
use config::{Config, Storage};
use sqlx::postgres::PgPoolOptions;
use tower_http::services::ServeDir;
use tracing_subscriber::EnvFilter;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info")),
        )
        .init();

    let config = Config::from_env()?;
    let allowed_origins = config
        .cors_allowed_origins
        .iter()
        .map(|origin| HeaderValue::from_str(origin))
        .collect::<Result<Vec<_>, _>>()?;

    let repo: Arc<dyn ProductRepository> = match config.storage {
        Storage::Memory => {
            tracing::info!("storage: in-memory");
            Arc::new(InMemoryProductRepository::new())
        }
        Storage::Postgres { database_url } => {
            let pool = PgPoolOptions::new()
                .max_connections(5)
                .connect(&database_url)
                .await?;
            migrate(&pool).await?;
            tracing::info!("storage: postgres (migrated)");
            Arc::new(PostgresProductRepository::new(pool))
        }
    };

    let mut app = router(AppState::new(repo), &allowed_origins);
    if let Some(dir) = &config.static_dir {
        tracing::info!(dir = %dir.display(), "serving static files");
        app = app.fallback_service(ServeDir::new(dir));
    }

    let listener = tokio::net::TcpListener::bind(&config.bind_addr).await?;
    tracing::info!(addr = %config.bind_addr, "server listening");
    axum::serve(listener, app)
        .with_graceful_shutdown(shutdown_signal())
        .await?;
    Ok(())
}

async fn shutdown_signal() {
    let _ = tokio::signal::ctrl_c().await;
    tracing::info!("shutdown signal received");
}
