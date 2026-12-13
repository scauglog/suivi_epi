use crate::ValidationError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Lifetime(u32);

impl Lifetime {
    pub fn from_years(years: i64) -> Result<Self, ValidationError> {
        u32::try_from(years)
            .map(Self)
            .map_err(|_| ValidationError::InvalidLifetime)
    }

    pub fn years(self) -> u32 {
        self.0
    }

    pub fn is_unlimited(self) -> bool {
        self.0 == 0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zero_means_unlimited() {
        let lifetime = Lifetime::from_years(0).unwrap();
        assert!(lifetime.is_unlimited());
        assert_eq!(lifetime.years(), 0);
    }

    #[test]
    fn positive_years_are_kept() {
        let lifetime = Lifetime::from_years(10).unwrap();
        assert!(!lifetime.is_unlimited());
        assert_eq!(lifetime.years(), 10);
    }

    #[test]
    fn negative_years_are_rejected() {
        assert_eq!(
            Lifetime::from_years(-1),
            Err(ValidationError::InvalidLifetime)
        );
    }

    #[test]
    fn overflowing_years_are_rejected() {
        assert_eq!(
            Lifetime::from_years(i64::from(u32::MAX) + 1),
            Err(ValidationError::InvalidLifetime)
        );
    }
}
