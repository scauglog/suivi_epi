# Suivi EPI — Hexagonal architecture & pluggable storage (stacked PRs)

## Context

Today: 3 static files. `app.js` (805 lines, one IIFE) mixes domain rules (lifetime, expiry, EPI status), use cases (load, add product, add check), file persistence (File System Access API / download fallback) and DOM rendering. Products are identified by array index (`_idx`). No tests, no CI.

## Decisions (agreed)

| Topic | Decision |
|---|---|
| Front | Vanilla JS, **native ES modules**, no framework, no bundler, no npm runtime deps |
| Hosting | GitHub Pages (HTTPS → ES modules + IndexedDB + `crypto.randomUUID` OK). `file://` no longer supported; local dev = `python3 -m http.server -d front` |
| Storage adapters | **IndexedDB** (browser only, default) and **HTTP → Rust API → PostgreSQL** |
| JSON files | Become **import / export** (no more write-back on each edit, no FSAPI, no Brave banner) |
| Adapter selection | Static `front/js/config.js` chosen by the deployer: `{ storage: 'indexeddb' \| 'http', apiBaseUrl }` |
| Backend | Rust, Cargo workspace, hexagonal, axum + sqlx (Postgres) |
| Auth | **Out of scope** (trusted network / reverse proxy). CORS allow-list only |
| Layout | Monorepo `front/` + `backend/`; Pages deployed by GitHub Actions from `front/` |
| Identity | Products get a stable UUID `id` (generated client-side through an `IdGenerator` port; missing ids generated on import) |
| Lifetime | Canonical = integer years (`0` = unlimited). Legacy strings are normalized to integer years on import (round(days/365)), with a notice listing the count |
| Tests | Front: `node --test` (built-in, zero deps) for domain + application. Back: `cargo test`, Postgres integration tests in CI with a service container |

## Target architecture

### Front (`front/`)

```
front/
├── index.html
├── style.css
└── js/
    ├── main.js                     # composition root: reads config, builds adapters, injects into use cases & UI
    ├── config.js                   # static deploy config (from PR 4)
    ├── domain/                     # pure, no DOM, no I/O, `now` injected
    │   ├── lifetime.js             # parseLifetimeToDays, formatLifetime
    │   ├── expiry.js               # computeExpiry, expiryStatus
    │   ├── epi-status.js           # computeEpiStatus
    │   ├── dates.js                # formatDate, yearOf
    │   └── product.js              # createProduct, addCheck, validation (from PR 3)
    ├── application/
    │   ├── ports/                  # JSDoc contracts (driven ports)
    │   │   ├── product-repository.js   # list(), get(id), add(product), addCheck(id, check), replaceAll(products)
    │   │   ├── clock.js                # now(): Date
    │   │   └── id-generator.js         # newId(): string
    │   └── use-cases/              # driving ports: listProducts, getProduct, addProduct, addEpiCheck, importProducts, exportProducts
    └── adapters/
        ├── driving/ui/             # DOM: list-view, detail-view, new-product-modal, add-check-modal, save-status, file-io (pick/download), dom helpers, filter-sort
        └── driven/
            ├── storage/            # json-file (PR 1-3 only), in-memory, indexeddb, http
            ├── system-clock.js
            └── crypto-id-generator.js
```

Dependency rule: `domain` ← `application` ← `adapters`; only `main.js` imports concrete adapters. Enforced by review + a tiny `node --test` check that scans imports per folder (PR 2).

### Backend (`backend/`, Cargo workspace)

```
backend/
├── Cargo.toml                      # workspace
├── crates/
│   ├── domain/                     # Product, EpiCheck, CheckResult, Lifetime, validation errors. Deps: uuid, chrono, thiserror only
│   ├── application/                # ports (trait ProductRepository), use cases, AppError. Deps: domain, async-trait
│   ├── adapter-memory/             # in-memory ProductRepository (tests / dev)
│   ├── adapter-postgres/           # sqlx impl + migrations/
│   ├── adapter-http/               # axum router, DTOs (serde, camelCase), error→status mapping, CORS
│   └── server/                     # bin, composition root, env config
└── docker-compose.yml              # local Postgres
```

