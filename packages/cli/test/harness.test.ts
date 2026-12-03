// `satset init <harness>` against fixture configs. Paths and key shapes were re-checked against
// each vendor's documentation on 2026-11-28:
// - Claude Code: https://code.claude.com/docs/en/mcp (user scope ~/.claude.json, project .mcp.json, mcpServers)
// - Codex: https://developers.openai.com/codex/mcp (~/.codex/config.toml, .codex/config.toml, [mcp_servers.<name>])
// - OpenCode: https://opencode.ai/docs/mcp-servers/ and https://opencode.ai/docs/config/
//   (~/.config/opencode/opencode.json(c), project opencode.json(c); V2 uses mcp.servers, type "local", command array)
// - Cursor: https://cursor.com/docs/context/mcp (~/.cursor/mcp.json, .cursor/mcp.json, mcpServers)
// - Antigravity: https://antigravity.google/docs/mcp (~/.gemini/config/mcp_config.json, .agents/mcp_config.json, mcpServers)
// - Gemini CLI: https://github.com/google-gemini/gemini-cli/blob/main/docs/reference/configuration.md and
//   docs/tools/mcp-server.md (~/.gemini/settings.json, .gemini/settings.json, mcpServers)
// - VS Code: https://code.visualstudio.com/docs/copilot/reference/mcp-configuration (workspace .vscode/mcp.json or the
//   user profile mcp.json, top-level "servers", type "stdio"). The user-profile path on Linux is the VS Code user data
//   dir (~/.config/Code/User); that location is VS Code convention, not spelled out on the page.
import { afterAll, describe, expect, test } from "bun:test";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { cleanup, runCli, tempDir } from "./fixtures/run";

afterAll(cleanup);

// The MCP server runs from the satset-mcp tarball on the GitHub Release, through Bun.
const MCP_URL = "https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-mcp-0.1.1.tgz";
const ARGS = ["--bun", "--package", MCP_URL, "satset-mcp"];
const OTHER = { command: "other-server", args: ["--flag"] };

type JsonCase = {
  name: string;
  user: string;
  project: string;
  /** Top-level path to the servers map. */
  key: string[];
  entry: Record<string, unknown>;
};

// Shapes from the spec table "Per-harness MCP config written by satset init" and the vendor docs above.
const JSON_HARNESSES: JsonCase[] = [
  { name: "claude-code", user: ".claude.json", project: ".mcp.json", key: ["mcpServers"], entry: { type: "stdio", command: "bunx", args: ARGS } },
  { name: "cursor", user: ".cursor/mcp.json", project: ".cursor/mcp.json", key: ["mcpServers"], entry: { command: "bunx", args: ARGS } },
  { name: "antigravity", user: ".gemini/config/mcp_config.json", project: ".agents/mcp_config.json", key: ["mcpServers"], entry: { command: "bunx", args: ARGS } },
  { name: "gemini", user: ".gemini/settings.json", project: ".gemini/settings.json", key: ["mcpServers"], entry: { command: "bunx", args: ARGS } },
  { name: "vscode", user: ".config/Code/User/mcp.json", project: ".vscode/mcp.json", key: ["servers"], entry: { type: "stdio", command: "bunx", args: ARGS } },
];

function nest(key: string[], value: unknown): Record<string, unknown> {
  return key.reduceRight<unknown>((acc, k) => ({ [k]: acc }), value) as Record<string, unknown>;
}

async function put(path: string, text: string) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, text);
}

async function dirs() {
  return { home: await tempDir(), cwd: await tempDir() };
}

for (const h of JSON_HARNESSES) {
  describe(`init ${h.name}`, () => {
    test("new user-scope file gets the satset entry", async () => {
      const { home, cwd } = await dirs();
      const r = await runCli(["init", h.name], { home, cwd });
      expect(r.code).toBe(0);
      expect(r.stdout).toContain("bunx --bun --package https://github.com/belajarcarabelajar/satset/releases/download/agent-v0.1.1/satset-cli-0.1.1.tgz satset pair -");
      const got = JSON.parse(await readFile(join(home, h.user), "utf8"));
      expect(got).toEqual(nest(h.key, { satset: h.entry }));
    });

    test("existing file keeps the other server and unrelated keys", async () => {
      const { home, cwd } = await dirs();
      await put(join(home, h.user), JSON.stringify({ theme: "dark", ...nest(h.key, { other: OTHER }) }, null, 2));
      const r = await runCli(["init", h.name], { home, cwd });
      expect(r.code).toBe(0);
      const got = JSON.parse(await readFile(join(home, h.user), "utf8"));
      expect(got).toEqual({ theme: "dark", ...nest(h.key, { other: OTHER, satset: h.entry }) });
    });

    test("an existing satset entry prints the snippet and leaves the file byte-identical", async () => {
      const { home, cwd } = await dirs();
      const before = JSON.stringify(nest(h.key, { satset: { command: "old" } }), null, 4) + "\n";
      await put(join(home, h.user), before);
      const r = await runCli(["init", h.name], { home, cwd });
      expect(r.code).toBe(0);
      expect(r.stdout).toContain("satset-mcp");
      expect(r.stdout).toContain("already");
      expect(await readFile(join(home, h.user), "utf8")).toBe(before);
    });

    test("--project writes the project file and not the user file", async () => {
      const { home, cwd } = await dirs();
      const r = await runCli(["init", h.name, "--project"], { home, cwd });
      expect(r.code).toBe(0);
      const got = JSON.parse(await readFile(join(cwd, h.project), "utf8"));
      expect(got).toEqual(nest(h.key, { satset: h.entry }));
      expect(await Bun.file(join(home, h.user)).exists()).toBe(false);
    });
  });
}

