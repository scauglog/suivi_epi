use std::collections::HashMap;

use application::{ProductRepository, RepoError};
use async_trait::async_trait;
use chrono::NaiveDate;
use domain::{CheckResult, EpiCheck, Lifetime, Product};
use sqlx::migrate::{MigrateError, Migrator};
use sqlx::postgres::PgRow;
use sqlx::{PgConnection, PgPool, Row};
use uuid::Uuid;

static MIGRATOR: Migrator = sqlx::migrate!("./migrations");

pub async fn migrate(pool: &PgPool) -> Result<(), MigrateError> {
    MIGRATOR.run(pool).await
}

#[derive(Debug, Clone)]
pub struct PostgresProductRepository {
    pool: PgPool,
}

impl PostgresProductRepository {
    pub fn new(pool: PgPool) -> Self {
        Self { pool }
    }
}

const SELECT_ALL_PRODUCTS: &str = "SELECT id, product_name, manufacturer, product_type, description, buying_date, lifetime_years FROM products ORDER BY seq";
const SELECT_PRODUCT_BY_ID: &str = "SELECT id, product_name, manufacturer, product_type, description, buying_date, lifetime_years FROM products WHERE id = $1";
const SELECT_ALL_CHECKS: &str =
    "SELECT product_id, date, inspector, result, notes FROM epi_checks ORDER BY id";
const SELECT_CHECKS_FOR_PRODUCT: &str =
    "SELECT date, inspector, result, notes FROM epi_checks WHERE product_id = $1 ORDER BY id";
const LOCK_PRODUCT: &str = "SELECT id FROM products WHERE id = $1 FOR UPDATE";
const INSERT_PRODUCT: &str = "INSERT INTO products (id, product_name, manufacturer, product_type, description, buying_date, lifetime_years) VALUES ($1, $2, $3, $4, $5, $6, $7)";
const INSERT_CHECK: &str = "INSERT INTO epi_checks (product_id, date, inspector, result, notes) VALUES ($1, $2, $3, $4, $5)";
const DELETE_ALL_PRODUCTS: &str = "DELETE FROM products";

fn storage(err: sqlx::Error) -> RepoError {
    RepoError::Storage(err.to_string())
}

fn corrupt(detail: impl std::fmt::Display) -> RepoError {
    RepoError::Storage(format!("corrupt row: {detail}"))
}

fn is_unique_violation(err: &sqlx::Error) -> bool {
    err.as_database_error()
        .and_then(|db| db.code())
        .is_some_and(|code| code == "23505")
}

fn read_check(row: &PgRow) -> Result<EpiCheck, RepoError> {
    let result: String = row.try_get("result").map_err(storage)?;
    Ok(EpiCheck {
        date: row.try_get::<NaiveDate, _>("date").map_err(storage)?,
        inspector: row.try_get("inspector").map_err(storage)?,
        result: CheckResult::parse(&result).map_err(|_| corrupt(format!("result {result}")))?,
        notes: row.try_get("notes").map_err(storage)?,
    })
}

fn read_product(row: &PgRow, epi_checks: Vec<EpiCheck>) -> Result<Product, RepoError> {
    let lifetime_years: i64 = row.try_get("lifetime_years").map_err(storage)?;
    Ok(Product {
        id: row.try_get("id").map_err(storage)?,
        product_name: row.try_get("product_name").map_err(storage)?,
        manufacturer: row.try_get("manufacturer").map_err(storage)?,
        product_type: row.try_get("product_type").map_err(storage)?,
        description: row.try_get("description").map_err(storage)?,
        buying_date: row
            .try_get::<NaiveDate, _>("buying_date")
            .map_err(storage)?,
        lifetime: Lifetime::from_years(lifetime_years)
            .map_err(|_| corrupt(format!("lifetime {lifetime_years}")))?,
        epi_checks,
    })
}

async fn fetch_checks(
    conn: &mut PgConnection,
    product_id: Uuid,
) -> Result<Vec<EpiCheck>, RepoError> {
    let rows = sqlx::query(SELECT_CHECKS_FOR_PRODUCT)
        .bind(product_id)
        .fetch_all(&mut *conn)
        .await
        .map_err(storage)?;
    rows.iter().map(read_check).collect()
}

