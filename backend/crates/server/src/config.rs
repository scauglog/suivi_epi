use std::env;
use std::path::PathBuf;

const DEFAULT_BIND_ADDR: &str = "127.0.0.1:8080";

#[derive(Debug, PartialEq, Eq)]
pub enum Storage {
    Memory,
    Postgres { database_url: String },
}

#[derive(Debug, PartialEq, Eq)]
pub struct Config {
    pub bind_addr: String,
    pub storage: Storage,
    pub cors_allowed_origins: Vec<String>,
    pub static_dir: Option<PathBuf>,
}

fn non_empty(value: Option<String>) -> Option<String> {
    value.filter(|value| !value.trim().is_empty())
}

impl Config {
    pub fn from_lookup(lookup: impl Fn(&str) -> Option<String>) -> Result<Self, String> {
        let storage = match lookup("STORAGE").as_deref().unwrap_or("memory") {
            "memory" => Storage::Memory,
            "postgres" => Storage::Postgres {
                database_url: non_empty(lookup("DATABASE_URL"))
                    .ok_or("DATABASE_URL is required when STORAGE=postgres")?,
            },
            other => return Err(format!("STORAGE inconnu : {other}")),
        };

        let bind_addr = lookup("BIND_ADDR").unwrap_or_else(|| DEFAULT_BIND_ADDR.to_owned());
        let cors_allowed_origins = lookup("CORS_ALLOWED_ORIGINS")
            .unwrap_or_default()
            .split(',')
            .map(str::trim)
            .filter(|origin| !origin.is_empty())
            .map(str::to_owned)
            .collect();
        let static_dir = non_empty(lookup("STATIC_DIR")).map(PathBuf::from);

        Ok(Self {
            bind_addr,
            storage,
            cors_allowed_origins,
            static_dir,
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
        assert_eq!(config.storage, Storage::Memory);
        assert!(config.cors_allowed_origins.is_empty());
        assert!(config.static_dir.is_none());
    }

    #[test]
    fn parses_origin_list_and_static_dir() {
        let config = Config::from_lookup(lookup(&[
            ("BIND_ADDR", "0.0.0.0:9000"),
            (
                "CORS_ALLOWED_ORIGINS",
                "https://a.example, https://b.example ,",
            ),
            ("STATIC_DIR", "../front"),
        ]))
        .unwrap();
        assert_eq!(config.bind_addr, "0.0.0.0:9000");
        assert_eq!(
            config.cors_allowed_origins,
            ["https://a.example", "https://b.example"]
        );
        assert_eq!(config.static_dir, Some(PathBuf::from("../front")));
    }

    #[test]
    fn postgres_storage_requires_database_url() {
        assert!(Config::from_lookup(lookup(&[("STORAGE", "postgres")])).is_err());
        assert!(
            Config::from_lookup(lookup(&[("STORAGE", "postgres"), ("DATABASE_URL", "  "),]))
                .is_err()
        );
    }

    #[test]
    fn postgres_storage_with_database_url() {
        let config = Config::from_lookup(lookup(&[
            ("STORAGE", "postgres"),
            ("DATABASE_URL", "postgres://suivi:suivi@localhost/suivi_epi"),
        ]))
        .unwrap();
        assert_eq!(
            config.storage,
            Storage::Postgres {
                database_url: "postgres://suivi:suivi@localhost/suivi_epi".into()
            }
        );
    }

    #[test]
    fn unknown_storage_is_rejected() {
        assert!(Config::from_lookup(lookup(&[("STORAGE", "redis")])).is_err());
    }
}
