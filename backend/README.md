# Backend — Suivi EPI

API HTTP en Rust (workspace Cargo), architecture hexagonale.

## Crates

| Crate | Rôle |
|---|---|
| `domain` | Entités (`Product`, `EpiCheck`, `Lifetime`), validation, codes d'erreur |
| `application` | Port `ProductRepository`, erreurs applicatives, cas d'usage |
| `adapter-memory` | Implémentation en mémoire du port (dev / tests) |
| `adapter-http` | Routeur axum, DTO (camelCase), mapping erreur → statut HTTP, CORS |
| `server` | Binaire, configuration par variables d'environnement, composition |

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
| `STORAGE` | `memory` | Seul `memory` est disponible pour l'instant |
| `CORS_ALLOWED_ORIGINS` | (vide) | Liste séparée par des virgules, ex. `https://user.github.io` |
| `RUST_LOG` | `info` | Filtre de logs `tracing` |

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
cargo test --workspace
```
