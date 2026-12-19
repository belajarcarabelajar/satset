# D1 Migrations

SQLite migrations for the Cloudflare D1 database bound in `wrangler.toml`
as `DB` (`satset-notetaking-db`).

## Layout

```
migrations/
├── 0001_prod_baseline.sql   ← the production schema, copied from the live D1 (DDL only)
├── 0002_blog_seed.sql       ← blog categories and posts seed
├── 0003_user_keys.sql       ← wrapped note keys (E2EE); in production since 2026-11-10
├── 0004_subscriptions_creem_unique.sql ← unique Creem subscription id (an index, so prod-schema.sql does not change); in production since 2026-11-11
├── 0005_telegram_photo_ocr.sql ← Telegram photo OCR consent and update dedupe; in production since 2026-11-11
├── 0006_profiles_token_valid_after.sql ← server-side logout (token revocation); in production (seen in the live schema on 2026-11-28)
├── 0007_profiles_email_verified.sql ← email verification for password signups (existing rows default to verified); in production (seen in the live schema on 2026-11-28)
├── 0008_agent_inbox.sql     ← agent inbox: user_keys inbox key columns, agent_inbox and api_key_rate tables, three indexes, two triggers; in production since 2026-11-28
├── 0009_auth_rate.sql       ← auth_rate table and its window index for the login, signup and account-update rate limit; in production since 2026-12-08
├── 0010_profiles_email_unique.sql ← unique index on lower(trim(email)) in profiles; in production since 2026-12-08
├── 0011_api_key_scope.sql     ← api_keys.scope (inbox or notes:read, default inbox) for the read-key sync API; in production since 2026-12-19
└── ...                      ← append-only, never edit a shipped file
```

`0001_prod_baseline.sql` replaces the old `0001`-`0003` files, which are kept in
`docs/archive/migrations-legacy/`. Those files had drifted from production
(22 production tables were missing, 13 shared tables had different columns),
and production never ran them: it has no `d1_migrations` table.

`server/test/schema-baseline.test.ts` fails when this directory no longer
produces the schema in `server/test/prod-schema.sql` plus the migrations
production has not run yet. Those are listed in `PENDING_IN_PROD` in
`server/test/d1Sqlite.ts`; remove a name once the owner has applied it and
`prod-schema.sql` is refreshed.

## Applying a new migration to production

Only the owner, one file at a time, with explicit approval:

```bash
bunx wrangler d1 execute satset-notetaking-db --remote --file migrations/<NNNN_name>.sql
```

Then, in the same pull request that records it:

1. Refresh `server/test/prod-schema.sql` from the live database, one
   `-- table <name>` header and `CREATE TABLE` per table, ordered by name:
   `SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name`.
2. Remove the file's name from `PENDING_IN_PROD` in `server/test/d1Sqlite.ts`.
3. If the migration adds a table, raise the production table count in
   `server/test/policy.schema.test.ts` and `server/test/schema-baseline.test.ts`.

`0003_user_keys.sql` was applied on 2026-11-10, before the deploy that shipped
Phase B, because the client reads and writes `user_keys` as soon as it loads.

`0008_agent_inbox.sql` was applied to production on 2026-11-28 with
`wrangler d1 execute --remote --file` (11 queries); a `sqlite_master` check
afterwards found its two tables, three indexes and two triggers. It starts with
a statement rather than a comment, so it also runs when comment lines are
stripped and the SQL is passed as a single `--command` value.

`0011_api_key_scope.sql` was applied to production on 2026-12-19 with
`cf d1 query --remote --sql=` (its single `ALTER TABLE` statement), before the
deploy that reads `api_keys.scope`; `pragma_table_info('api_keys')` afterwards
showed `scope` with default `'inbox'`, and every existing key read `inbox`.
`prod-schema.sql` was refreshed in the same pull request; only `api_keys`
changed.

`0009_auth_rate.sql` and `0010_profiles_email_unique.sql` were applied to
production on 2026-12-08 with `wrangler d1 execute --remote --file`, before the
deploy that uses them; a `sqlite_master` check afterwards found the `auth_rate`
table, `idx_auth_rate_window` and `idx_profiles_email_unique`. A check on
2026-12-07 had found no profiles sharing `lower(trim(email))`. `prod-schema.sql`
was refreshed in the same pull request; it gained only `auth_rate`, since 0010
adds an index.

`prod-schema.sql` holds tables only, so it does not carry the indexes and
triggers of 0004 and 0008. A test that needs them builds its database from the
migration files with `migratedSqlite()` in `server/test/d1Sqlite.ts`
(`migratedSqlite("0008")` stops before that file).

## Production: do not run `db:migrate:remote`

The tables in `0001_prod_baseline.sql` already exist in production, created
outside `wrangler d1 migrations`. `bun run db:migrate:remote` would try to
create them again, fail on the first `CREATE TABLE`, and leave a new
`d1_migrations` table behind. A schema change for production is a new
numbered file, reviewed and applied by the owner on purpose.

## Local

The local D1 used by `wrangler pages dev` lives in `.wrangler/state`. A local
database created from the old migrations has the old schema and an old
`d1_migrations` record, so delete `.wrangler/state` once, then apply:

```bash
bun run db:migrate:local
```

The Pages Functions also need `JWT_SECRET` in `.dev.vars`; there is no
fallback secret.

## Conventions

- **File names**: zero-padded numeric prefix, underscore, slug. The prefix
  is the order in which `wrangler` applies them. Don't renumber a shipped
  file; add a new one.
- **No PostgreSQL-only syntax**: no `gen_random_uuid()`, no `pg_trgm`, no
  `auth.uid()`, no `SECURITY DEFINER` functions, no `RAISE`. D1 is SQLite.
- **Access control is not in SQL.** Row and column access is enforced by the
  policy gateway behind `/api/db` (`server/policy/`), which denies any table
  without a policy. A new table needs a policy entry before the client can
  use it.

## Verifying after apply

```bash
bunx wrangler d1 execute satset-notetaking-db --local \
  --command "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name"
```

You should see the 40 tables defined in `0001_prod_baseline.sql`, plus
`user_keys` from `0003_user_keys.sql` and `agent_inbox` and `api_key_rate`
from `0008_agent_inbox.sql`.
