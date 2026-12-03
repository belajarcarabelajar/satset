// The agent packages are not on npm: each is the `bun pm pack` tarball of its package, attached to the
// GitHub Release tagged agent-v<version>. Every place that names a tarball URL must carry the current version,
// so a version bump that forgets one of them fails here instead of sending users to a missing asset.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SERVER_ARGS, SERVER_COMMAND } from "../src/harness";

const ROOT = join(import.meta.dir, "..", "..", "..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");
const version = (pkg: string): string => JSON.parse(read(`packages/${pkg}/package.json`)).version;
const RELEASE_URL = /https:\/\/github\.com\/belajarcarabelajar\/satset\/releases\/download\/([^/\s"'`]+)\/([^/\s"'`]+\.tgz)/g;

const FILES_WITH_URLS = [
  "packages/cli/src/harness.ts",
  "packages/core/src/release.ts",
  "apps/web/src/lib/agentPackages.ts",
  "README.md",
  "docs/AGENT_API.md",
  "skills/satset/SKILL.md",
  "packages/cli/README.md",
  "packages/mcp/README.md",
];

describe("release tarball URLs", () => {
  test("satset-cli and satset-mcp share one version, the release tag", () => {
    expect(version("mcp")).toBe(version("cli"));
  });

  test("satset init runs the satset-mcp tarball of the current version through Bun", () => {
    const v = version("mcp");
    expect(SERVER_COMMAND).toBe("bunx");
    expect(SERVER_ARGS).toEqual([
      "--bun",
      "--package",
      `https://github.com/belajarcarabelajar/satset/releases/download/agent-v${v}/satset-mcp-${v}.tgz`,
      "satset-mcp",
    ]);
  });

  test("satset-mcp reports the package version to the harness", () => {
    expect(read("packages/mcp/src/tools.ts")).toContain(`const VERSION = "${version("mcp")}";`);
  });

  for (const rel of FILES_WITH_URLS) {
    test(`${rel} names only current tarballs`, () => {
      const v = version("cli");
      const text = read(rel);
      const urls = [...text.matchAll(RELEASE_URL)];
      for (const [url, tag, asset] of urls) {
        expect({ url, tag }).toEqual({ url, tag: `agent-v${v}` });
        expect([`satset-cli-${v}.tgz`, `satset-mcp-${v}.tgz`]).toContain(asset);
      }
    });
  }

  test("the web guide and the docs name a tarball at all", () => {
    for (const rel of FILES_WITH_URLS.slice(1)) {
      expect({ rel, found: RELEASE_URL.test(read(rel)) }).toEqual({ rel, found: true });
      RELEASE_URL.lastIndex = 0;
    }
  });
});
