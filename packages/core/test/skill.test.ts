import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createServer } from "../../mcp/src/tools";

const ROOT = resolve(import.meta.dir, "../../..");
const SKILL = "skills/satset/SKILL.md";
const AGENT_DOC = "docs/AGENT_API.md";

function read(rel: string): string | null {
  const abs = join(ROOT, rel);
  return existsSync(abs) ? readFileSync(abs, "utf8") : null;
}

/** Agent Skills frontmatter: a leading block between two --- lines, one key: value per line. */
function frontmatter(md: string): Record<string, string> | null {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(md);
  if (!m) return null;
  const out: Record<string, string> = {};
  for (const line of m[1].split("\n")) {
    const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (kv) out[kv[1]] = kv[2].replace(/^(["'])(.*)\1$/, "$2").trim();
  }
  return out;
}

async function registeredToolNames(): Promise<string[]> {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const server = createServer({});
  await server.connect(serverSide);
  const client = new Client({ name: "skill-test", version: "0.0.0" });
  await client.connect(clientSide);
  const { tools } = await client.listTools();
  await client.close();
  await server.close();
  return tools.map((t) => t.name).sort();
}

// "npx satset" or "npx -y satset" would run an unrelated npm package that owns the bare name.
const BARE_NPX = /\b(?:npx|bunx|pnpm dlx)(?:\s+-{1,2}[\w-]+)*\s+satset(?![\w@/-])/;
// satset-cli and satset-mcp are not on npm (they ship as GitHub Release tarballs), so npx cannot fetch them.
const NPX_AGENT = /\bnpx\b[^\n`]*\bsatset-(?:cli|mcp)\b/;
// A sentence that pairs an agent with reading, searching or listing notes must also say it cannot.
const READ_CLAIM = /\b(?:read|reads|search|searches|list|lists|fetch|fetches|retrieve|retrieves|get)\b[^.\n]*\bnotes?\b/i;
const NEGATION = /\b(?:cannot|can't|not|no|never|nor|without)\b/i;

describe("satset agent skill", () => {
  test("SKILL.md frontmatter names the skill satset", () => {
    const md = read(SKILL);
    expect(md).not.toBeNull();
    expect(frontmatter(md ?? "")?.name).toBe("satset");
  });

  test("SKILL.md description triggers on saving to Satset and fits the 1024 character limit", () => {
    const description = frontmatter(read(SKILL) ?? "")?.description ?? "";
    expect(description.length).toBeGreaterThan(0);
    expect(description.length).toBeLessThan(1024);
    expect(description).toMatch(/\bsave\b/i);
    expect(description).toMatch(/\bSatset\b/);
  });

  test("tool names in SKILL.md are exactly the ones the MCP server registers", async () => {
    const md = read(SKILL);
    expect(md).not.toBeNull();
    const named = [...new Set([...(md ?? "").matchAll(/\bsatset_[a-z_]+\b/g)].map((m) => m[0]))].sort();
    expect(named).toEqual(await registeredToolNames());
  });

  test("SKILL.md names the CLI fallback satset save", () => {
    expect(read(SKILL) ?? "").toContain("satset save");
  });

  test("SKILL.md tells the agent it cannot read or search notes", () => {
    expect(read(SKILL) ?? "").toMatch(/cannot read or search/i);
  });
});

describe("agent docs", () => {
  for (const rel of [SKILL, AGENT_DOC, "README.md"]) {
    test(`${rel} never runs the bare satset package through npx`, () => {
      const md = read(rel);
      expect(md).not.toBeNull();
      expect((md ?? "").match(BARE_NPX)?.[0] ?? null).toBeNull();
    });
  }

  for (const rel of [SKILL, AGENT_DOC, "README.md", "packages/cli/README.md", "packages/mcp/README.md"]) {
    test(`${rel} never runs the agent packages through npx`, () => {
      const md = read(rel);
      expect(md).not.toBeNull();
      expect((md ?? "").match(NPX_AGENT)?.[0] ?? null).toBeNull();
    });
  }

  for (const rel of [SKILL, AGENT_DOC]) {
    test(`${rel} never claims an agent can read notes`, () => {
      const md = read(rel);
      expect(md).not.toBeNull();
      const sentences = (md ?? "").split(/(?<=[.!?])\s+|\n/);
      const claims = sentences.filter((s) => READ_CLAIM.test(s) && !NEGATION.test(s));
      expect(claims).toEqual([]);
    });
  }

  test("the guards catch the phrases they are meant to catch", () => {
    expect(BARE_NPX.test("run npx -y satset init")).toBe(true);
    expect(BARE_NPX.test("run npx satset")).toBe(true);
    expect(BARE_NPX.test("npx -y satset-mcp")).toBe(false);
    expect(BARE_NPX.test("npx -y satset-cli save")).toBe(false);
    expect(BARE_NPX.test("bunx satset status")).toBe(true);
    expect(BARE_NPX.test("bunx --bun satset status")).toBe(true);
    expect(BARE_NPX.test("bunx --bun --package https://example.com/satset-cli-0.1.0.tgz satset status")).toBe(false);
    expect(NPX_AGENT.test("npx -y satset-mcp")).toBe(true);
    expect(NPX_AGENT.test("bunx --bun --package https://example.com/satset-mcp-0.1.0.tgz satset-mcp")).toBe(false);
    expect(READ_CLAIM.test("The agent can read your notes.") && !NEGATION.test("The agent can read your notes.")).toBe(true);
    expect(NEGATION.test("Agents cannot read or search notes.")).toBe(true);
  });

  test("AGENT_API.md carries the known-answer vector expected envelope", () => {
    const vector = JSON.parse(readFileSync(join(import.meta.dir, "vector.json"), "utf8")) as { expected: string };
    expect(read(AGENT_DOC) ?? "").toContain(vector.expected);
  });
});
