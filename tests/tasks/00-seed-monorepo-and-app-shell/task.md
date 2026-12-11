# 00 – Seed: monorepo, Postgres, local login, app shell and metadata engine v0

**Phase:** Foundation · **Estimate:** 5–6 h (vibe-coded seed, before tasking starts) · **Depends on:** nothing

## Goal
Create the runnable starting codebase the whole project grows from. The one idea that must be right from day one: **entities are defined by metadata files, and the system generates the table, API, list view and form from them.** Two example entities (Customer, Item) prove it is generic.

## What to build
1. **Monorepo** (npm workspaces): `server/`, `web/`, `packs/`, `sim/`, `e2e/`, `tests/tasks/`. Root scripts: `dev` (API + web), `test`, `typecheck`, `db:reset`, `e2e`.
2. **Database:** PostgreSQL databases `tessera` and `tessera_test`; a tiny migration runner (`server/src/platform/migrate.ts`) with a `_migrations` table; connection settings from `.env` (never committed; its keys are documented in the README, no example file).
3. **Metadata engine v0** (`server/src/platform/metadata/`):
   - Loads `*.entity.json` files from `server/metadata/`.
   - Field types: `text`, `longtext`, `number`, `money`, `boolean`, `date`, `select`.
   - Creates the table if missing (`id` UUID, `created_at`, `modified_at`, `owner`, plus fields); adding a new field adds a column. (Full migrations are task 02.)
   - Validates input against metadata (required, maxLength, select options, types) on the server.
4. **Generated REST API:** `GET/POST /api/resource/:entity`, `GET/PUT/DELETE /api/resource/:entity/:id`, with paging, sort and simple equality filters; `GET /api/meta/:entity` returns the metadata for the UI.
5. **Local login:** email + password against a `users` table (passwords hashed with a standard library, e.g. argon2 or bcrypt from npm), session cookie, logout; seed users from `seed-users.json` (created by you locally from the format in the README, never committed).
6. **Web app shell** (React + Vite): login page, sidebar listing entities grouped by module, top bar with user menu, a generic **list view** and **form view** rendered entirely from `/api/meta/:entity`.
7. **Money handling:** `money` stored as `numeric(18,2)` (or integer cents), formatted with two decimals in the UI; no float arithmetic on the server.
8. **Seed data command:** `npm run seed` loads `server/seed/seed-customers.csv` into Customer if it exists. The CSV is generated locally (see "Generating the seed customers" below) and is never committed.

## Brief for the agent (rewrite in your own words before sending)
- TypeScript everywhere, Node 22, Fastify on :4000, React + Vite on :5174, PostgreSQL. Everything must install and run offline from the npm mirror.
- The UI must not contain any entity-specific code for Customer or Item: forms and lists come only from metadata.
- Server-side validation is the source of truth; the UI mirrors it for fast feedback.
- Keep the metadata engine in its own module with a clear interface (`getEntity`, `listEntities`, `validate`, `ensureTable`) because tasks 02–10 extend it heavily.
- No credentials, emails or personal data in the repo, not even placeholders: no example or template files; local users and passwords live only in untracked files.
- Acceptance: both example entities work end to end; adding a new `.entity.json` file and restarting gives a working screen with no code changes; the Playwright smoke test passes.

## How to test
1. `npm run db:reset && npm run seed && npm run dev`; open `http://localhost:5174`, sign in with your local test admin.
2. Sidebar shows **Sales → Customer** and **Stock → Item**.
3. Customer list shows the six seeded customers; sort by credit limit; filter `customer_type = Individual` → 2 rows.
4. Click **New**, leave the name empty, Save → "Customer name is required". Fill it in with credit limit `750` → saved, appears in the list.
5. Edit a customer, change `customer_type` to a value not in the options via the API (`curl -X PUT …`) → 400 with a clear validation message.
6. Copy a third entity file of your own (for example a `Supplier.entity.json`), restart → new screen appears with no code change.
7. Sign out; visiting `/app/customer` redirects to login; the API returns 401 without a session.
8. `npx playwright test e2e/tasks/00-smoke.spec.ts` passes (set `TESSERA_ADMIN_EMAIL` and `TESSERA_ADMIN_PASSWORD` locally).

