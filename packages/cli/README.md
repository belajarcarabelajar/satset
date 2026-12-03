# satset-cli

Command-line client for the Satset agent inbox. It seals a note on your machine to your inbox public key and sends only the sealed envelope, so the Satset server never sees the text. Saved notes wait in your agent inbox; open the notification bell in the web app and import them from the **Inbox agen** section.

## Install

satset-cli is not on npm. Each version is a tarball on the GitHub Release `agent-v<version>` of this repository, and it runs with [Bun](https://bun.sh):

```sh
# run it once without installing
bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.0/satset-cli-0.1.0.tgz satset status
# or install the satset command
bun add -g https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.0/satset-cli-0.1.0.tgz
```

Never run the bare name `satset` through bunx or npx: the npm package with that name is unrelated.

## Commands

| Command | What it does |
|---|---|
| `satset pair -` | Reads the pairing string from the web app (Integrations, card Agen AI) from stdin and stores it in `~/.config/satset/pairing.json` with mode 0600 and prints the fingerprint. Check that the web app shows the same fingerprint. Without an argument it also reads stdin, prompting on a terminal. `satset pair <pairing>` works too, but leaves the API key in the process list and shell history. A pasted string still shows on screen and in the terminal scrollback. The base URL must be https (plain http only for localhost). |
| `satset status` | Shows whether you are paired, the base URL, the last four characters of the API key, the key expiry and the fingerprint. Exits 1 when not paired. |
| `satset save [--title t] [--labels a,b] [file]` | Seals the file (or stdin) and sends it. The title defaults to the first line, cut to 120 characters. Prints the inbox item id on success; on failure exits non-zero and prints the server code, for example `key_revoked`, `rate_limited` or `network_error`. |
| `satset init <harness> [--project]` | Adds the Satset MCP server (`bunx --bun --package <satset-mcp tarball> satset-mcp`, from the same release) to a harness config. User scope by default; `--project` writes the project file in the current directory. |

Usage errors exit with code 2. `SATSET_PAIRING` overrides the pairing file path. `SATSET_HARNESS` names the harness recorded in the note source (default `cli`).

The pairing string contains your API key. Treat it as a secret: anyone holding it can add notes to your inbox, though nobody can read notes with it.

## Harness configs written by `satset init`

| Harness | User scope | `--project` | Shape |
|---|---|---|---|
| `claude-code` | `~/.claude.json` | `.mcp.json` | `mcpServers.satset`, `type: "stdio"` |
| `codex` | `~/.codex/config.toml` | `.codex/config.toml` | TOML table `[mcp_servers.satset]` |
| `opencode` | `~/.config/opencode/opencode.json` (or an existing `opencode.jsonc`) | `opencode.json` | OpenCode 2: `mcp.servers.satset`, `type: "local"`, `command` array; OpenCode 1: `mcp.satset` |
| `cursor` | `~/.cursor/mcp.json` | `.cursor/mcp.json` | `mcpServers.satset` |
| `antigravity` | `~/.gemini/config/mcp_config.json` | `.agents/mcp_config.json` | `mcpServers.satset` |
| `gemini` | `~/.gemini/settings.json` | `.gemini/settings.json` | `mcpServers.satset` |
| `vscode` | user profile `mcp.json` (Linux `~/.config/Code/User/mcp.json`) | `.vscode/mcp.json` | `servers.satset`, `type: "stdio"` |

`init` keeps every other server and setting in the file. It writes nothing and prints the snippet for you to add by hand when the file already has a `satset` entry, contains comments, is not plain JSON, or is not writable, and for OpenCode when `opencode --version` does not report a version it recognizes. Restart the harness after `init`.

## License

MIT
