// The deploy script must run the wrangler version bun.lock pins, not whatever npx downloads that day.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

describe("wrangler pin", () => {
  test("wrangler is a devDependency at an exact 4.x version", () => {
    const pkg = JSON.parse(read("package.json")) as { devDependencies?: Record<string, string> };
    expect(pkg.devDependencies?.wrangler).toMatch(/^4\.\d+\.\d+$/);
  });

  test("bun.lock resolves wrangler to the pinned version", () => {
    const pkg = JSON.parse(read("package.json")) as { devDependencies: Record<string, string> };
    expect(read("bun.lock")).toContain(`"wrangler@${pkg.devDependencies.wrangler}"`);
  });

  test("deploy-website.sh never fetches wrangler through npx", () => {
    const script = read("scripts/deploy-website.sh");
    expect(script).not.toMatch(/npx\s+(-y\s+)?wrangler/);
    expect(script).toMatch(/bunx --bun wrangler pages deploy|bun x wrangler pages deploy|node_modules\/\.bin\/wrangler pages deploy/);
  });

  // Without node_modules, `bun x wrangler` would download the latest wrangler and skip the pin.
  test("deploy-website.sh installs the locked dependencies before it runs wrangler", () => {
    const script = read("scripts/deploy-website.sh");
    const install = script.search(/^\s*bun install --frozen-lockfile\b/m);
    const deploy = script.search(/wrangler pages deploy/);
    expect(install).toBeGreaterThanOrEqual(0);
    expect(install).toBeLessThan(deploy);
  });
});

// A deploy must ship exactly a committed tree, never write git state, and stop before build on a fork setup.
describe("deploy-website.sh guard", () => {
  const script = read("scripts/deploy-website.sh");
  const code = script
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .join("\n");

  test("runs predeploy-check before typecheck, build and wrangler pages deploy", () => {
    const check = code.search(/scripts\/predeploy-check\.sh/);
    expect(check).toBeGreaterThanOrEqual(0);
    expect(check).toBeLessThan(code.search(/tsc --noEmit/));
    expect(check).toBeLessThan(code.search(/bun run build/));
    expect(check).toBeLessThan(code.search(/wrangler pages deploy/));
  });

  test("has no --skip-push flag", () => {
    expect(script).not.toContain("--skip-push");
  });

  test("never stages, commits or pushes", () => {
    expect(code).not.toMatch(/\bgit\s+add\b/);
    expect(code).not.toMatch(/\bgit\s+commit\b/);
    expect(code).not.toMatch(/\bgit\s+push\b/);
  });

  test("never prompts for input", () => {
    expect(code).not.toMatch(/\bread\b[^\n]*\s-p\b/);
  });

  test("reads only the repo .env, never /root/.env", () => {
    expect(script).not.toContain("/root/.env");
  });

  test("refuses a dirty working tree before anything else runs", () => {
    const dirty = code.search(/git status --porcelain/);
    expect(dirty).toBeGreaterThanOrEqual(0);
    expect(dirty).toBeLessThan(code.search(/scripts\/predeploy-check\.sh/));
  });

  test("tags the deployment with the HEAD commit instead of --commit-dirty", () => {
    expect(code).not.toContain("--commit-dirty");
    expect(code).toMatch(/--commit-hash[= ]"?\$\(git rev-parse HEAD\)"?/);
  });
});
