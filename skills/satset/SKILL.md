---
name: satset
description: Save notes, summaries, decisions or other text to the user's Satset notes app. Use when the user asks to save, keep, store, or send something to Satset (for example "save this summary to Satset" or "keep this decision in Satset"). Write-only; it cannot read or search existing notes.
---

# Satset

Satset is an end-to-end encrypted notes app. This skill saves text into the user's Satset agent inbox. Sealing is automatic and happens on this machine: the note is encrypted to the user's inbox public key before it is sent, so the Satset server only stores ciphertext.

## Tools

Prefer the MCP tools when the `satset` MCP server is connected:

- `satset_save_note`: input `title` (string), `content` (string, Markdown or plain text), optional `labels` (string array). Returns the inbox item id.
- `satset_status`: no input. Shows whether this machine is paired, the base URL, an API key preview, the key expiry and the inbox key fingerprint.

Without the MCP server, use the CLI:

```sh
satset save --title "Release decision" --labels work,decisions notes.md
echo "text" | satset save --title "Quick note"
```

If `satset` is not installed, run it through Bun as `bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-cli-0.1.1.tgz satset save ...`. The package is not on npm, so `npx` cannot fetch it. Never run the bare name `satset` through bunx or npx: that name belongs to an unrelated package.

## What to tell the user

- Agents cannot read or search notes. There is no tool for it, and the server cannot decrypt anything. Do not offer to look up, list or summarize existing notes.
- A saved note waits in the agent inbox. To turn it into a note, the user opens the notification bell in the Satset web app and imports it from the **Inbox agen** section.
- Give the note a clear title and keep the content self-contained.

## Errors

The tools and the CLI report a code. React to it like this:

| Code | What to do |
|---|---|
| `not_paired`, `bad_pairing` | Ask the user to create a pairing string in the web app (Integrations, Agen AI) and run the pairing command from the error message (`bunx --bun --package <satset-cli tarball> satset pair -`) in a terminal, pasting the string when asked. |
| `invalid_key`, `key_revoked`, `key_expired` | The API key no longer works. Ask the user to pair again from the web app. |
| `plan_required` | Saving from agents needs a Pro or Team plan. Tell the user. |
| `inbox_key_rotated` | The user replaced the inbox key. Ask the user to pair again. |
| `rate_limited` | More than 30 saves in a minute. Wait a minute, then retry once. |
| `inbox_full` | 500 notes are waiting. Ask the user to import them from the bell in the web app, then retry. |
| `too_large` | The note is over about 256 KB sealed. Split it into smaller notes. |
| `bad_envelope` | The client sent a malformed envelope, usually because it is out of date. Tell the user to replace the `satset` entry in the harness MCP config with the one in the Satset guide (`/panduan/agen-ai`) and restart the harness. |
| `network_error` | The server could not be reached. Retry later. |

Do not retry the same note more than once without telling the user.