describe("init with files it must not rewrite", () => {
  test("JSON with comments prints the snippet and leaves the file byte-identical", async () => {
    const { home, cwd } = await dirs();
    const before = '{\n  // my servers\n  "mcpServers": {}\n}\n';
    await put(join(home, ".cursor/mcp.json"), before);
    const r = await runCli(["init", "cursor"], { home, cwd });
    expect(r.code).not.toBe(0);
    expect(r.stdout).toContain("satset-mcp");
    expect(await readFile(join(home, ".cursor/mcp.json"), "utf8")).toBe(before);
  });

  test("a read-only file prints the snippet and leaves the file byte-identical", async () => {
    const { home, cwd } = await dirs();
    const path = join(home, ".gemini/settings.json");
    const before = JSON.stringify({ mcpServers: { other: OTHER } });
    await put(path, before);
    await chmod(path, 0o444);
    const r = await runCli(["init", "gemini"], { home, cwd });
    expect(r.code).not.toBe(0);
    expect(r.stdout).toContain("satset-mcp");
    expect(r.stdout).toContain("not writable");
    expect(await readFile(path, "utf8")).toBe(before);
  });

  test("a servers key that is not an object is not rewritten", async () => {
    const { home, cwd } = await dirs();
    const before = JSON.stringify({ mcpServers: ["odd"] });
    await put(join(home, ".cursor/mcp.json"), before);
    const r = await runCli(["init", "cursor"], { home, cwd });
    expect(r.code).not.toBe(0);
    expect(r.stdout).toContain("satset-mcp");
    expect(await readFile(join(home, ".cursor/mcp.json"), "utf8")).toBe(before);
  });

  test("the written file keeps the original file mode", async () => {
    const { home, cwd } = await dirs();
    const path = join(home, ".claude.json");
    await put(path, "{}");
    await chmod(path, 0o600);
    expect((await runCli(["init", "claude-code"], { home, cwd })).code).toBe(0);
    expect((await Bun.file(path).stat()).mode & 0o777).toBe(0o600);
  });
});

describe("init codex (TOML)", () => {
  const TABLE = `[mcp_servers.satset]\ncommand = "bunx"\nargs = ["--bun", "--package", "${MCP_URL}", "satset-mcp"]\n`;

  test("new file holds exactly the satset table", async () => {
    const { home, cwd } = await dirs();
    const r = await runCli(["init", "codex"], { home, cwd });
    expect(r.code).toBe(0);
    expect(await readFile(join(home, ".codex/config.toml"), "utf8")).toBe(TABLE);
  });

  test("existing file keeps its content and gets the table appended", async () => {
    const { home, cwd } = await dirs();
    const before = 'model = "gpt-5"\n\n[mcp_servers.other]\ncommand = "other-server"';
    await put(join(home, ".codex/config.toml"), before);
    const r = await runCli(["init", "codex"], { home, cwd });
    expect(r.code).toBe(0);
    expect(await readFile(join(home, ".codex/config.toml"), "utf8")).toBe(before + "\n\n" + TABLE);
  });

  test("an existing [mcp_servers.satset] table prints the snippet and leaves the file byte-identical", async () => {
    const { home, cwd } = await dirs();
    const before = '[mcp_servers.satset]\ncommand = "old"\n';
    await put(join(home, ".codex/config.toml"), before);
    const r = await runCli(["init", "codex"], { home, cwd });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("satset-mcp");
    expect(r.stdout).toContain("already");
    expect(await readFile(join(home, ".codex/config.toml"), "utf8")).toBe(before);
  });

  test("--project writes .codex/config.toml in the project", async () => {
    const { home, cwd } = await dirs();
    const r = await runCli(["init", "codex", "--project"], { home, cwd });
    expect(r.code).toBe(0);
    expect(await readFile(join(cwd, ".codex/config.toml"), "utf8")).toBe(TABLE);
    expect(await Bun.file(join(home, ".codex/config.toml")).exists()).toBe(false);
  });
});

