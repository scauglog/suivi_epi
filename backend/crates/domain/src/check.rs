use chrono::NaiveDate;

use crate::validation::{parse_iso_date, required_text};
use crate::ValidationError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CheckResult {
    Pass,
    Fail,
}

impl CheckResult {
    pub fn parse(value: &str) -> Result<Self, ValidationError> {
        match value {
            "pass" => Ok(Self::Pass),
            "fail" => Ok(Self::Fail),
            _ => Err(ValidationError::InvalidResult),
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Pass => "pass",
            Self::Fail => "fail",
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct EpiCheckDraft {
    pub date: String,
    pub inspector: String,
    pub result: String,
    pub notes: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EpiCheck {
    pub date: NaiveDate,
    pub inspector: String,
    pub result: CheckResult,
    pub notes: String,
}

impl EpiCheck {
    pub fn from_draft(draft: EpiCheckDraft) -> Result<Self, ValidationError> {
        let date = parse_iso_date(&draft.date)?;
        let inspector = required_text(&draft.inspector)?;
        let result = CheckResult::parse(&draft.result)?;
        Ok(Self {
            date,
            inspector,
            result,
            notes: draft.notes.trim().to_owned(),
        })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn draft(result: &str) -> EpiCheckDraft {
        EpiCheckDraft {
            date: "2025-06-15".into(),
            inspector: " Jean ".into(),
            result: result.into(),
            notes: " RAS ".into(),
        }
    }

    #[test]
    fn valid_check_is_trimmed() {
        let check = EpiCheck::from_draft(draft("pass")).unwrap();
        assert_eq!(check.inspector, "Jean");
        assert_eq!(check.notes, "RAS");
        assert_eq!(check.result, CheckResult::Pass);
    }

    #[test]
    fn fail_result_is_accepted() {
        let check = EpiCheck::from_draft(draft("fail")).unwrap();
        assert_eq!(check.result, CheckResult::Fail);
        assert_eq!(check.result.as_str(), "fail");
    }

    #[test]
    fn unknown_result_is_rejected() {
        assert_eq!(
            EpiCheck::from_draft(draft("ok")),
            Err(ValidationError::InvalidResult)
        );
    }

    #[test]
    fn blank_inspector_is_rejected() {
        let mut input = draft("pass");
        input.inspector = "  ".into();
        assert_eq!(
            EpiCheck::from_draft(input),
            Err(ValidationError::RequiredField)
        );
    }

    #[test]
    fn invalid_date_is_rejected() {
        let mut input = draft("pass");
        input.date = "".into();
        assert_eq!(
            EpiCheck::from_draft(input),
            Err(ValidationError::InvalidDate)
        );
    }
}
