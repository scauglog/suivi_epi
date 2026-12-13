use domain::{CheckResult, EpiCheck, EpiCheckDraft, Product, ProductDraft};
use serde::{Deserialize, Serialize};

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductBody {
    id: Option<String>,
    product_name: Option<String>,
    manufacturer: Option<String>,
    product_type: Option<String>,
    description: Option<String>,
    buying_date: Option<String>,
    lifetime_years: Option<i64>,
    epi_checks: Option<Vec<EpiCheckBody>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EpiCheckBody {
    date: Option<String>,
    inspector: Option<String>,
    result: Option<String>,
    notes: Option<String>,
}

impl From<ProductBody> for ProductDraft {
    fn from(body: ProductBody) -> Self {
        Self {
            id: body.id.unwrap_or_default(),
            product_name: body.product_name.unwrap_or_default(),
            manufacturer: body.manufacturer.unwrap_or_default(),
            product_type: body.product_type.unwrap_or_default(),
            description: body.description.unwrap_or_default(),
            buying_date: body.buying_date.unwrap_or_default(),
            lifetime_years: body.lifetime_years,
            epi_checks: body
                .epi_checks
                .unwrap_or_default()
                .into_iter()
                .map(EpiCheckDraft::from)
                .collect(),
        }
    }
}

impl From<EpiCheckBody> for EpiCheckDraft {
    fn from(body: EpiCheckBody) -> Self {
        Self {
            date: body.date.unwrap_or_default(),
            inspector: body.inspector.unwrap_or_default(),
            result: body.result.unwrap_or_default(),
            notes: body.notes.unwrap_or_default(),
        }
    }
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProductResponse {
    id: String,
    product_name: String,
    manufacturer: String,
    product_type: String,
    description: String,
    buying_date: String,
    lifetime_years: u32,
    epi_checks: Vec<EpiCheckResponse>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EpiCheckResponse {
    date: String,
    inspector: String,
    result: &'static str,
    notes: String,
}

impl From<Product> for ProductResponse {
    fn from(product: Product) -> Self {
        Self {
            id: product.id.to_string(),
            product_name: product.product_name,
            manufacturer: product.manufacturer,
            product_type: product.product_type,
            description: product.description,
            buying_date: product.buying_date.to_string(),
            lifetime_years: product.lifetime.years(),
            epi_checks: product
                .epi_checks
                .into_iter()
                .map(EpiCheckResponse::from)
                .collect(),
        }
    }
}

impl From<EpiCheck> for EpiCheckResponse {
    fn from(check: EpiCheck) -> Self {
        Self {
            date: check.date.to_string(),
            inspector: check.inspector,
            result: match check.result {
                CheckResult::Pass => "pass",
                CheckResult::Fail => "fail",
            },
            notes: check.notes,
        }
    }
}