Server config (env): `BIND_ADDR`, `STORAGE=postgres|memory`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS` (comma list), optional `STATIC_DIR` (serve `front/`).

### HTTP API contract (v1, JSON camelCase, same shape as the export file + `id`)

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| GET | `/api/health` | — | 200 | — |
| GET | `/api/products` | — | 200 `Product[]` | — |
| GET | `/api/products/{id}` | — | 200 `Product` | 404 |
| POST | `/api/products` | `Product` (with client `id`, `epiChecks: []`) | 201 `Product` | 400 validation, 409 id exists |
| POST | `/api/products/{id}/checks` | `EpiCheck` | 201 `Product` | 400, 404 |
| PUT | `/api/products` | `Product[]` (import, replace all, one transaction) | 200 `Product[]` | 400 (nothing written) |

Error body: `{ "error": "<code>", "message": "<fr text>" }`. The server only validates and stores; derived fields (expiry, EPI status) stay computed in the front domain.

Postgres schema: `products(id uuid pk, product_name, manufacturer, product_type, description, buying_date date, lifetime_years int check >= 0, created_at)`, `epi_checks(id bigserial pk, product_id uuid fk on delete cascade, date date, inspector text, result text check in ('pass','fail'), notes text)`, index on `epi_checks(product_id)`.

## Stacked PRs

Each PR branches from the previous one. Every PR must leave the app working.

### PR 1 — Folder structure & moving functions (no behavior change)
- `git mv index.html style.css sample-products.json` → `front/`; create the folders above (`front/js/{domain,application/{ports,use-cases},adapters/{driving/ui,driven/storage}}`, `backend/` with a README placeholder only).
- Split `app.js` into ES modules by **moving functions verbatim** (only add `export`/`import`; module-level state moves to a small `adapters/driving/ui/state.js`):
  - domain: `parseLifetimeToDays`, `formatLifetime`, `computeExpiry`, `formatDate`, `yearOf`, `thisYear`, `computeEpiStatus`, the expiry-status part of `enrichProduct`.
  - application/use-cases: `enrichProduct`, the `loadJSON` parse/enrich logic, the add-product / add-check data mutations (moved as-is, same signatures).
  - driven/storage/json-file-storage.js: FSAPI detection, open picker, FileReader, `saveData`, `triggerDownload`.
  - driving/ui: rendering, modals, validation, sort/filter, `epiStatusLabel`, `setSaveStatus`, error helpers, event wiring.
  - `main.js`: DOM lookups + wiring (the old IIFE body).
- `index.html`: `<script type="module" src="js/main.js">`.
- Add `.github/workflows/pages.yml` (deploy `front/` to Pages) — the only non-move file, needed so deployment doesn't break.
- README: new structure + "serve over HTTP" instructions.
- Review aid: the PR description maps each original function to its new file. No renamed functions, no logic edits.
- Validation: manual smoke on Chrome + Firefox via `python3 -m http.server -d front`: load sample, sort, search, detail, add check, add product, save/download.

### PR 2 — Test harness + domain purity
- `package.json` (no deps) with `"test": "node --test front/test"`; `.github/workflows/ci.yml` running it.
- Inject `now` into `computeEpiStatus`, expiry status, `thisYear` (instead of `Date.now()` inside the domain).
- Unit tests for every domain function (lifetime legacy formats, 0 = unlimited, expiry soon/expired boundaries at 30 days, EPI status across year boundaries).
- Import-direction test: files in `domain/` import nothing outside `domain/`; `application/` never imports `adapters/`.

### PR 3 — Application layer, ports, stable ids
- Define ports (`ProductRepository`, `Clock`, `IdGenerator`) as JSDoc typedefs + contract docs.
- Domain `product.js`: `createProduct(input, id)`, `addCheck(product, check)`, validation returning error codes (the UI maps codes to the existing French messages).
- Use cases take ports via factory functions (`makeAddEpiCheck({ repo, clock })`).
- `in-memory-product-repository.js` + a **shared repository contract test suite** (`test/contract/product-repository.contract.js`) that every adapter must pass.
- `json-file-storage` is wrapped as a `ProductRepository` (keeps the PR 1 behavior: in-memory + write file on change).
- Replace `_idx`/`selectedIdx` with `id`; ids generated for products missing one; ids written to the saved file (backward compatible: optional field).
- UI calls use cases only, with no direct `rawData` mutation.
- Tests: use cases against in-memory repo + fake clock/id generator.

### PR 4 — IndexedDB adapter, import/export, config
- `indexeddb-product-repository.js` (DB `suivi-epi`, store `products` keyPath `id`, versioned `onupgradeneeded`), passes the contract suite in a test using a small hand-written fake (or test the adapter only in the browser smoke test if the fake is too heavy; decide in the PR).
- `config.js` + `main.js` adapter selection; an unknown `storage` value shows a blocking error.
- Use cases `importProducts` (validate all → `replaceAll`, normalize legacy lifetime, report the count of generated ids and normalized lifetimes; replaces existing data after `confirm()`), `exportProducts` (download `suivi-epi-YYYY-MM-DD.json`).
- UI: "Importer JSON" / "Exporter JSON" buttons, data loaded on startup, remove FSAPI button, fallback banner, Brave notice and `json-file-storage`.
- README: new storage model and JSON format (`id` optional).
- Risk: users lose the "auto-save to file" habit, so README and an in-app hint recommend regular export as backup.

### PR 5 — Rust backend skeleton (domain, application, memory, HTTP)
- Cargo workspace with crates `domain`, `application`, `adapter-memory`, `adapter-http`, `server`.
- Domain validation mirrors the front rules (required fields, `lifetime >= 0`, `result ∈ {pass, fail}`, ISO dates).
- Use cases + `ProductRepository` trait; `adapter-memory` impl.
- axum routes per contract, error mapping, `tower-http` CORS from `CORS_ALLOWED_ORIGINS`, tracing.
- Tests: domain unit tests, use case tests on memory repo, HTTP tests via `tower::ServiceExt::oneshot`.
- CI job: `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test`.

### PR 6 — PostgreSQL adapter
- `adapter-postgres` with sqlx, `migrations/0001_init.sql` (schema above), `sqlx::migrate!` at startup.
- `replace_all` in one transaction; duplicate id → `RepoError::Conflict` → 409.
- A shared Rust repository contract test fn, run against memory and Postgres (`#[sqlx::test]`).
- `docker-compose.yml` (postgres:16); CI Postgres service container.
- `server`: `STORAGE=postgres` wiring; optional `STATIC_DIR` serving with `tower-http::ServeDir` (single-host deployment).

