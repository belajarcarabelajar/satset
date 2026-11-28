import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const DIST = join(import.meta.dir, "..", "..", "dist", "index.js");

export type RunResult = { code: number; stdout: string; stderr: string };

const made: string[] = [];

/** A fresh directory under the OS temp dir; removed by cleanup(). */
export async function tempDir(): Promise<string> {
  const d = await mkdtemp(join(tmpdir(), "t6-"));
  made.push(d);
  return d;
}

export async function cleanup(): Promise<void> {
  await Promise.all(made.splice(0).map((d) => rm(d, { recursive: true, force: true })));
}

/**
 * Runs the built CLI with a clean environment: HOME and PATH are the only inherited values,
 * so no real pairing, harness config or installed tool on this machine can leak in.
 * Async spawn on purpose: a test's Bun.serve must keep answering while the CLI runs.
 */
export async function runCli(
  args: string[],
  opts: { home: string; cwd: string; stdin?: string; env?: Record<string, string>; path?: string },
): Promise<RunResult> {
  const proc = Bun.spawn([process.execPath, DIST, ...args], {
    cwd: opts.cwd,
    env: { HOME: opts.home, PATH: opts.path ?? join(opts.home, "no-bin"), ...opts.env },
    stdin: opts.stdin === undefined ? "ignore" : new TextEncoder().encode(opts.stdin),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { code, stdout, stderr };
}
