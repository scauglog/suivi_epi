use adapter_memory::InMemoryProductRepository;
use repository_contract as contract;

macro_rules! contract_tests {
    ($($name:ident),* $(,)?) => {
        $(
            #[tokio::test]
            async fn $name() {
                contract::$name(&InMemoryProductRepository::new()).await;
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
