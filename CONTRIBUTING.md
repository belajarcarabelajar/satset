# Contributing to Satset Notetaking

Thank you for helping. This guide covers running the app locally, the checks a pull request must pass, and how contributions are licensed. Everyone taking part follows the [Code of Conduct](./CODE_OF_CONDUCT.md).

Please report security problems privately, as described in [SECURITY.md](./SECURITY.md), not in a public issue.

## Run locally

You do not need access to the hosted service's Cloudflare account. Everything below runs on your machine against a local D1 database.

Prerequisites: [Bun](https://bun.sh) (CI uses 1.4.5) and Git.

```bash
git clone https://github.com/belajarcarabelajar/satset.git
cd satset
bun install
cp wrangler.example.toml wrangler.toml   # placeholder D1 id; fine for local work
cp .dev.vars.example .dev.vars           # then set JWT_SECRET to a long random string
bun run db:migrate:local                 # creates the local D1 schema in .wrangler/state
bun run dev                              # Vite dev server on http://localhost:8080
```

`bun run dev` serves the web app with hot reload. The API (`/api/*`) is served by the Pages Functions in `functions/`, which run under Wrangler. To run the app and the API together against the local database:

```bash
bun run build
bun x wrangler pages dev apps/web/dist
```

`wrangler pages dev` reads `.dev.vars` and uses the local D1 database in `.wrangler/state`. If that folder was created from older migrations, delete it once and run `bun run db:migrate:local` again (see [migrations/README.md](./migrations/README.md)).

### Secrets

Only `JWT_SECRET` is required. The other keys in [.dev.vars.example](./.dev.vars.example) are optional and each turns on one feature:

| Key | Feature | Without it |
| --- | --- | --- |
| `JWT_SECRET` | Session tokens | The API cannot sign or verify sessions |
| `ANTHROPIC_API_KEY` | AI writing tools and image OCR | AI calls return an error |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_WEBHOOK_SECRET` | Telegram capture | The Telegram integration is unavailable |
| `CREEM_*` | Payments | Checkout is unavailable |
| `RESEND_API_KEY` | Verification and invite emails | Password signup and invites are refused |
| `CREATOR_USER_ID` | Owner account flag of the hosted service | Nobody is the creator; leave it unset |

Never commit `.dev.vars`, `.env`, or your local `wrangler.toml`.

## Pull request checks

CI runs these on every pull request. Run the ones your change touches before you push:

```bash
bun x tsc --noEmit
bun x tsc --noEmit -p server/tsconfig.json
bun x tsc --noEmit -p functions/tsconfig.json
bun run test                               # web app (Vitest)
bun run test:server                        # server and API (bun:test, SQLite)
bun scripts/extract-client-calls.ts --check
bun run lint
bun run build
```

CI also runs `bun audit` and the leak-scan, which fails on personal data, secret-shaped values, and paths that must not be published.

Guidelines:

- Write a failing test first for a bug fix or a new behavior, then the code that makes it pass.
- A schema change is a new numbered file in `migrations/`; never edit a shipped one. A new table also needs an entry in the policy gateway (`server/policy/`).
- Commit messages follow [docs/COMMIT_CONVENTION.md](./docs/COMMIT_CONVENTION.md).
- Keep a pull request to one topic and describe how you tested it.

## Licensing of contributions

This repository is licensed under the [GNU AGPL-3.0](./LICENSE) (AGPL-3.0-only). Contributions are inbound=outbound: by opening a pull request you agree that your contribution is licensed under the same license as the files it changes. There is no contributor license agreement and no DCO sign-off.

The client packages live in their own repositories under the MIT License, for example the archived [Obsidian plugin](https://github.com/belajarcarabelajar/satset-obsidian-sync).

The name "Satset Notetaking" is not covered by the code license; see [TRADEMARKS.md](./TRADEMARKS.md).
