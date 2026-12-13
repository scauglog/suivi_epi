# Backend — Suivi EPI

API HTTP en Rust (workspace Cargo), architecture hexagonale.

## Crates

| Crate | Rôle |
|---|---|
| `domain` | Entités (`Product`, `EpiCheck`, `Lifetime`), validation, codes d'erreur |
| `application` | Port `ProductRepository`, erreurs applicatives, cas d'usage |
| `adapter-memory` | Implémentation en mémoire du port (dev / tests) |
| `adapter-postgres` | Implémentation PostgreSQL (sqlx) + migrations (`migrations/`) |
| `adapter-http` | Routeur axum, DTO (camelCase), mapping erreur → statut HTTP, CORS |
| `server` | Binaire, configuration par variables d'environnement, composition |
| `repository-contract` | Suite de tests partagée que chaque adaptateur de stockage doit passer (dev) |

Règle de dépendance : `domain` ← `application` ← `adapter-*` ← `server`.

## Lancer

```sh
cd backend
cargo run -p server
```

Variables d'environnement :

| Variable | Défaut | Description |
|---|---|---|
| `BIND_ADDR` | `127.0.0.1:8080` | Adresse d'écoute |
| `STORAGE` | `memory` | `memory` ou `postgres` |
| `DATABASE_URL` | (vide) | Requis si `STORAGE=postgres`, ex. `postgres://suivi:suivi@localhost:5432/suivi_epi` |
| `STATIC_DIR` | (vide) | Si défini, sert le front (`../front`) sur les routes non-API (hébergement mono-hôte) |
| `CORS_ALLOWED_ORIGINS` | (vide) | Liste séparée par des virgules, ex. `https://user.github.io` |
| `RUST_LOG` | `info` | Filtre de logs `tracing` |

## Base de données PostgreSQL

```sh
cd backend
docker compose up -d          # PostgreSQL 16 sur localhost:5432 (utilisateur/mot de passe : suivi/suivi)
STORAGE=postgres DATABASE_URL=postgres://suivi:suivi@localhost:5432/suivi_epi \
  STATIC_DIR=../front cargo run -p server
```

Les migrations sont appliquées au démarrage. Les données sont des tables `products` et `epi_checks` (suppression en cascade).

## API v1

| Méthode | Chemin | Succès | Erreurs |
|---|---|---|---|
| GET | `/api/health` | 200 | — |
| GET | `/api/products` | 200 | — |
| GET | `/api/products/{id}` | 200 | 404 |
| POST | `/api/products` | 201 | 400, 409 |
| POST | `/api/products/{id}/checks` | 201 | 400, 404 |
| PUT | `/api/products` | 200 (remplace tout) | 400 (rien n'est écrit) |

Erreur : `{ "error": "<CODE>", "message": "<texte français>" }`.

## Tests

```sh
cd backend
cargo fmt --all --check
cargo clippy --workspace --all-targets -- -D warnings
cargo test --workspace        # tests PostgreSQL : docker compose up -d + DATABASE_URL requis
```

Les tests `adapter-postgres` créent une base éphémère par test (`#[sqlx::test]`) : ils échouent sans PostgreSQL accessible.
