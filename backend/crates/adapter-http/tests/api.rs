use std::sync::Arc;

use adapter_http::{router, AppState};
use adapter_memory::InMemoryProductRepository;
use axum::body::Body;
use axum::http::{header, HeaderValue, Method, Request, StatusCode};
use axum::Router;
use http_body_util::BodyExt;
use serde_json::{json, Value};
use tower::ServiceExt;

const ID_1: &str = "5f1c2b7e-8a4d-4c3e-9b1f-2d3e4f5a6b7c";
const ID_2: &str = "0c9d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f";
const ALLOWED_ORIGIN: &str = "https://example.github.io";

fn app() -> Router {
    let state = AppState::new(Arc::new(InMemoryProductRepository::new()));
    router(state, &[HeaderValue::from_static(ALLOWED_ORIGIN)])
}

async fn send(app: &Router, method: Method, uri: &str, body: Option<Value>) -> (StatusCode, Value) {
    let request = match body {
        Some(value) => Request::builder()
            .method(method)
            .uri(uri)
            .header(header::CONTENT_TYPE, "application/json")
            .body(Body::from(value.to_string()))
            .unwrap(),
        None => Request::builder()
            .method(method)
            .uri(uri)
            .body(Body::empty())
            .unwrap(),
    };
    let response = app.clone().oneshot(request).await.unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let json = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap()
    };
    (status, json)
}

fn product_json(id: &str, name: &str) -> Value {
    json!({
        "id": id,
        "productName": name,
        "manufacturer": "Petzl",
        "productType": "Descendeur",
        "description": "Léger",
        "buyingDate": "2021-03-10",
        "lifetimeYears": 10,
        "epiChecks": []
    })
}

fn check_json(result: &str) -> Value {
    json!({
        "date": "2025-06-15",
        "inspector": "Jean",
        "result": result,
        "notes": ""
    })
}

#[tokio::test]
async fn health_is_ok() {
    let (status, body) = send(&app(), Method::GET, "/api/health", None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "status": "ok" }));
}

