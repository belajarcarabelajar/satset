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
├── 0006_profiles_token_valid_after.sql ← server-side logout (token revocation); pending, apply before the deploy that reads it
├── 0007_profiles_email_verified.sql ← email verification for password signups (existing rows default to verified); NOT applied yet, must run before the deploy that reads it
├── 0008_agent_inbox.sql     ← agent inbox: user_keys inbox key columns, agent_inbox and api_key_rate tables, three indexes; NOT applied yet, must run before the deploy that ships /api/agent/inbox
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

`0008_agent_inbox.sql` must be applied before the deploy that ships the agent
inbox (`/api/agent/inbox` and the web app's pairing panel), which read and
write its columns and tables. It is additive (four nullable columns, two new
tables, three indexes, and two triggers that delete a key's `api_key_rate`
row when the key is revoked or deleted) and starts with a statement rather
than a comment, so it also runs when comment lines are stripped and the SQL is
passed as a single `--command` value. Both forms were checked against a local
D1 with wrangler 4.162.0. It adds two tables: raise the counts as in step 3
above.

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
