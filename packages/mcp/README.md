# satset-mcp

A local stdio [MCP](https://modelcontextprotocol.io) server that lets an AI agent save notes into your Satset agent inbox.

Notes are sealed on your machine to your inbox public key before they are sent, so the Satset server only stores ciphertext. A saved note waits in your agent inbox until you open the notification bell in the web app and import it from the **Inbox agen** section.

## Setup

satset-mcp is not on npm. Each version is a tarball on the GitHub Release `agent-v<version>` of this repository, and it runs with [Bun](https://bun.sh).

1. In the Satset web app, create a pairing string for the agent inbox.
2. Pair this machine with the CLI: run `bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-cli-0.1.1.tgz satset pair -` and paste the pairing string. It stores the pairing in `~/.config/satset/pairing.json` (owner-only permissions) and prints the inbox key fingerprint. Check that it matches the one shown in the web app.
3. Add the server to your harness, or let `satset init <harness>` write it for you:

```json
{
  "mcpServers": {
    "satset": {
      "command": "bunx",
      "args": ["--bun", "--package", "https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-mcp-0.1.1.tgz", "satset-mcp"]
    }
  }
}
```

## Tools

| Tool | Input | Result |
|---|---|---|
| `satset_save_note` | `title` (string), `content` (string), `labels` (optional string array) | The inbox item id and a reminder to import it from the bell in the web app |
| `satset_status` | none | Whether this machine is paired, the base URL, an API key preview, the key expiry and the inbox key fingerprint |

There is no tool to read or search notes: the server cannot decrypt anything.

Errors come back as tool results with `isError: true` and a machine-readable code in the text, for example `key_revoked`, `key_expired`, `inbox_full`, `rate_limited` or `network_error`. When the machine is not paired, both tools answer with the full pairing command (`bunx --bun --package <satset-cli tarball> satset pair -`), since the user may not have the `satset` command installed.

## Environment

| Variable | Meaning |
|---|---|
| `SATSET_PAIRING` | Path to the pairing file, instead of `~/.config/satset/pairing.json` |
| `SATSET_HARNESS` | Name of the harness, recorded with each note (default `unknown`) |

## License

MIT
