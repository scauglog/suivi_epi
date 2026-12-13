use std::sync::Arc;

use adapter_memory::InMemoryProductRepository;
use application::{
    AddEpiCheck, AddProduct, AppError, GetProduct, ImportProducts, ListProducts, ProductRepository,
};
use domain::{EpiCheckDraft, ProductDraft, ValidationError};
use uuid::Uuid;

const ID_1: &str = "5f1c2b7e-8a4d-4c3e-9b1f-2d3e4f5a6b7c";
const ID_2: &str = "0c9d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f";

struct Harness {
    list: ListProducts,
    get: GetProduct,
    add: AddProduct,
    add_check: AddEpiCheck,
    import: ImportProducts,
}

fn harness() -> Harness {
    let repo: Arc<dyn ProductRepository> = Arc::new(InMemoryProductRepository::new());
    Harness {
        list: ListProducts::new(repo.clone()),
        get: GetProduct::new(repo.clone()),
        add: AddProduct::new(repo.clone()),
        add_check: AddEpiCheck::new(repo.clone()),
        import: ImportProducts::new(repo),
    }
}

fn draft(id: &str, name: &str) -> ProductDraft {
    ProductDraft {
        id: id.into(),
        product_name: name.into(),
        manufacturer: "Petzl".into(),
        product_type: "Descendeur".into(),
        description: String::new(),
        buying_date: "2021-03-10".into(),
        lifetime_years: Some(10),
        epi_checks: vec![],
    }
}

fn check_draft(result: &str) -> EpiCheckDraft {
    EpiCheckDraft {
        date: "2025-06-15".into(),
        inspector: "Jean".into(),
        result: result.into(),
        notes: String::new(),
    }
}

#[tokio::test]
async fn add_then_get_and_list() {
    let h = harness();
    let added = h.add.execute(draft(ID_1, "Verso")).await.unwrap();
    let id = added.id;
    assert_eq!(h.get.execute(id).await.unwrap().product_name, "Verso");
    assert_eq!(h.list.execute().await.unwrap().len(), 1);
}

#[tokio::test]
async fn get_unknown_product_is_not_found() {
    let h = harness();
    let err = h
        .get
        .execute(Uuid::parse_str(ID_1).unwrap())
        .await
        .unwrap_err();
    assert_eq!(err, AppError::NotFound);
}

#[tokio::test]
async fn add_duplicate_id_is_conflict() {
    let h = harness();
    h.add.execute(draft(ID_1, "Verso")).await.unwrap();
    let err = h.add.execute(draft(ID_1, "Autre")).await.unwrap_err();
    assert_eq!(err, AppError::Conflict);
    assert_eq!(h.list.execute().await.unwrap().len(), 1);
}

#[tokio::test]
async fn add_invalid_product_stores_nothing() {
    let h = harness();
    let err = h.add.execute(draft(ID_1, "  ")).await.unwrap_err();
    assert_eq!(err, AppError::Validation(ValidationError::RequiredField));
    assert!(h.list.execute().await.unwrap().is_empty());
}

#[tokio::test]
async fn add_check_appends_to_product() {
    let h = harness();
    let id = h.add.execute(draft(ID_1, "Verso")).await.unwrap().id;
    let product = h.add_check.execute(id, check_draft("pass")).await.unwrap();
    assert_eq!(product.epi_checks.len(), 1);
    assert_eq!(product.epi_checks[0].inspector, "Jean");
}

#[tokio::test]
async fn add_check_to_unknown_product_is_not_found() {
    let h = harness();
    let err = h
        .add_check
        .execute(Uuid::parse_str(ID_2).unwrap(), check_draft("pass"))
        .await
        .unwrap_err();
    assert_eq!(err, AppError::NotFound);
}

#[tokio::test]
async fn add_invalid_check_is_validation_error_and_not_stored() {
    let h = harness();
    let id = h.add.execute(draft(ID_1, "Verso")).await.unwrap().id;
    let err = h
        .add_check
        .execute(id, check_draft("maybe"))
        .await
        .unwrap_err();
    assert_eq!(err, AppError::Validation(ValidationError::InvalidResult));
    assert!(h.get.execute(id).await.unwrap().epi_checks.is_empty());
}

#[tokio::test]
async fn import_replaces_all_products() {
    let h = harness();
    h.add.execute(draft(ID_2, "Ancien")).await.unwrap();
    let imported = h
        .import
        .execute(vec![draft(ID_1, "Verso"), draft(ID_2, "Nouveau")])
        .await
        .unwrap();
    assert_eq!(imported.len(), 2);
    let stored = h.list.execute().await.unwrap();
    assert_eq!(stored.len(), 2);
    assert!(stored.iter().all(|p| p.product_name != "Ancien"));
}

#[tokio::test]
async fn import_with_invalid_item_writes_nothing() {
    let h = harness();
    h.add.execute(draft(ID_2, "Existant")).await.unwrap();
    let err = h
        .import
        .execute(vec![draft(ID_1, "Verso"), draft(ID_2, "  ")])
        .await
        .unwrap_err();
    assert_eq!(
        err,
        AppError::Import {
            position: 2,
            source: ValidationError::RequiredField,
        }
    );
    let stored = h.list.execute().await.unwrap();
    assert_eq!(stored.len(), 1);
    assert_eq!(stored[0].product_name, "Existant");
}

#[tokio::test]
async fn import_with_duplicate_ids_is_rejected() {
    let h = harness();
    let err = h
        .import
        .execute(vec![draft(ID_1, "Verso"), draft(ID_1, "Doublon")])
        .await
        .unwrap_err();
    assert_eq!(
        err,
        AppError::Import {
            position: 2,
            source: ValidationError::DuplicateId,
        }
    );
    assert!(h.list.execute().await.unwrap().is_empty());
}
