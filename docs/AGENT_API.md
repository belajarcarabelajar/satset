# Agent API

AI agents (Claude Code, Codex, OpenCode, Cursor, Antigravity, Gemini CLI, VS Code Copilot and anything else that speaks MCP or runs a shell) can save notes into a user's Satset account through the **agent inbox**. The inbox is sealed: the agent encrypts each note on its own machine to a public key that only the user's unlocked devices can open, and the server stores only ciphertext until the web app imports it.

The agent side is write-only. An agent key (scope `inbox`) cannot read, search or list notes, and nothing in the inbox API returns note content. Reading is a different key, the read key (scope `notes:read`), used only by the Obsidian plugin: see [Read keys and the sync API](#read-keys-and-the-sync-api).

Pieces:

| Piece | Where | License |
|---|---|---|
| `POST /api/agent/inbox` | Satset server (`server/agent/inbox.ts`) | AGPL-3.0 |
| `satset-mcp` (bin `satset-mcp`), stdio MCP server with `satset_save_note` and `satset_status` | [packages/mcp](../packages/mcp/README.md) | MIT |
| `satset-cli` (bin `satset`): `pair`, `status`, `save`, `init` | [packages/cli](../packages/cli/README.md) | MIT |
| Agent skill | [skills/satset/SKILL.md](../skills/satset/SKILL.md) | AGPL-3.0 (part of this repository) |

Neither package is on npm. Each version is the `bun pm pack` tarball of its package, attached to the GitHub Release `agent-v<version>`, and runs with [Bun](https://bun.sh):

```sh
bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-cli-0.1.1.tgz satset status
bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-mcp-0.1.1.tgz satset-mcp
```

`bun add -g https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-cli-0.1.1.tgz` installs the `satset` command instead. Never run the bare name `satset` through bunx or npx: the npm package with that name is unrelated.

## Pairing

1. In the web app, open **Integrations**, card **Agen AI**, and press **Hubungkan agen**. This needs a Pro or Team plan and unlocked notes.
2. On first use the web app creates the user's inbox keypair (P-256). The private key is encrypted under the user's data key (DEK) and stored in `user_keys`, so every unlocked device can use it and the server never holds it in the clear.
3. The web app creates an API key named `Agent` and shows the **pairing string** once, with the **fingerprint** of the inbox public key. The pairing string contains the API key: treat it as a secret.
4. On the agent machine run `satset pair -` and paste the pairing string (or pipe it in), so the API key stays out of the process list and shell history (a pasted string still shows on screen and in the terminal scrollback); `satset pair <pairing string>` also works. The CLI stores it in `~/.config/satset/pairing.json` (file mode 0600, directory 0700; `SATSET_PAIRING` overrides the path) and prints the fingerprint.
5. Compare the two fingerprints. `satset status` and the `satset_status` tool print it again later, with the key expiry.

Pairing string v1: `satset-pair-v1.<base64url JSON>`, base64url without padding, JSON fields:

| Field | Value |
|---|---|
| `base_url` | Origin of the Satset deployment, for example `https://satset.example.com`. Must be https; plain http is accepted only for `localhost`, `127.0.0.1` and `[::1]`. A stored pairing that breaks this rule reads as `bad_pairing`: pair again |
| `api_key` | `satset_sk_...` |
| `inbox_pub` | Inbox public key: the 65-byte uncompressed P-256 point, base64url |
| `inbox_key_id` | Id of the current inbox key, sent with every write |
| `expires_at` | Optional. Expiry of the API key (ISO 8601 date-time with a zone, as `toISOString` writes it), or `null` for a key that does not expire. Older pairing strings omit it; status then prints `Key expires: not recorded` |

The agent takes the public key only from the pairing string and never fetches it at write time, so a compromised server cannot hand the agent a key it controls. The web app derives the public key and fingerprint from the decrypted private key, not from the stored public-key column, and refuses to show a pairing string when the two differ.

### Fingerprint

The first 100 bits of SHA-256 over the raw inbox public key (the 65 bytes), written as 20 base32 characters (RFC 4648 alphabet, `A-Z2-7`) in groups of four joined by `-`. Equal fingerprints mean the agent seals to the key that only the user's unlocked devices can open.

Example, the recipient key of the vector below:

```text
inbox_pub    BMGAl2sV35csF9xxS4HUwDpZ50rF5rIaCCh9nkoSc4KpIYIjlmp5_sqKpR3KT2uOTYkKsaLhBtLCpf7mfo5gU38
fingerprint  IZQS-IVGB-G4BO-OZMY-DPS2
```

## Envelope v1

```text
s1|p256|<ephemeral pub>|<salt>|<iv>|<ct>
```

Every field is base64url without padding.

| Field | Size | Meaning |
|---|---|---|
| `s1` | | Format version |
| `p256` | | Algorithm token. `x25519` is reserved for a later version. A reader rejects any version or algorithm it does not know. |
| ephemeral pub | 65 bytes (87 characters) | Fresh uncompressed P-256 public key per note |
| salt | 16 bytes (22 characters) | HKDF salt, random per note |
| iv | 12 bytes (16 characters) | AES-GCM nonce, random per note |
| ct | at least 17 bytes | AES-256-GCM ciphertext followed by its 16-byte tag |

Sealing:

1. **Key agreement:** ECDH P-256 between the ephemeral private key and the inbox public key, 256 shared bits.
2. **Key derivation:** HKDF-SHA256 over the shared bits with the salt, `info` = the ASCII bytes `satset-inbox-v1` followed by the raw ephemeral public key (65 bytes) and the raw inbox public key (65 bytes). Output: a 256-bit AES-GCM key.
3. **Encryption:** AES-256-GCM with the iv. The associated data is the ASCII header `s1|p256|<ephemeral pub>|<salt>|<iv>` (the first five fields joined by `|`), so a swapped header fails authentication.

Plaintext is UTF-8 JSON:

```json
{
  "v": 1,
  "title": "Release decision",
  "content": "Markdown or plain text",
  "labels": ["work"],
  "source": { "client": "mcp", "harness": "claude-code" },
  "created_at": "2026-11-28T00:00:00.000Z"
}
```

`source.client` is `mcp` or `cli`; `source.harness` is free text (`SATSET_HARNESS`). The importer rejects a payload whose `v` is not 1 or whose fields have the wrong type.

Everything uses WebCrypto only, so the same code runs in Bun, Node.js 20+ and current browsers. The reference implementation is `packages/core/src/envelope.ts`.

### Known-answer vector

Every client test suite seals `plaintext` with the fixed ephemeral key, salt and iv and must produce `expected` byte for byte, then unseals it with the recipient key. It reproduced identically in Bun 1.4.5, Chromium 158 and Firefox 161. The same file is [packages/core/test/vector.json](../packages/core/test/vector.json); its private keys are test values only. The plaintext includes a character outside the Basic Multilingual Plane (U+1F9EA), written below as a JSON surrogate-pair escape; the parsed value is the same.

```json
{
  "recipientPrivateJwk": {
    "crv": "P-256",
    "d": "EEVSMzWhcHrlzOxjahsE13RNyhOyf4adRO6yo8Is23s",
    "ext": true,
    "key_ops": [
      "deriveBits"
    ],
    "kty": "EC",
    "x": "wYCXaxXflywX3HFLgdTAOlnnSsXmshoIKH2eShJzgqk",
    "y": "IYIjlmp5_sqKpR3KT2uOTYkKsaLhBtLCpf7mfo5gU38"
  },
  "ephemeralPrivateJwk": {
    "crv": "P-256",
    "d": "6O4hyK876x7o6uAeKCBtEgYyTPxh5UVb7WYeyuQFrtM",
    "ext": true,
    "key_ops": [
      "deriveBits"
    ],
    "kty": "EC",
    "x": "7R3wCQ2_i_5ZIrz2IJxjczmY81RrnNYbEs2Utd9CKzc",
    "y": "Li5stVnqG50HJ-RSaGzE_rGHniuIvAzVh5y4QsqJOOM"
  },
  "salt": "AQIDBAUGBwgJCgsMDQ4PEA",
  "iv": "oKGio6Slpqeoqaqr",
  "plaintext": "{\"v\":1,\"title\":\"Vektor uji ✓\",\"content\":\"Catatan dari agen. Emoji \ud83e\uddea dan baris\\nbaru.\",\"labels\":[\"spike\",\"p1\"],\"source\":{\"client\":\"cli\",\"harness\":\"claude-code\"},\"created_at\":\"2026-11-28T00:00:00.000Z\"}",
  "expected": "s1|p256|BO0d8AkNv4v-WSK89iCcY3M5mPNUa5zWGxLNlLXfQis3Li5stVnqG50HJ-RSaGzE_rGHniuIvAzVh5y4QsqJOOM|AQIDBAUGBwgJCgsMDQ4PEA|oKGio6Slpqeoqaqr|w2tO_Nxg34SAB0ZSEVdeHnEsl9J_hvLuBXJHfSz0B3iI1r-P2o3LdZh4xPS71rpbyrdeTBT-F0_khPIRm6669TmqLRGmd_z28-6XcnPEGY780s7uvx8HvPlFX1IBSViltqTpo2SiLVHRiWw_TtPmsLIYF_ob3LOaDP00j5WFd2xlPCIxmwoXJBTn9UJsAeBMDufwuo4a_xykBOtaNFcCvDxKwG05sxopyMyfjNA8atxIbbBtoZsoybUJjT7OhSPOWjTyLhs-YoaPLc0pCdTRLUZXIaxT6Cyhw8lhpzE"
}
```

## Endpoint

```http
POST /api/agent/inbox
Authorization: Bearer satset_sk_...
Content-Type: application/json

{"envelope": "s1|p256|...", "inbox_key_id": "<inbox_key_id from the pairing string>"}
```

Success: `201 {"id": "<inbox item id>"}`.

Errors have the body `{"error": "<code>", "code": "<code>"}`. The server checks cheapest first, in this order:

| Status | `code` | When |
|---|---|---|
| 405 | `method_not_allowed` | Any method other than POST (response header `Allow: POST`) |
| 401 | `invalid_key` | Missing or malformed bearer token, or a key that does not exist |
| 413 | `too_large` | `Content-Length` over 257 KB (checked before the key lookup) |
| 401 | `key_revoked` | The key was revoked in the web app |
| 401 | `key_expired` | The key is past its expiry date |
| 403 | `scope_forbidden` | The key is a read key (scope `notes:read`), not an inbox key |
| 403 | `plan_required` | The key's owner is not on a Pro or Team plan |
| 429 | `rate_limited` | More than 30 requests in the current minute for this key |
| 413 | `too_large` | Body over 257 KB, or envelope over 256 KB |
| 422 | `bad_envelope` | Body is not JSON, `envelope` or `inbox_key_id` is missing, or the envelope fails the shape check (field count, field lengths, base64url, unknown version or algorithm) |
| 409 | `inbox_key_rotated` | `inbox_key_id` is not the user's current inbox key: pair again |
| 429 | `inbox_full` | 500 items are waiting to be imported |
| 500 | `internal` | Server failure; the body is `{"error": "Internal error", "code": "internal"}` and carries no database text |

The server checks only the envelope's shape. It cannot decrypt it, so it cannot tell a valid ciphertext from noise. There is no CORS: the clients are not browsers.

Codes produced on the client, never by the server: `not_paired` (no pairing file), `bad_pairing` (unreadable pairing file or string), `network_error` (the request failed), `http_<status>` (a response without a JSON `code`).

## Caps and rate limit

- Envelope at most 256 KB (262,144 characters); request body at most 256 KB plus 1 KB for the JSON wrapper.
- At most 500 unimported items per user. The count is read before the insert without a transaction, so concurrent writes can pass 500 by a few items: a soft cap.
- 30 writes per minute per API key, fixed one-minute window. Every request that passes the key and plan checks counts, including ones rejected later.
- `last_used_at` of the key is updated at most once per 10 minutes.

Measured in the design spike on a throwaway Worker running the same handler (D1 stubbed): Workers CPU p99 2.27 ms for a 1 KB envelope and 4.58 ms for 256 KB (p999 7.40 ms), under the 10 ms limit of Workers Free. Real D1 result parsing inside the isolate was not measured; the live endpoint is re-checked after deploy. The caps can only go down without a new measurement.

## Import

Waiting items are counted in the notification bell of the web app. The user opens the bell and imports them from the **Inbox agen** section while notes are unlocked; any item can also be discarded there. Importing decrypts the inbox private key with the DEK, unseals each envelope, re-encrypts the note as a normal v3 note and deletes the inbox row only after the note is saved. An item that does not unseal stays in the inbox.

Rotating the inbox key is allowed only while the agent inbox is empty, because items sealed to the old key could not be opened afterwards. After a rotation every agent gets `inbox_key_rotated` and must pair again.

## What the server sees

The server never sees the plaintext of an agent note: title, content, labels and source travel inside the envelope.

It does see:

- each item's size and time of arrival,
- which API key wrote it (and so which user it belongs to),
- the inbox public key and the inbox key id,
- the key's `last_used_at` and the per-minute request count,
- once an item is imported, its labels, because Satset stores note labels unencrypted.

The web app itself is served by the operator, as for all browser end-to-end encryption: an operator who changes the web app could change what it does with the keys. See [SECURITY_OVERVIEW.md](SECURITY_OVERVIEW.md).

## Read keys and the sync API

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

## Connecting a harness

`satset init <harness>` adds the MCP server (`bunx --bun --package <satset-mcp tarball> satset-mcp`, the tarball of the same release as the CLI) to a harness config. It writes the user-scope file by default; `--project` writes the project file in the current directory.

| Harness | `init` name | User scope | `--project` | Shape |
|---|---|---|---|---|
| Claude Code | `claude-code` | `~/.claude.json` | `.mcp.json` | `mcpServers.satset`, `type: "stdio"` |
| Codex CLI | `codex` | `~/.codex/config.toml` | `.codex/config.toml` | TOML table `[mcp_servers.satset]` |
| OpenCode | `opencode` | `~/.config/opencode/opencode.json` (or an existing `opencode.jsonc`) | `opencode.json` | OpenCode 2: `mcp.servers.satset`, `type: "local"`, `command` array; OpenCode 1: `mcp.satset` |
| Cursor | `cursor` | `~/.cursor/mcp.json` | `.cursor/mcp.json` | `mcpServers.satset` |
| Antigravity | `antigravity` | `~/.gemini/config/mcp_config.json` | `.agents/mcp_config.json` | `mcpServers.satset` |
| Gemini CLI | `gemini` | `~/.gemini/settings.json` | `.gemini/settings.json` | `mcpServers.satset` |
| VS Code Copilot | `vscode` | user-profile `mcp.json` (Linux `~/.config/Code/User/mcp.json`, macOS `~/Library/Application Support/Code/User/mcp.json`, Windows `%APPDATA%\Code\User\mcp.json`) | `.vscode/mcp.json` | `servers.satset`, `type: "stdio"` (the key is `servers`, not `mcpServers`) |

Paths checked against the vendor documentation on 2026-11-28: [Antigravity MCP](https://antigravity.google/docs/mcp), [VS Code MCP configuration](https://code.visualstudio.com/docs/agents/reference/mcp-configuration), [VS Code MCP servers](https://code.visualstudio.com/docs/agent-customization/mcp-servers), [Copilot CLI MCP servers](https://docs.github.com/en/copilot/how-tos/copilot-cli/customize-copilot/add-mcp-servers). Antigravity documents both of its paths. VS Code documents the user-profile `mcp.json` but not its location on each OS (the paths above follow its `settings.json` locations), and its guided setup now labels that file deprecated in favour of the Copilot-wide `~/.copilot/mcp-config.json` (key `mcpServers`), which Copilot CLI and Copilot harness sessions read but VS Code's own local agent does not. `init vscode` keeps writing the user-profile file, which VS Code's agent still reads.

`init` keeps every other server and setting in the file. It writes nothing and prints the snippet to add by hand when the file already has a `satset` entry, has comments, is not plain JSON, or is not writable. For OpenCode it runs `opencode --version` to pick the shape; when that does not report a version it recognizes, it prints the OpenCode 2 snippet instead of writing. Restart the harness afterwards.

Some harnesses have their own command for the same thing, for example `claude mcp add --transport stdio satset -- bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-mcp-0.1.1.tgz satset-mcp` or `codex mcp add satset -- bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-mcp-0.1.1.tgz satset-mcp`.

### Skill

[skills/satset/SKILL.md](../skills/satset/SKILL.md) is an Agent Skills skill that tells an agent when to save to Satset, which tool to use and how to react to each error code. Claude Code loads personal skills from `~/.claude/skills`; copy or symlink the folder there from a checkout of this repository:

```sh
mkdir -p ~/.claude/skills
cp -r skills/satset ~/.claude/skills/satset
# or keep it updated with the checkout:
ln -s "$PWD/skills/satset" ~/.claude/skills/satset
```

For other harnesses that read Agent Skills, put the `satset` folder where that harness looks for skills.