async fn fetch_product(conn: &mut PgConnection, id: Uuid) -> Result<Option<Product>, RepoError> {
    let Some(row) = sqlx::query(SELECT_PRODUCT_BY_ID)
        .bind(id)
        .fetch_optional(&mut *conn)
        .await
        .map_err(storage)?
    else {
        return Ok(None);
    };
    let checks = fetch_checks(conn, id).await?;
    read_product(&row, checks).map(Some)
}

async fn insert_check(
    conn: &mut PgConnection,
    product_id: Uuid,
    check: &EpiCheck,
) -> Result<(), RepoError> {
    sqlx::query(INSERT_CHECK)
        .bind(product_id)
        .bind(check.date)
        .bind(&check.inspector)
        .bind(check.result.as_str())
        .bind(&check.notes)
        .execute(&mut *conn)
        .await
        .map_err(storage)?;
    Ok(())
}

async fn insert_product(conn: &mut PgConnection, product: &Product) -> Result<(), RepoError> {
    sqlx::query(INSERT_PRODUCT)
        .bind(product.id)
        .bind(&product.product_name)
        .bind(&product.manufacturer)
        .bind(&product.product_type)
        .bind(&product.description)
        .bind(product.buying_date)
        .bind(i64::from(product.lifetime.years()))
        .execute(&mut *conn)
        .await
        .map_err(|err| {
            if is_unique_violation(&err) {
                RepoError::Conflict
            } else {
                storage(err)
            }
        })?;
    for check in &product.epi_checks {
        insert_check(conn, product.id, check).await?;
    }
    Ok(())
}

#[async_trait]
impl ProductRepository for PostgresProductRepository {
    async fn list(&self) -> Result<Vec<Product>, RepoError> {
        let mut conn = self.pool.acquire().await.map_err(storage)?;
        let product_rows = sqlx::query(SELECT_ALL_PRODUCTS)
            .fetch_all(&mut *conn)
            .await
            .map_err(storage)?;
        let check_rows = sqlx::query(SELECT_ALL_CHECKS)
            .fetch_all(&mut *conn)
            .await
            .map_err(storage)?;

        let mut checks: HashMap<Uuid, Vec<EpiCheck>> = HashMap::new();
        for row in &check_rows {
            let product_id: Uuid = row.try_get("product_id").map_err(storage)?;
            checks.entry(product_id).or_default().push(read_check(row)?);
        }

        product_rows
            .iter()
            .map(|row| -> Result<Product, RepoError> {
                let id: Uuid = row.try_get("id").map_err(storage)?;
                read_product(row, checks.remove(&id).unwrap_or_default())
            })
            .collect()
    }

    async fn get(&self, id: Uuid) -> Result<Option<Product>, RepoError> {
        let mut conn = self.pool.acquire().await.map_err(storage)?;
        fetch_product(&mut conn, id).await
    }

    async fn add(&self, product: Product) -> Result<Product, RepoError> {
        let mut tx = self.pool.begin().await.map_err(storage)?;
        insert_product(&mut tx, &product).await?;
        tx.commit().await.map_err(storage)?;
        Ok(product)
    }

    async fn add_check(&self, id: Uuid, check: EpiCheck) -> Result<Product, RepoError> {
        let mut tx = self.pool.begin().await.map_err(storage)?;
        let locked = sqlx::query(LOCK_PRODUCT)
            .bind(id)
            .fetch_optional(&mut *tx)
            .await
            .map_err(storage)?;
        if locked.is_none() {
            return Err(RepoError::NotFound);
        }
        insert_check(&mut tx, id, &check).await?;
        let product = fetch_product(&mut tx, id)
            .await?
            .ok_or(RepoError::NotFound)?;
        tx.commit().await.map_err(storage)?;
        Ok(product)
    }

    async fn replace_all(&self, products: Vec<Product>) -> Result<Vec<Product>, RepoError> {
        let mut tx = self.pool.begin().await.map_err(storage)?;
        sqlx::query(DELETE_ALL_PRODUCTS)
            .execute(&mut *tx)
            .await
            .map_err(storage)?;
        for product in &products {
            insert_product(&mut tx, product).await?;
        }
        tx.commit().await.map_err(storage)?;
        Ok(products)
    }
}
