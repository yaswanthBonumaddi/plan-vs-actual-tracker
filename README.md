# Plan vs Actual

Set monthly spending targets per category, log what you actually spent, and read the variance —
with periods you can close so past months stop moving.

**Live:** https://plan-vs-actual-tracker-chi.vercel.app
**Demo account:** `demo@example.com` / `demo1234` (pre-seeded, and pre-filled on the sign-in form)

The demo data reproduces the sample table from the brief exactly, and also covers the three cases
the report has to get right: a target with no spend, a target of zero, and spend against a category
that was never budgeted. `2026-04` is locked so the read-only behaviour is visible without changing
the date range first.

---

## Running locally

Requires Node 20+ and a Postgres database. The free tier of [Neon](https://neon.tech) is what this
is deployed against.

```bash
git clone <this repo> && cd plan-vs-actual-tracker
npm install
cp .env.example .env.local
```

Fill in `.env.local`:

| Variable | Notes |
| --- | --- |
| `DATABASE_URL` | Neon **pooled** connection string — the host with `-pooler` in it. Serverless functions open and drop connections constantly and the direct host runs out. |
| `AUTH_SECRET` | Any random string. `openssl rand -base64 32` |

Then:

```bash
npm run db:migrate   # apply schema
npm run db:seed      # create the demo account and its data
npm run dev
```

| Script | |
| --- | --- |
| `npm run dev` | Dev server on :3000 |
| `npm test` | Unit + integration tests |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run lint` | ESLint |
| `npm run db:generate` | Regenerate migration SQL from the schema |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Reset and reseed the demo account |

---

## Stack, and two choices worth explaining

**Next.js (App Router) on Vercel, Neon Postgres, Drizzle, Vitest, Tailwind.**

One Next app rather than a separate API service: on Vercel a standalone Express app is serverless
functions anyway, so splitting it buys a CORS config and a second deploy to keep in sync and
nothing else. The REST API is still a real, separately addressable surface (see below) — the
browser talks to it over `fetch` exactly as any other client would.

**Neon's WebSocket driver, not `neon-http`.** The HTTP driver can't open a transaction. Lock
enforcement is only correct if the "is this month locked?" check and the write it guards are in the
same transaction, so the HTTP driver was never an option here.

---

## Data model

```
users ──┬── categories ──┬── plans      (one row per category × month)
        │                └── actuals    (many rows per category × month)
        └── period_locks               (one row per locked month)
```

**Money is integer cents in `bigint`.** Exact in Postgres and exact in JavaScript, with no
`NUMERIC`-arrives-as-a-string driver footgun. Amounts become decimal strings only at the edges:
parsing input and rendering. Parsing deliberately avoids `parseFloat` — `parseFloat("4800.10") * 100`
is `480009.99999999994`.

**A month is a `DATE` pinned to the first of the month**, with
`CHECK (EXTRACT(DAY FROM month) = 1)`. Using `DATE` rather than `TIMESTAMPTZ` removes an entire
class of timezone bugs — no `Date` object is ever involved in deciding which month a number belongs
to — and the constraint makes "this is a month, not a day" something the database enforces rather
than something every caller has to remember. The API speaks `YYYY-MM`.

**Plans are one row per cell; actuals are many.** A target is a single number, so
`UNIQUE (user_id, category_id, month)` makes the report a clean join instead of an aggregation with
a tie-break rule. Spend is logged as it happens and the individual entries are worth keeping — that
asymmetry is what would make drill-down nearly free.

Every repository function takes `userId` as its first argument, so tenant scoping lives in the data
layer rather than in route handlers where a single missed `where` clause leaks data.

---

## Variance rules

```
variance    = actual - plan          negative = under plan, positive = over
variance %  = (actual - plan) * 100 / plan
```

The percentage multiplies before dividing so integers stay exact for as long as possible:
`(4800-5000) * 100 / 5000` is exactly `-4`, whereas `(4800-5000) / 5000 * 100` is
`-4.000000000000001`. There's a test pinning this.

Three decisions the brief asks to be documented:

**A missing actual counts as 0.** A budgeted category with no spend reads `-100%`, not blank. It's a
real result — you budgeted and didn't spend — not missing data.

**A missing plan counts as 0.** This happens when spend is logged against a category that was never
budgeted. The row still appears in the report; only its percentage is undefined.

**Variance % is `null` when plan is 0**, never `NaN` and never `Infinity`. The UI renders it as an
em dash with a tooltip. Returning `0%` would assert something false — that spend matched a target
that doesn't exist.

Reproducing the brief's sample data, with a missing actual read as `0`:

| Month | Category | Plan | Actual | Variance | Variance % |
| --- | --- | ---: | ---: | ---: | ---: |
| 2026-01 | Marketing | 5,000 | 4,800 | −200 | −4.00% |
| 2026-01 | Payroll | 20,000 | 20,500 | +500 | +2.50% |
| 2026-02 | Marketing | 5,000 | — | −5,000 | −100.00% |
| 2026-02 | Payroll | 20,000 | 19,800 | −200 | −1.00% |

Both the unit suite and an integration test against a real database assert this table row-for-row.

### Why the report is a FULL OUTER JOIN

Plan and actual are *independently* sparse. A `LEFT JOIN` from plans silently drops any category
that was spent against but never budgeted — the report would understate real spend and nothing
would look broken. The aggregation runs in the database rather than being assembled in TypeScript,
so a wide range doesn't pull every entry over the wire.

---

## Locking

**Granularity is the month**, because that's the grain of the data itself. Quarter locking would be
three month rows and a bulk endpoint over the same mechanism.

A locked month is rejected **by the API**, not merely hidden in the UI. `assertUnlocked` runs inside
the same transaction as the write it guards, on all seven write paths:

| | |
| --- | --- |
| Targets | create, update, delete |
| Entries | create, update, delete |
| CSV import | checked once per distinct month in the file, before anything is written |

Two cases that a single naive check misses, both covered by tests:

- **Moving an entry between months touches two periods**, so both must be open. Otherwise a locked
  month could be edited from the outside by dragging a row into it.
- **Deleting is editing.** A lock that only blocks inserts isn't a lock.

The check takes `pg_advisory_xact_lock` keyed on `(user, month)` first. Without it, a lock committed
between the `SELECT` and the caller's `INSERT` would be missed — a small window, but the whole point
of a closed period is that it's actually closed. Keying on `(user, month)` means unrelated months
never contend.

Errors carry a machine-readable code so a client can distinguish a closed period from a validation
failure:

```json
{ "error": { "code": "PERIOD_LOCKED",
             "message": "2026-04 is locked. Unlock the period before editing it.",
             "details": { "month": "2026-04" } } }
```

One ordering note: for CSV import, row validation runs *before* the lock check, so a file with both
problems surfaces the bad rows first and the lock only once they're fixed. Parsing is pure and
cheap; the lock check costs a database round trip.

---

## CSV import

```csv
month,category,amount
2026-01,Marketing,4800
2026-01,Payroll,20500
2026-02,Payroll,19800
```

Header is required; column order isn't, and names are trimmed and lowercased. Categories must
already exist and are matched case-insensitively — auto-creating them would turn a typo into a
permanent new category. Amounts allow up to two decimals and may be negative (refunds and
corrections); zero is rejected as carrying no information.

**All or nothing.** If any row fails, nothing is written. A half-valid file that imports its good
half leaves you unsure which half landed, and for spend data that's worse than a clean failure you
can fix and retry. The same applies across the lock boundary: a file mixing an open month with a
locked one imports **zero** rows.

Every problem on a row is reported at once rather than failing at the first, so a file is fixable
in one pass:

```json
{ "error": { "code": "VALIDATION_ERROR",
             "message": "2 rows could not be imported. Nothing was saved.",
             "details": { "rows": [
               { "line": 3, "message": "\"2026-13\" is not a valid month (expected YYYY-MM)" },
               { "line": 4, "message": "no category named \"Widgets\"" } ] } } }
```

Parsing and validation live in a pure module with no database dependency, which is what makes the
awkward inputs cheap to test: a UTF-8 BOM (Excel prepends one, which would otherwise corrupt the
first header into `﻿month`), CRLF endings, padded cells, and blank lines that shouldn't count as rows.

---

## API

All routes are under `/api`. Authentication is a signed JWT in an httpOnly cookie.

| | |
| --- | --- |
| `POST /auth/signup`, `/auth/login`, `/auth/logout` | `{ email, password }` |
| `GET /auth/me` | Current user, or `null` |
| `GET`, `POST /categories` | |
| `GET`, `POST /plans` · `PATCH`, `DELETE /plans/:id` | `PATCH` takes the amount only |
| `GET`, `POST /actuals` · `PATCH`, `DELETE /actuals/:id` | |
| `POST /actuals/import` | Multipart file, or `{ "csv": "..." }` |
| `GET`, `POST /locks` · `DELETE /locks/:month` | |
| `GET /report?from=YYYY-MM&to=YYYY-MM` | Rows, totals, monthly series, locked months |

Ranges default to the current calendar year, so a bare `GET /report` is still useful.

Error codes: `VALIDATION_ERROR` (400), `UNAUTHORIZED` (401), `NOT_FOUND` (404),
`DUPLICATE_PLAN` (409), `PERIOD_LOCKED` (409), `INTERNAL_ERROR` (500).

Another user's row returns **404, not 403** — confirming that a resource exists is itself a leak.

Only the amount is editable on a target. Moving one to a different category or month is a delete
plus a create, because a single `PATCH` would otherwise need two lock checks and could collide with
whatever already owns the destination cell.

---

## Tests

```bash
npm test
```

67 tests. The unit suites — variance, money, month, CSV parsing — need nothing but Node. The
integration suite runs against a real database and **skips itself when `DATABASE_URL` is unset**, so
this repo can be cloned and tested with no setup at all.

What the integration tests actually assert, beyond the happy path:

- The report reproduces the brief's sample table row-for-row.
- Spend against a never-budgeted category appears, with a `null` percentage.
- Every write path rejects a locked month **and the month's totals are unchanged afterwards** — an
  endpoint that errors while still committing would pass a looser test.
- Moving an entry into a locked month is rejected.
- A CSV mixing open and locked months writes nothing at all.
- Another user's plan id returns `NOT_FOUND`.

---

## Performance at scale

The dataset here is small, so the current indexes are the whole story:

```sql
plans   UNIQUE (user_id, category_id, month),  INDEX (user_id, month)
actuals INDEX (user_id, month, category_id)
```

Both sides of the report's join are range scans on `(user_id, month)`, and the aggregation happens
in Postgres rather than in the application.

At roughly 10M entries I'd expect the `SUM` over `actuals` to become the bottleneck for wide date
ranges. In order:

1. **Range-partition `actuals` by month.** Reports are always month-bounded, so partition pruning
   does most of the work before any index is consulted.
2. **A `monthly_rollups` table** keyed on `(user_id, category_id, month)`, maintained on write.
   Closed periods are immutable by definition, so their rollups never need recomputing — locking
   makes the cache trivially safe, which is a nice property to get for free.
3. **Keyset pagination** on drill-down. Nothing paginates today because the report is bounded by
   category × month, but the underlying entry list isn't.

---

## Assumptions and tradeoffs

- **Single currency, no formatting locale.** Amounts render as USD. Multi-currency needs a currency
  per category or per account plus a rate table, which is well beyond this scope.
- **Signup seeds three starter categories.** An account with none can't use any of the forms.
  They're ordinary rows and can be renamed or added to.
- **Category delete isn't exposed.** `actuals` references categories with `ON DELETE RESTRICT`
  precisely so history can't be orphaned; a real delete needs a reassign-or-archive flow.
- **No rate limiting on auth.** Deliberate omission for a take-home, not an oversight.
- **Locks are per user.** With teams, locking becomes a permissioned action and needs an audit trail
  of who closed what and when.

## What I'd improve before production

- **Audit trail on lock and unlock** — who closed the period, when, and why. In a real finance tool
  this is the first thing an auditor asks for, and it's the one piece of missing history you can't
  reconstruct later.
- **Short-lived access tokens with refresh rotation.** The session is currently a single 7-day JWT
  with no server-side revocation, so signing out elsewhere can't invalidate it.
- **Drill-down from a report cell** to the entries behind it. The schema already supports it — that's
  why actuals are stored as individual rows — it just isn't built.
- **CSV export** of the report, and import for targets as well as entries.
- **Rate limiting and lockout** on the auth endpoints.
- **A staging database.** Migrations run against production by hand right now, which is fine for one
  developer and not fine beyond that.
