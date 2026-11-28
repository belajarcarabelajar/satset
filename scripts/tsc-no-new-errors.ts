// Gate for the web typecheck, which is already red on main: fails only when a
// (repo-relative file, TS code) pair has more errors than apps/web/tsc-baseline.json.
// Usage: bun scripts/tsc-no-new-errors.ts [--update]
import { readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";

type Counts = Record<string, Record<string, number>>;

const ROOT = resolve(import.meta.dir, "..");
const BASELINE_PATH = join(ROOT, "apps/web/tsc-baseline.json");
const COMMAND = ["bun", "x", "tsc", "--noEmit", "-p", "apps/web/tsconfig.app.json"];
const ERROR_LINE = /^(.+?)\((\d+),(\d+)\): error (TS\d+):/;

function toRepoPath(file: string): string {
  const absolute = isAbsolute(file) ? file : resolve(ROOT, file);
  return relative(ROOT, absolute).split("\\").join("/");
}

function sortCounts(counts: Counts): Counts {
  const sorted: Counts = {};
  for (const file of Object.keys(counts).sort()) {
    const inner: Record<string, number> = {};
    for (const key of Object.keys(counts[file]).sort()) inner[key] = counts[file][key];
    sorted[file] = inner;
  }
  return sorted;
}

function total(counts: Counts): number {
  return Object.values(counts).reduce(
    (sum, inner) => sum + Object.values(inner).reduce((a, b) => a + b, 0),
    0,
  );
}

// --pretty false keeps one parseable line per error even when stdout is a TTY.
const proc = Bun.spawnSync([...COMMAND, "--pretty", "false"], { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
const output = `${proc.stdout.toString()}\n${proc.stderr.toString()}`;
const current: Counts = {};
for (const line of output.split(/\r?\n/)) {
  const match = ERROR_LINE.exec(line);
  if (!match) continue;
  const file = toRepoPath(match[1]);
  const code = match[4];
  current[file] ??= {};
  current[file][code] = (current[file][code] ?? 0) + 1;
}

const currentTotal = total(current);
if (proc.exitCode !== 0 && currentTotal === 0) {
  console.error(`tsc exited ${proc.exitCode} but no "error TS" line was parsed; refusing to pass.`);
  console.error(output.slice(0, 4000));
  process.exit(1);
}

if (process.argv.includes("--update")) {
  const baseline = { command: COMMAND.join(" "), errors: sortCounts(current), total: currentTotal };
  writeFileSync(BASELINE_PATH, `${JSON.stringify(baseline, null, 2)}\n`);
  console.log(`Wrote ${relative(ROOT, BASELINE_PATH)}: ${currentTotal} errors.`);
  process.exit(0);
}

const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as { errors: Counts; total: number };
const regressions: string[] = [];
const improvements: string[] = [];
for (const file of new Set([...Object.keys(baseline.errors), ...Object.keys(current)])) {
  const before = baseline.errors[file] ?? {};
  const now = current[file] ?? {};
  for (const code of new Set([...Object.keys(before), ...Object.keys(now)])) {
    const was = before[code] ?? 0;
    const is = now[code] ?? 0;
    if (is > was) regressions.push(`  ${file} ${code}: ${was} -> ${is}`);
    if (is < was) improvements.push(`  ${file} ${code}: ${was} -> ${is}`);
  }
}

console.log(`tsc errors: ${currentTotal} now, ${total(baseline.errors)} in baseline.`);
if (improvements.length > 0) {
  console.log(`Fewer errors than the baseline:\n${improvements.join("\n")}`);
  console.log("Run `bun scripts/tsc-no-new-errors.ts --update` to lock the improvement in.");
}
if (regressions.length > 0) {
  console.error(`New or increased tsc errors:\n${regressions.join("\n")}`);
  process.exit(1);
}
console.log("No new tsc errors.");