### PR 7 — Front HTTP adapter
- `http-product-repository.js` (fetch, JSON, maps 400/404/409/network errors to repository errors that the UI displays in `errorBox`).
- `config.js` example for `storage: 'http'`; README section "Mode serveur" (docker compose up, cargo run, config, CORS for the Pages origin).
- Contract suite run against the HTTP adapter with a stubbed `fetch`.
- Manual E2E: front served by Pages/http.server + local server + Postgres, covering import, list, add product, add check, reload persistence, export.

## Failure modes to handle
- IndexedDB unavailable (private mode / quota): blocking error with the message, no silent data loss.
- Invalid import file: nothing written, error lists the first failing item index + field.
- API unreachable / CORS misconfigured: error banner with the API URL, and save status shows "non enregistré".
- 409 on product creation (id clash): regenerate the id once and retry, then surface the error.
- Concurrent edits in HTTP mode: append-only check endpoint avoids lost checks; product edits are not supported (unchanged scope).

## Out of scope
Authentication/authorization, editing/deleting products or checks, data migration from IndexedDB to server (users can export and then import), offline sync, i18n beyond French, bundling/minification.

## Validation per PR
- `npm test` (node --test) green from PR 2 onward; `cargo test` / clippy / fmt green from PR 5 onward.
- Manual browser smoke checklist (in PR template): load/import, sort, search, detail, add check, add product, persistence after reload, export.
- PR 1 specifically: diff review shows only moves + import/export lines.