describe("init opencode", () => {
  const V2 = { type: "local", command: ["bunx", ...ARGS] };
  const LEGACY = { type: "local", command: ["bunx", ...ARGS], enabled: true };

  /** A stand-in `opencode` on PATH: the installed tool is an external boundary. */
  async function fakeOpencode(home: string, versionLine: string): Promise<string> {
    const bin = join(home, "fake-bin");
    await put(join(bin, "opencode"), `#!/bin/sh\necho "${versionLine}"\n`);
    await chmod(join(bin, "opencode"), 0o755);
    return bin;
  }

  test("version 2 writes mcp.servers.satset to a new user file", async () => {
    const { home, cwd } = await dirs();
    const path = await fakeOpencode(home, "2.2.3");
    const r = await runCli(["init", "opencode"], { home, cwd, path });
    expect(r.code).toBe(0);
    const got = JSON.parse(await readFile(join(home, ".config/opencode/opencode.json"), "utf8"));
    expect(got).toEqual({ mcp: { servers: { satset: V2 } } });
  });

  test("version 2 keeps another server", async () => {
    const { home, cwd } = await dirs();
    const path = await fakeOpencode(home, "2.2.3");
    const other = { type: "local", command: ["other-server"] };
    await put(join(home, ".config/opencode/opencode.json"), JSON.stringify({ model: "x", mcp: { servers: { other } } }));
    const r = await runCli(["init", "opencode"], { home, cwd, path });
    expect(r.code).toBe(0);
    const got = JSON.parse(await readFile(join(home, ".config/opencode/opencode.json"), "utf8"));
    expect(got).toEqual({ model: "x", mcp: { servers: { other, satset: V2 } } });
  });

  test("an existing satset entry prints the snippet and leaves the file byte-identical", async () => {
    const { home, cwd } = await dirs();
    const path = await fakeOpencode(home, "2.2.3");
    const before = JSON.stringify({ mcp: { servers: { satset: { type: "local", command: ["old"] } } } });
    await put(join(home, ".config/opencode/opencode.json"), before);
    const r = await runCli(["init", "opencode"], { home, cwd, path });
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("already");
    expect(await readFile(join(home, ".config/opencode/opencode.json"), "utf8")).toBe(before);
  });

  test("--project writes opencode.json in the project", async () => {
    const { home, cwd } = await dirs();
    const path = await fakeOpencode(home, "2.2.3");
    const r = await runCli(["init", "opencode", "--project"], { home, cwd, path });
    expect(r.code).toBe(0);
    expect(JSON.parse(await readFile(join(cwd, "opencode.json"), "utf8"))).toEqual({ mcp: { servers: { satset: V2 } } });
  });

  test("version 1 writes the older mcp.satset shape", async () => {
    const { home, cwd } = await dirs();
    const path = await fakeOpencode(home, "1.14.0");
    const r = await runCli(["init", "opencode"], { home, cwd, path });
    expect(r.code).toBe(0);
    const got = JSON.parse(await readFile(join(home, ".config/opencode/opencode.json"), "utf8"));
    expect(got).toEqual({ mcp: { satset: LEGACY } });
  });

  test("no detectable version prints the snippet and writes nothing", async () => {
    const { home, cwd } = await dirs();
    const r = await runCli(["init", "opencode"], { home, cwd });
    expect(r.code).not.toBe(0);
    expect(r.stdout).toContain("satset-mcp");
    expect(await Bun.file(join(home, ".config/opencode/opencode.json")).exists()).toBe(false);
  });

  test("an existing opencode.jsonc is the target, and its comments keep it unrewritten", async () => {
    const { home, cwd } = await dirs();
    const path = await fakeOpencode(home, "2.2.3");
    const before = '{\n  // mine\n  "mcp": { "servers": {} }\n}\n';
    await put(join(home, ".config/opencode/opencode.jsonc"), before);
    const r = await runCli(["init", "opencode"], { home, cwd, path });
    expect(r.code).not.toBe(0);
    expect(r.stdout).toContain("opencode.jsonc");
    expect(r.stdout).toContain("satset-mcp");
    expect(await readFile(join(home, ".config/opencode/opencode.jsonc"), "utf8")).toBe(before);
    expect(await Bun.file(join(home, ".config/opencode/opencode.json")).exists()).toBe(false);
  });
});

describe("init usage", () => {
  test("an unknown harness exits 2", async () => {
    const { home, cwd } = await dirs();
    expect((await runCli(["init", "emacs"], { home, cwd })).code).toBe(2);
  });

  test("a missing harness exits 2", async () => {
    const { home, cwd } = await dirs();
    expect((await runCli(["init"], { home, cwd })).code).toBe(2);
  });
});
