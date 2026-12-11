# Tessera

A metadata-driven ERP for any kind of business. Entities (Customer, Item, …) are defined in
`server/metadata/*.entity.json`; the server creates their tables and a REST API from that
metadata, and the web app renders list views and forms from it. No entity-specific UI code.

This is the seed (task 00). The project plan and per-task test files live outside the repo
and are copied into `tests/tasks/<task>/` as each task starts.

## Stack
- Node 22+, TypeScript, npm workspaces
- `server/`: Fastify API on :4000, PostgreSQL via `pg`, run with `tsx`
- `web/`: React + Vite on :5174 (proxies `/api` to :4000)
- `e2e/`: Playwright (uses the installed Chrome by default)
- No native npm modules: passwords use Node's built-in scrypt.

## Setup
```bash
npm install
# create .env and server/seed/seed-users.json yourself (see "Local files" below; never commit them)
# generate server/seed/seed-customers.csv locally (see "Seed data" below; never commit it)
npm run db:reset                     # creates both databases if missing, wipes and rebuilds them
npm run seed                         # test users + test customers (skips customers if the CSV is missing)
npm run dev                          # API :4000 + web :5174
```
Open http://localhost:5174 and sign in with a user from `seed-users.json`.

## Scripts
| Script | What it does |
|---|---|
| `npm run dev` | API and web dev server together |
| `npm run db:reset` | Create (if missing), wipe and rebuild the dev and test databases |
| `npm run seed` | Load local test users and, if present, the locally generated test customers |
| `npm test` | Server unit tests + API integration tests (against `TEST_DATABASE_URL`) |
| `npm run typecheck` | TypeScript checks for server and web |
| `npm run e2e` | Playwright tests (app must be running; set `TESSERA_ADMIN_EMAIL` and `TESSERA_ADMIN_PASSWORD`) |

## Local files
These files are created on your own machine and are ignored by git. The repo ships no example or
template versions of them.

**`.env`** (repo root), one `KEY=value` per line:
| Key | Value |
|---|---|
| `DATABASE_URL` | Postgres connection URL for the `tessera` database, using your local Postgres user and password |
| `TEST_DATABASE_URL` | Same, for the `tessera_test` database used by `npm test` (wiped on every run) |
| `PORT` | API port, `4000` (the web dev server proxies `/api` to it) |
| `SESSION_TTL_HOURS` | Login session lifetime, e.g. `12` |

The Postgres user needs the `CREATEDB` privilege: `npm run db:reset` creates both databases if missing.

**`server/seed/seed-users.json`**: a JSON object with a `users` array. Each user has `email` (the
login you will type on the sign-in form), `name`, `roles` (`["System Manager"]` for an admin) and
`password` (your own local test password). `npm run seed`
refuses entries with an empty login or password.

## Seed data
The repo holds no customer records. `server/seed/seed-customers.csv` is generated on your own
machine and is ignored by git, like `seed-users.json`. To create it, ask Claude for something like this
(rewrite it in your own words):

> Generate `server/seed/seed-customers.csv` for local testing of the Customer entity. Columns, in this
> order: `customer_name,email,customer_type,credit_limit,is_active,since`. Write 6 rows:
> - Use obviously synthetic placeholder values only: names like `Test Company A` … `Test Company D` and
>   `Test Individual A`, `Test Individual B`. No realistic personal names, no real or realistic
>   addresses, phone numbers or company names.
> - Leave the `email` column empty in every row (it is optional).
> - `customer_type` is `Company` for 4 rows and `Individual` for 2. `credit_limit` is a decimal with
>   2 places, all different, including one `0.00`. `is_active`: 5 `true`, 1 `false`. `since` is a date
>   between 2021-01-01 and 2025-12-31 in `YYYY-MM-DD`.
> - The values must pass the Customer metadata in `server/metadata/customer.entity.json`.
>
> Then run `npm run seed` and confirm it reports 6 customers inserted, and check `git status` shows the
> CSV is not tracked.

## Adding an entity
Drop a new `server/metadata/<name>.entity.json` file and restart the API. The table, the API
(`/api/resource/<name>`) and the screens appear with no code changes.

Field types (v0): `text`, `longtext`, `number`, `money`, `boolean`, `date`, `select`.
Field options: `required`, `unique`, `maxLength`, `format: "email"`, `options` (select), `default`.

## API (v0)
- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/meta`, `GET /api/meta/:entity`
- `GET /api/resource/:entity?page=&pageSize=&sort=field%20asc&<field>=<value>`
- `POST /api/resource/:entity`, `GET|PUT|DELETE /api/resource/:entity/:id`

Errors: `400 {error:"VALIDATION", fields:{…}}`, `401`, `404`, `409 {error:"DUPLICATE"}`.

## Rules for this repo
- Money is stored as `numeric(18,2)` and handled as decimal strings: never `parseFloat` money.
- Use only fictional data. Real credentials never go in the repo (`.env` and `seed-users.json` are ignored).
