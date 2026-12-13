use std::env;

const DEFAULT_BIND_ADDR: &str = "127.0.0.1:8080";

#[derive(Debug, PartialEq, Eq)]
pub struct Config {
    pub bind_addr: String,
    pub cors_allowed_origins: Vec<String>,
}

impl Config {
    pub fn from_lookup(lookup: impl Fn(&str) -> Option<String>) -> Result<Self, String> {
        match lookup("STORAGE").as_deref().unwrap_or("memory") {
            "memory" => {}
            "postgres" => return Err("STORAGE=postgres is not available yet".into()),
            other => return Err(format!("STORAGE inconnu : {other}")),
        }

        let bind_addr = lookup("BIND_ADDR").unwrap_or_else(|| DEFAULT_BIND_ADDR.to_owned());
        let cors_allowed_origins = lookup("CORS_ALLOWED_ORIGINS")
            .unwrap_or_default()
            .split(',')
            .map(str::trim)
            .filter(|origin| !origin.is_empty())
            .map(str::to_owned)
            .collect();

        Ok(Self {
            bind_addr,
            cors_allowed_origins,
        })
    }

    pub fn from_env() -> Result<Self, String> {
        Self::from_lookup(|key| env::var(key).ok())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::collections::HashMap;

    fn lookup(pairs: &[(&str, &str)]) -> impl Fn(&str) -> Option<String> {
        let map: HashMap<String, String> = pairs
            .iter()
            .map(|(k, v)| ((*k).to_owned(), (*v).to_owned()))
            .collect();
        move |key| map.get(key).cloned()
    }

    #[test]
    fn defaults_when_nothing_is_set() {
        let config = Config::from_lookup(lookup(&[])).unwrap();
        assert_eq!(config.bind_addr, DEFAULT_BIND_ADDR);
        assert!(config.cors_allowed_origins.is_empty());
    }

    #[test]
    fn parses_origin_list() {
        let config = Config::from_lookup(lookup(&[
            ("BIND_ADDR", "0.0.0.0:9000"),
            (
                "CORS_ALLOWED_ORIGINS",
                "https://a.example, https://b.example ,",
            ),
        ]))
        .unwrap();
        assert_eq!(config.bind_addr, "0.0.0.0:9000");
        assert_eq!(
            config.cors_allowed_origins,
            ["https://a.example", "https://b.example"]
        );
    }

    #[test]
    fn postgres_storage_is_not_available_yet() {
        assert!(Config::from_lookup(lookup(&[("STORAGE", "postgres")])).is_err());
    }

    #[test]
    fn unknown_storage_is_rejected() {
        assert!(Config::from_lookup(lookup(&[("STORAGE", "redis")])).is_err());
    }
}
