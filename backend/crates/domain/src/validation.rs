use chrono::NaiveDate;

use crate::ValidationError;

pub(crate) fn required_text(value: &str) -> Result<String, ValidationError> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        Err(ValidationError::RequiredField)
    } else {
        Ok(trimmed.to_owned())
    }
}

pub(crate) fn parse_iso_date(value: &str) -> Result<NaiveDate, ValidationError> {
    let bytes = value.as_bytes();
    if bytes.len() != 10 || bytes[4] != b'-' || bytes[7] != b'-' {
        return Err(ValidationError::InvalidDate);
    }
    NaiveDate::parse_from_str(value, "%Y-%m-%d").map_err(|_| ValidationError::InvalidDate)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn required_text_trims_and_rejects_blank() {
        assert_eq!(required_text("  Verso ").unwrap(), "Verso");
        assert_eq!(required_text("   "), Err(ValidationError::RequiredField));
    }

    #[test]
    fn parse_iso_date_accepts_calendar_dates_only() {
        assert_eq!(
            parse_iso_date("2025-06-15").unwrap(),
            NaiveDate::from_ymd_opt(2025, 6, 15).unwrap()
        );
        assert_eq!(
            parse_iso_date("2025-1-5"),
            Err(ValidationError::InvalidDate)
        );
        assert_eq!(
            parse_iso_date("2025-02-30"),
            Err(ValidationError::InvalidDate)
        );
        assert_eq!(
            parse_iso_date("15/06/2025"),
            Err(ValidationError::InvalidDate)
        );
        assert_eq!(parse_iso_date(""), Err(ValidationError::InvalidDate));
    }
}
