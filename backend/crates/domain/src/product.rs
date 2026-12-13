use chrono::NaiveDate;
use uuid::Uuid;

use crate::check::{EpiCheck, EpiCheckDraft};
use crate::lifetime::Lifetime;
use crate::validation::{parse_iso_date, required_text};
use crate::ValidationError;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Product {
    pub id: Uuid,
    pub product_name: String,
    pub manufacturer: String,
    pub product_type: String,
    pub description: String,
    pub buying_date: NaiveDate,
    pub lifetime: Lifetime,
    pub epi_checks: Vec<EpiCheck>,
}

#[derive(Debug, Clone, Default)]
pub struct ProductDraft {
    pub id: String,
    pub product_name: String,
    pub manufacturer: String,
    pub product_type: String,
    pub description: String,
    pub buying_date: String,
    pub lifetime_years: Option<i64>,
    pub epi_checks: Vec<EpiCheckDraft>,
}

impl Product {
    pub fn from_draft(draft: ProductDraft) -> Result<Self, ValidationError> {
        let id = Uuid::parse_str(draft.id.trim()).map_err(|_| ValidationError::InvalidId)?;
        let product_name = required_text(&draft.product_name)?;
        let manufacturer = required_text(&draft.manufacturer)?;
        let product_type = required_text(&draft.product_type)?;
        if draft.buying_date.trim().is_empty() {
            return Err(ValidationError::RequiredField);
        }
        let buying_date = parse_iso_date(&draft.buying_date)?;
        let lifetime =
            Lifetime::from_years(draft.lifetime_years.ok_or(ValidationError::RequiredField)?)?;
        let epi_checks = draft
            .epi_checks
            .into_iter()
            .map(EpiCheck::from_draft)
            .collect::<Result<Vec<_>, _>>()?;

        Ok(Self {
            id,
            product_name,
            manufacturer,
            product_type,
            description: draft.description.trim().to_owned(),
            buying_date,
            lifetime,
            epi_checks,
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ID: &str = "5f1c2b7e-8a4d-4c3e-9b1f-2d3e4f5a6b7c";

    fn valid_draft() -> ProductDraft {
        ProductDraft {
            id: ID.into(),
            product_name: " Verso ".into(),
            manufacturer: "Petzl".into(),
            product_type: "Descendeur".into(),
            description: " léger ".into(),
            buying_date: "2021-03-10".into(),
            lifetime_years: Some(10),
            epi_checks: vec![],
        }
    }

    #[test]
    fn valid_draft_becomes_product() {
        let product = Product::from_draft(valid_draft()).unwrap();
        assert_eq!(product.id.to_string(), ID);
        assert_eq!(product.product_name, "Verso");
        assert_eq!(product.description, "léger");
        assert_eq!(
            product.buying_date,
            NaiveDate::from_ymd_opt(2021, 3, 10).unwrap()
        );
        assert_eq!(product.lifetime.years(), 10);
        assert!(product.epi_checks.is_empty());
    }

    #[test]
    fn missing_id_is_rejected() {
        let mut draft = valid_draft();
        draft.id = String::new();
        assert_eq!(Product::from_draft(draft), Err(ValidationError::InvalidId));
    }

    #[test]
    fn non_uuid_id_is_rejected() {
        let mut draft = valid_draft();
        draft.id = "prod-1".into();
        assert_eq!(Product::from_draft(draft), Err(ValidationError::InvalidId));
    }

    #[test]
    fn blank_required_fields_are_rejected() {
        let mut draft = valid_draft();
        draft.product_name = "   ".into();
        assert_eq!(
            Product::from_draft(draft),
            Err(ValidationError::RequiredField)
        );

        let mut draft = valid_draft();
        draft.manufacturer = String::new();
        assert_eq!(
            Product::from_draft(draft),
            Err(ValidationError::RequiredField)
        );

        let mut draft = valid_draft();
        draft.product_type = " ".into();
        assert_eq!(
            Product::from_draft(draft),
            Err(ValidationError::RequiredField)
        );
    }

    #[test]
    fn missing_buying_date_is_required_error() {
        let mut draft = valid_draft();
        draft.buying_date = String::new();
        assert_eq!(
            Product::from_draft(draft),
            Err(ValidationError::RequiredField)
        );
    }

    #[test]
    fn malformed_buying_date_is_invalid_date() {
        let mut draft = valid_draft();
        draft.buying_date = "10/03/2021".into();
        assert_eq!(
            Product::from_draft(draft),
            Err(ValidationError::InvalidDate)
        );
    }

    #[test]
    fn missing_lifetime_is_required_error() {
        let mut draft = valid_draft();
        draft.lifetime_years = None;
        assert_eq!(
            Product::from_draft(draft),
            Err(ValidationError::RequiredField)
        );
    }

    #[test]
    fn negative_lifetime_is_rejected() {
        let mut draft = valid_draft();
        draft.lifetime_years = Some(-2);
        assert_eq!(
            Product::from_draft(draft),
            Err(ValidationError::InvalidLifetime)
        );
    }

    #[test]
    fn zero_lifetime_is_unlimited() {
        let mut draft = valid_draft();
        draft.lifetime_years = Some(0);
        assert!(Product::from_draft(draft).unwrap().lifetime.is_unlimited());
    }

    #[test]
    fn invalid_check_rejects_whole_product() {
        let mut draft = valid_draft();
        draft.epi_checks = vec![EpiCheckDraft {
            date: "2022-04-15".into(),
            inspector: "Alice".into(),
            result: "maybe".into(),
            notes: String::new(),
        }];
        assert_eq!(
            Product::from_draft(draft),
            Err(ValidationError::InvalidResult)
        );
    }
}
