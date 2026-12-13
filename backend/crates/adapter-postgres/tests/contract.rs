use adapter_postgres::{migrate, PostgresProductRepository};
use repository_contract as contract;
use sqlx::PgPool;

macro_rules! contract_tests {
    ($($name:ident),* $(,)?) => {
        $(
            #[sqlx::test]
            async fn $name(pool: PgPool) {
                contract::$name(&PostgresProductRepository::new(pool)).await;
            }
        )*
    };
}

contract_tests!(
    empty_repository_lists_nothing,
    add_then_get_round_trips_product,
    unlimited_lifetime_and_fail_check_round_trip,
    get_unknown_returns_none,
    add_duplicate_is_conflict_and_keeps_original,
    list_keeps_insertion_order,
    add_check_appends_in_order,
    add_check_unknown_product_is_not_found,
    replace_all_replaces_products_and_checks,
    replace_all_with_empty_list_clears_store,
    replace_all_with_duplicate_ids_is_conflict_and_keeps_data,
);

#[sqlx::test]
async fn migrations_are_idempotent(pool: PgPool) {
    migrate(&pool).await.unwrap();
    migrate(&pool).await.unwrap();
}

#[sqlx::test]
async fn deleting_products_cascades_to_checks(pool: PgPool) {
    let repo = PostgresProductRepository::new(pool.clone());
    contract::add_then_get_round_trips_product(&repo).await;
    sqlx::query("DELETE FROM products")
        .execute(&pool)
        .await
        .unwrap();
    let remaining: i64 = sqlx::query_scalar("SELECT count(*) FROM epi_checks")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(remaining, 0);
}