## Getting the test files into the workspace
The test files for this task are not generated in the workspace; they come from `tessera-erp-tasks.zip` (made on your own computer from `Desktop\rcv2\tessera-erp`), so they arrive exactly as checked.
1. **Once per project:** in the workspace, click **Upload** above the desktop, choose `tessera-erp-tasks.zip`, pick "Other" as the source and describe it in a few words of your own, choose **Extract**, and Save. It lands under `/home/model/Uploads/`. (You can upload it together with the repo before the first message, or later with the same button.)
2. **At the start of this task,** copy this folder's files into the repo yourself in the desktop terminal (adjust the Uploads path if the extracted folder name differs):
   ```bash
   mkdir -p ~/tessera/tests/tasks/00-seed-monorepo-and-app-shell
   cp -r /home/model/Uploads/tessera-erp-tasks/tessera-erp/00-seed-monorepo-and-app-shell/. ~/tessera/tests/tasks/00-seed-monorepo-and-app-shell/
   ```
3. Check they're there (`ls ~/tessera/tests/tasks/00-seed-monorepo-and-app-shell`) before you write your first message for the task, then refer to them by path in your own words.

## Draft request: create this task's test files (rewrite in your own words before sending)
Only needed if you don't upload the verified copies from the zip (see the section above). If you upload them later, compare: the zip's versions were checked, so where they differ, trust the zip.

> Before we build **Seed: monorepo, Postgres, local login, app shell and metadata engine v0**, I want the test artefacts for it in `tests/tasks/00-seed-monorepo-and-app-shell/`. Please create these files:
> - `customer.entity.json` — Example metadata (text, select, money, boolean, date, longtext)
> - `item.entity.json` — Second entity proving the engine is generic; includes a unique field
> - `smoke.spec.ts` — Playwright smoke test: login, create, validate, list
>
> Requirements for all of them:
> - Use only synthetic placeholder names (e.g. `Test Company A`); no email addresses, credentials, tokens or person records in committed files, not even placeholders.
> - Every file starts with a comment or a `_comment` field saying what it tests.
> - Money and quantities are exact decimals; any expected figures (balances, costs, totals) are computed by a verify script using integer arithmetic, and the script prints OK when the fixtures agree with it.
> - Simulator scenarios follow the scenario format from task 01, and invariants follow the `Invariant` interface from task 01.
> - Node scripts use only built-in modules and run offline.
> - Any tax rates or payroll rules are invented examples, not real law.
>
> When you're done, run every script once and show me the output, and list anything you couldn't verify. Don't start implementing the feature itself yet; I want to review the tests first.

## Generating the seed customers (rewrite in your own words before sending)
No customer records are kept in the repo. Generate `server/seed/seed-customers.csv` on your own machine when you need it (it is in `.gitignore`):

> Generate `server/seed/seed-customers.csv` for local testing of the Customer entity. Columns, in this order: `customer_name,email,customer_type,credit_limit,is_active,since`. Write 6 rows:
> - Obviously synthetic placeholder values only: `Test Company A` … `Test Company D`, `Test Individual A`, `Test Individual B`. No realistic personal names, no real or realistic company names, addresses or phone numbers.
> - Leave the `email` column empty in every row (it is optional).
> - 4 `Company`, 2 `Individual`; `credit_limit` decimals with 2 places, all different, one of them `0.00`; 5 active and 1 inactive; `since` dates between 2021-01-01 and 2025-12-31 as `YYYY-MM-DD`.
> - Every row must pass `server/metadata/customer.entity.json`.
>
> Then run `npm run seed`, show me it inserted 6 customers, and show `git status` proving the CSV isn't tracked.

## Test files in this folder
| File | Purpose |
|---|---|
| `customer.entity.json` | Example metadata (text, select, money, boolean, date, longtext) |
| `item.entity.json` | Second entity proving the engine is generic; includes a unique field |
| `smoke.spec.ts` | Playwright smoke test: login, create, validate, list |

## Done when
- [ ] One command starts API + web against local Postgres, offline
- [ ] Customer and Item fully work from metadata alone
- [ ] Adding a new entity file needs no code changes
- [ ] Login/logout and API auth work
- [ ] Smoke test passes; no secrets or agent config files in the repo

## Pitfalls
- Don't let the UI hard-code field lists "just for now"; it defeats the whole architecture.
- `numeric` columns come back from `pg` as strings; keep them as decimal strings or integers, never `parseFloat` for money.
- Unique constraint violations must become friendly 409 errors, not 500s.

## Learning notes
- Frappe Framework docs, "DocType" concept (for ideas only).
- Fastify docs: schemas and hooks; node-postgres (`pg`) docs: pooling and transactions.
