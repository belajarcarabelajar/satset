// MCP config writers for `satset init <harness>`. Locations and shapes follow each vendor's
// MCP documentation as checked on 2026-11-28 (URLs in test/harness.test.ts).
import { join } from "node:path";

// satset-mcp is not on npm: it runs through Bun from its tarball on the GitHub Release agent-v<version>.
// test/release.test.ts keeps this URL in step with packages/mcp/package.json.
export const MCP_TARBALL = "https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.0/satset-mcp-0.1.0.tgz";
export const SERVER_COMMAND = "bunx";
export const SERVER_ARGS = ["--bun", "--package", MCP_TARBALL, "satset-mcp"];

export type RenderResult =
  | { content: string }
  | { snippet: string; reason: "exists" | "unwritable"; detail?: string };

export type Harness = {
  userPath(home: string): string;
  projectPath(cwd: string): string;
  render(existing: string | null): RenderResult;
};

type Json = Record<string, unknown>;

function isObject(v: unknown): v is Json {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Merges `entry` at `key`.satset into a JSON config. Files with comments or anything that is not a
 * plain JSON object are never rewritten, since a round trip through JSON.parse would drop content.
 */
function jsonRender(key: string[], entry: Json) {
  const snippetObj = key.reduceRight<unknown>((acc, k) => ({ [k]: acc }), { satset: entry });
  const snippet = JSON.stringify(snippetObj, null, 2);
  return (existing: string | null): RenderResult => {
    let root: unknown = {};
    if (existing !== null && existing.trim() !== "") {
      try {
        root = JSON.parse(existing);
      } catch {
        return { snippet, reason: "unwritable", detail: "the file has comments or is not plain JSON" };
      }
    }
    if (!isObject(root)) return { snippet, reason: "unwritable", detail: "the file is not a JSON object" };
    let node: Json = root;
    for (const k of key) {
      const next = node[k] ?? {};
      if (!isObject(next)) return { snippet, reason: "unwritable", detail: `"${k}" is not an object` };
      node[k] = next;
      node = next;
    }
    if (Object.prototype.hasOwnProperty.call(node, "satset")) return { snippet, reason: "exists" };
    node.satset = entry;
    return { content: JSON.stringify(root, null, 2) + "\n" };
  };
}

const CODEX_TABLE = `[mcp_servers.satset]\ncommand = "${SERVER_COMMAND}"\nargs = [${SERVER_ARGS.map((a) => JSON.stringify(a)).join(", ")}]\n`;
// Matches [mcp_servers.satset], a quoted name, and its sub-tables such as [mcp_servers.satset.env].
const CODEX_EXISTING = /^\s*\[\s*mcp_servers\s*\.\s*(?:satset|"satset"|'satset')\s*[\].]/m;

function codexRender(existing: string | null): RenderResult {
  if (existing === null || existing.trim() === "") return { content: CODEX_TABLE };
  if (CODEX_EXISTING.test(existing)) return { snippet: CODEX_TABLE, reason: "exists" };
  const sep = existing.endsWith("\n\n") ? "" : existing.endsWith("\n") ? "\n" : "\n\n";
  return { content: existing + sep + CODEX_TABLE };
}

const OPENCODE_V2_ENTRY = { type: "local", command: [SERVER_COMMAND, ...SERVER_ARGS] };
const OPENCODE_LEGACY_ENTRY = { ...OPENCODE_V2_ENTRY, enabled: true };

/** OpenCode before V2 keeps servers directly under `mcp` and uses `enabled`. */
export const OPENCODE_LEGACY_RENDER = jsonRender(["mcp"], OPENCODE_LEGACY_ENTRY);

function vscodeUserDir(home: string): string {
  if (process.platform === "darwin") return join(home, "Library", "Application Support", "Code", "User");
  if (process.platform === "win32") return join(process.env.APPDATA || join(home, "AppData", "Roaming"), "Code", "User");
  return join(process.env.XDG_CONFIG_HOME || join(home, ".config"), "Code", "User");
}

export const HARNESSES: Record<string, Harness> = {
  "claude-code": {
    userPath: (home) => join(home, ".claude.json"),
    projectPath: (cwd) => join(cwd, ".mcp.json"),
    render: jsonRender(["mcpServers"], { type: "stdio", command: SERVER_COMMAND, args: SERVER_ARGS }),
  },
  codex: {
    userPath: (home) => join(home, ".codex", "config.toml"),
    projectPath: (cwd) => join(cwd, ".codex", "config.toml"),
    render: codexRender,
  },
  opencode: {
    userPath: (home) => join(home, ".config", "opencode", "opencode.json"),
    projectPath: (cwd) => join(cwd, "opencode.json"),
    render: jsonRender(["mcp", "servers"], OPENCODE_V2_ENTRY),
  },
  cursor: {
    userPath: (home) => join(home, ".cursor", "mcp.json"),
    projectPath: (cwd) => join(cwd, ".cursor", "mcp.json"),
    render: jsonRender(["mcpServers"], { command: SERVER_COMMAND, args: SERVER_ARGS }),
  },
  antigravity: {
    userPath: (home) => join(home, ".gemini", "config", "mcp_config.json"),
    projectPath: (cwd) => join(cwd, ".agents", "mcp_config.json"),
    render: jsonRender(["mcpServers"], { command: SERVER_COMMAND, args: SERVER_ARGS }),
  },
  gemini: {
    userPath: (home) => join(home, ".gemini", "settings.json"),
    projectPath: (cwd) => join(cwd, ".gemini", "settings.json"),
    render: jsonRender(["mcpServers"], { command: SERVER_COMMAND, args: SERVER_ARGS }),
  },
  vscode: {
    userPath: (home) => join(vscodeUserDir(home), "mcp.json"),
    projectPath: (cwd) => join(cwd, ".vscode", "mcp.json"),
    render: jsonRender(["servers"], { type: "stdio", command: SERVER_COMMAND, args: SERVER_ARGS }),
  },
};

/**
 * Major version from `opencode --version` output, or null when it is not a plain semver
 * (forks and wrappers print other formats, and guessing the shape there could break the config).
 */
export function opencodeMajor(output: string): number | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(output.trim().split("\n")[0]?.trim() ?? "");
  return m ? Number(m[1]) : null;
}
