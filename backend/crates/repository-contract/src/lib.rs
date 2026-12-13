use application::{ProductRepository, RepoError};
use domain::{EpiCheck, EpiCheckDraft, Product, ProductDraft};
use uuid::Uuid;

pub const ID_1: &str = "5f1c2b7e-8a4d-4c3e-9b1f-2d3e4f5a6b7c";
pub const ID_2: &str = "0c9d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f";
pub const ID_3: &str = "7e6d5c4b-3a29-4180-b7c6-d5e4f3a2b1c0";

fn uuid(id: &str) -> Uuid {
    Uuid::parse_str(id).expect("fixture uuid")
}

fn epi_check(date: &str, inspector: &str, result: &str, notes: &str) -> EpiCheck {
    EpiCheck::from_draft(EpiCheckDraft {
        date: date.into(),
        inspector: inspector.into(),
        result: result.into(),
        notes: notes.into(),
    })
    .expect("fixture check")
}

fn product(id: &str, name: &str, lifetime_years: i64, checks: Vec<EpiCheckDraft>) -> Product {
    Product::from_draft(ProductDraft {
        id: id.into(),
        product_name: name.into(),
        manufacturer: "Petzl".into(),
        product_type: "Descendeur".into(),
        description: "Léger".into(),
        buying_date: "2021-03-10".into(),
        lifetime_years: Some(lifetime_years),
        epi_checks: checks,
    })
    .expect("fixture product")
}

fn check_draft(date: &str, inspector: &str, result: &str, notes: &str) -> EpiCheckDraft {
    EpiCheckDraft {
        date: date.into(),
        inspector: inspector.into(),
        result: result.into(),
        notes: notes.into(),
    }
}

pub async fn empty_repository_lists_nothing(repo: &dyn ProductRepository) {
    assert!(repo.list().await.unwrap().is_empty());
}

pub async fn add_then_get_round_trips_product(repo: &dyn ProductRepository) {
    let expected = product(
        ID_1,
        "Verso",
        10,
        vec![check_draft("2022-04-15", "Alice", "pass", "RAS")],
    );
    let added = repo.add(expected.clone()).await.unwrap();
    assert_eq!(added, expected);
    assert_eq!(repo.get(uuid(ID_1)).await.unwrap(), Some(expected));
}

pub async fn unlimited_lifetime_and_fail_check_round_trip(repo: &dyn ProductRepository) {
    let expected = product(
        ID_1,
        "Casque",
        0,
        vec![check_draft("2023-05-02", "Bob", "fail", "Fissure")],
    );
    repo.add(expected.clone()).await.unwrap();
    let fetched = repo.get(uuid(ID_1)).await.unwrap().unwrap();
    assert!(fetched.lifetime.is_unlimited());
    assert_eq!(fetched.epi_checks[0].result.as_str(), "fail");
    assert_eq!(fetched, expected);
}

pub async fn get_unknown_returns_none(repo: &dyn ProductRepository) {
    assert_eq!(repo.get(uuid(ID_2)).await.unwrap(), None);
}

pub async fn add_duplicate_is_conflict_and_keeps_original(repo: &dyn ProductRepository) {
    let original = product(ID_1, "Verso", 10, vec![]);
    repo.add(original.clone()).await.unwrap();
    let err = repo
        .add(product(ID_1, "Autre", 5, vec![]))
        .await
        .unwrap_err();
    assert_eq!(err, RepoError::Conflict);
    assert_eq!(repo.get(uuid(ID_1)).await.unwrap(), Some(original));
}

pub async fn list_keeps_insertion_order(repo: &dyn ProductRepository) {
    repo.add(product(ID_2, "B", 10, vec![])).await.unwrap();
    repo.add(product(ID_1, "A", 10, vec![])).await.unwrap();
    repo.add(product(ID_3, "C", 10, vec![])).await.unwrap();
    let names: Vec<String> = repo
        .list()
        .await
        .unwrap()
        .into_iter()
        .map(|p| p.product_name)
        .collect();
    assert_eq!(names, vec!["B", "A", "C"]);
}

pub async fn add_check_appends_in_order(repo: &dyn ProductRepository) {
    repo.add(product(ID_1, "Verso", 10, vec![])).await.unwrap();
    let first = epi_check("2022-04-15", "Alice", "pass", "RAS");
    let second = epi_check("2023-05-02", "Bob", "fail", "Usure");
    repo.add_check(uuid(ID_1), first.clone()).await.unwrap();
    let updated = repo.add_check(uuid(ID_1), second.clone()).await.unwrap();
    assert_eq!(updated.epi_checks, vec![first, second]);
    let fetched = repo.get(uuid(ID_1)).await.unwrap().unwrap();
    assert_eq!(fetched.epi_checks, updated.epi_checks);
}

pub async fn add_check_unknown_product_is_not_found(repo: &dyn ProductRepository) {
    let err = repo
        .add_check(uuid(ID_2), epi_check("2023-05-02", "Bob", "pass", ""))
        .await
        .unwrap_err();
    assert_eq!(err, RepoError::NotFound);
}

pub async fn replace_all_replaces_products_and_checks(repo: &dyn ProductRepository) {
    repo.add(product(ID_1, "Ancien", 10, vec![])).await.unwrap();
    repo.add_check(uuid(ID_1), epi_check("2022-04-15", "Alice", "pass", ""))
        .await
        .unwrap();
    let replacement = vec![
        product(
            ID_2,
            "Nouveau",
            10,
            vec![check_draft("2024-01-01", "Eve", "pass", "")],
        ),
        product(ID_3, "Autre", 0, vec![]),
    ];
    let returned = repo.replace_all(replacement.clone()).await.unwrap();
    assert_eq!(returned, replacement);
    assert_eq!(repo.list().await.unwrap(), replacement);
    assert_eq!(repo.get(uuid(ID_1)).await.unwrap(), None);
}

pub async fn replace_all_with_empty_list_clears_store(repo: &dyn ProductRepository) {
    repo.add(product(ID_1, "Verso", 10, vec![])).await.unwrap();
    repo.replace_all(vec![]).await.unwrap();
    assert!(repo.list().await.unwrap().is_empty());
}

pub async fn replace_all_with_duplicate_ids_is_conflict_and_keeps_data(
    repo: &dyn ProductRepository,
) {
    let original = product(ID_1, "Verso", 10, vec![]);
    repo.add(original.clone()).await.unwrap();
    let err = repo
        .replace_all(vec![
            product(ID_2, "A", 10, vec![]),
            product(ID_2, "B", 10, vec![]),
        ])
        .await
        .unwrap_err();
    assert_eq!(err, RepoError::Conflict);
    assert_eq!(repo.list().await.unwrap(), vec![original]);
}
