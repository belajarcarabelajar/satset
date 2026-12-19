# Sync API (read keys)

This API serves the Obsidian plugin ([satset-obsidian-sync](https://github.com/belajarcarabelajar/satset-obsidian-sync)). Agents use the write-only [agent inbox](AGENT_API.md) instead and are never given a read key.

Every API key has a scope, chosen when it is created on the Integrations page and never changed afterwards:

| Scope | Created by | Can do |
|---|---|---|
| `inbox` | agent pairing and **Generate Key** (every key made before scopes existed has it) | `POST /api/agent/inbox` only |
| `notes:read` | **Buat Key Baca** (named "Obsidian (baca)") | the three `GET /api/sync/*` routes only |

The read key lets the Obsidian plugin download note ciphertext and the passphrase-wrapped data key, which it unwraps on the user's device with the encryption passphrase. The server never sees the passphrase. A leaked read key gives an attacker ciphertext and a target for offline passphrase guessing (PBKDF2-SHA256, 600,000 iterations), so the web app shows it once with that warning, and revoking it stops access at once.

```http
GET /api/sync/key
GET /api/sync/notes?after=<updated_at>|<id>
GET /api/sync/ids
Authorization: Bearer satset_sk_...
```

- `/key`: `{"email", "wrapped_dek_pass", "pass_salt", "kdf", "kdf_iterations", "key_id"}`. The recovery-key wrapping is never returned. `404 no_user_key` when the user has not set an encryption passphrase.
- `/notes`: `{"notes": [...], "next": "<updated_at>|<id>" or null}`, 100 notes per page in `(updated_at, id)` order, archived notes included. Each note has `id`, `title`, `content` (returned as stored: v3 ciphertext when `encrypted` is true; the plugin skips anything else), `labels` (array), `pinned`, `archived`, `encrypted`, `created_at`, `updated_at`, `timestamp`. A malformed `after` is `400 bad_cursor`.
- `/ids`: `{"ids": [...]}`, every note id of the owner, so the plugin can remove files of notes deleted on the web.

Checks run in this order: `405 method_not_allowed` for anything but GET (header `Allow: GET`), `404 not_found` for an unknown path, then the same `invalid_key`, `key_revoked`, `key_expired` as the inbox, `403 scope_forbidden` for an inbox key, `403 plan_required` below Pro or Team, `429 rate_limited` above 30 requests per minute per key (the same window as the inbox, so the three routes together get 30). A malformed cursor is checked after the rate limit.