#[tokio::test]
async fn post_then_get_product() {
    let app = app();
    let (status, created) = send(
        &app,
        Method::POST,
        "/api/products",
        Some(product_json(ID_1, "Verso")),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(created["id"], ID_1);
    assert_eq!(created["buyingDate"], "2021-03-10");
    assert_eq!(created["lifetimeYears"], 10);

    let (status, fetched) = send(&app, Method::GET, &format!("/api/products/{ID_1}"), None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(fetched["productName"], "Verso");

    let (status, list) = send(&app, Method::GET, "/api/products", None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(list.as_array().unwrap().len(), 1);
}

#[tokio::test]
async fn post_ignores_derived_front_fields() {
    let mut body = product_json(ID_1, "Verso");
    body["lifetimeDays"] = json!(3650);
    body["expiryDate"] = json!("2031-03-10");
    body["epiStatus"] = json!("none");
    let (status, _) = send(&app(), Method::POST, "/api/products", Some(body)).await;
    assert_eq!(status, StatusCode::CREATED);
}

#[tokio::test]
async fn post_invalid_product_is_400_and_nothing_stored() {
    let app = app();
    let mut body = product_json(ID_1, "   ");
    body["productName"] = json!("   ");
    let (status, error) = send(&app, Method::POST, "/api/products", Some(body)).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error["error"], "REQUIRED_FIELD");
    assert!(error["message"].is_string());

    let (_, list) = send(&app, Method::GET, "/api/products", None).await;
    assert!(list.as_array().unwrap().is_empty());
}

#[tokio::test]
async fn post_missing_id_is_invalid_id() {
    let mut body = product_json(ID_1, "Verso");
    body.as_object_mut().unwrap().remove("id");
    let (status, error) = send(&app(), Method::POST, "/api/products", Some(body)).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error["error"], "INVALID_ID");
}

#[tokio::test]
async fn post_duplicate_id_is_409() {
    let app = app();
    send(
        &app,
        Method::POST,
        "/api/products",
        Some(product_json(ID_1, "Verso")),
    )
    .await;
    let (status, error) = send(
        &app,
        Method::POST,
        "/api/products",
        Some(product_json(ID_1, "Autre")),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(error["error"], "CONFLICT");
}

#[tokio::test]
async fn malformed_json_is_400() {
    let app = app();
    let request = Request::builder()
        .method(Method::POST)
        .uri("/api/products")
        .header(header::CONTENT_TYPE, "application/json")
        .body(Body::from("{not json"))
        .unwrap();
    let response = app.oneshot(request).await.unwrap();
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let error: Value = serde_json::from_slice(&bytes).unwrap();
    assert_eq!(error["error"], "INVALID_JSON");
}

#[tokio::test]
async fn unknown_product_is_404() {
    let app = app();
    let (status, error) = send(&app, Method::GET, &format!("/api/products/{ID_2}"), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(error["error"], "NOT_FOUND");

    let (status, _) = send(&app, Method::GET, "/api/products/not-a-uuid", None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn post_check_appends_and_returns_product() {
    let app = app();
    send(
        &app,
        Method::POST,
        "/api/products",
        Some(product_json(ID_1, "Verso")),
    )
    .await;
    let (status, product) = send(
        &app,
        Method::POST,
        &format!("/api/products/{ID_1}/checks"),
        Some(check_json("fail")),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED);
    assert_eq!(product["epiChecks"].as_array().unwrap().len(), 1);
    assert_eq!(product["epiChecks"][0]["result"], "fail");
    assert_eq!(product["epiChecks"][0]["date"], "2025-06-15");
}

#[tokio::test]
async fn post_check_errors() {
    let app = app();
    let (status, _) = send(
        &app,
        Method::POST,
        &format!("/api/products/{ID_2}/checks"),
        Some(check_json("pass")),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    send(
        &app,
        Method::POST,
        "/api/products",
        Some(product_json(ID_1, "Verso")),
    )
    .await;
    let (status, error) = send(
        &app,
        Method::POST,
        &format!("/api/products/{ID_1}/checks"),
        Some(check_json("ok")),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error["error"], "INVALID_RESULT");
}

#[tokio::test]
async fn import_replaces_collection() {
    let app = app();
    send(
        &app,
        Method::POST,
        "/api/products",
        Some(product_json(ID_2, "Ancien")),
    )
    .await;
    let (status, imported) = send(
        &app,
        Method::PUT,
        "/api/products",
        Some(json!([
            product_json(ID_1, "Verso"),
            product_json(ID_2, "Nouveau")
        ])),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(imported.as_array().unwrap().len(), 2);

    let (_, list) = send(&app, Method::GET, "/api/products", None).await;
    let names: Vec<&str> = list
        .as_array()
        .unwrap()
        .iter()
        .map(|p| p["productName"].as_str().unwrap())
        .collect();
    assert_eq!(names, ["Verso", "Nouveau"]);
}

#[tokio::test]
async fn import_with_invalid_item_reports_position_and_writes_nothing() {
    let app = app();
    send(
        &app,
        Method::POST,
        "/api/products",
        Some(product_json(ID_2, "Existant")),
    )
    .await;
    let mut bad = product_json(ID_2, "Bad");
    bad["buyingDate"] = json!("10/03/2021");
    let (status, error) = send(
        &app,
        Method::PUT,
        "/api/products",
        Some(json!([product_json(ID_1, "Verso"), bad])),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error["error"], "INVALID_DATE");
    assert!(error["message"].as_str().unwrap().starts_with("Produit #2"));

    let (_, list) = send(&app, Method::GET, "/api/products", None).await;
    assert_eq!(list.as_array().unwrap().len(), 1);
    assert_eq!(list[0]["productName"], "Existant");
}

#[tokio::test]
async fn import_with_duplicate_ids_is_400() {
    let (status, error) = send(
        &app(),
        Method::PUT,
        "/api/products",
        Some(json!([
            product_json(ID_1, "Verso"),
            product_json(ID_1, "Doublon")
        ])),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error["error"], "DUPLICATE_ID");
}

#[tokio::test]
async fn import_rejects_non_array_body() {
    let (status, error) = send(
        &app(),
        Method::PUT,
        "/api/products",
        Some(product_json(ID_1, "Verso")),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(error["error"], "INVALID_JSON");
}

#[tokio::test]
async fn cors_preflight_allows_configured_origin_only() {
    let app = app();
    let preflight = |origin: &'static str| {
        Request::builder()
            .method(Method::OPTIONS)
            .uri("/api/products")
            .header(header::ORIGIN, origin)
            .header(header::ACCESS_CONTROL_REQUEST_METHOD, "POST")
            .header(header::ACCESS_CONTROL_REQUEST_HEADERS, "content-type")
            .body(Body::empty())
            .unwrap()
    };

    let allowed = app
        .clone()
        .oneshot(preflight(ALLOWED_ORIGIN))
        .await
        .unwrap();
    assert_eq!(
        allowed
            .headers()
            .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
            .unwrap(),
        ALLOWED_ORIGIN
    );

    let denied = app
        .oneshot(preflight("https://evil.example"))
        .await
        .unwrap();
    assert!(denied
        .headers()
        .get(header::ACCESS_CONTROL_ALLOW_ORIGIN)
        .is_none());
}
