// Gate for lint, which is already red on main: fails only when a (repo-relative
// file, rule) pair has more errors than lint-baseline.json. Warnings are not counted.
// Usage: bun scripts/lint-no-new-errors.ts [--update]
import { readFileSync, writeFileSync } from "node:fs";
import { isAbsolute, join, relative, resolve } from "node:path";

type Counts = Record<string, Record<string, number>>;
interface EslintResult {
  filePath: string;
  messages: { ruleId: string | null; severity: number }[];
}

const ROOT = resolve(import.meta.dir, "..");
const BASELINE_PATH = join(ROOT, "lint-baseline.json");
const COMMAND = ["bun", "x", "eslint", ".", "-f", "json"];
// Parse errors carry no ruleId; keep them countable under a fixed key.
const NO_RULE = "(no-rule)";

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

const proc = Bun.spawnSync(COMMAND, { cwd: ROOT, stdout: "pipe", stderr: "pipe" });
const stdout = proc.stdout.toString();
// eslint exits 1 when it reports errors and 2 when it crashes or is misconfigured.
if (proc.exitCode !== 0 && proc.exitCode !== 1) {
  console.error(`eslint exited ${proc.exitCode}; refusing to pass.`);
  console.error(proc.stderr.toString().slice(0, 4000));
  process.exit(1);
}
let results: EslintResult[];
try {
  results = JSON.parse(stdout) as EslintResult[];
} catch (error: unknown) {
  console.error(`eslint output is not JSON (${error instanceof Error ? error.message : String(error)}); refusing to pass.`);
  console.error(stdout.slice(0, 2000));
  process.exit(1);
}

const current: Counts = {};
for (const result of results) {
  for (const message of result.messages) {
    if (message.severity !== 2) continue;
    const file = toRepoPath(result.filePath);
    const rule = message.ruleId ?? NO_RULE;
    current[file] ??= {};
    current[file][rule] = (current[file][rule] ?? 0) + 1;
  }
}

const currentTotal = total(current);
if (proc.exitCode === 1 && currentTotal === 0) {
  console.error("eslint exited 1 but no error was parsed; refusing to pass.");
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
  for (const rule of new Set([...Object.keys(before), ...Object.keys(now)])) {
    const was = before[rule] ?? 0;
    const is = now[rule] ?? 0;
    if (is > was) regressions.push(`  ${file} ${rule}: ${was} -> ${is}`);
    if (is < was) improvements.push(`  ${file} ${rule}: ${was} -> ${is}`);
  }
}

console.log(`eslint errors: ${currentTotal} now, ${total(baseline.errors)} in baseline.`);
if (improvements.length > 0) {
  console.log(`Fewer errors than the baseline:\n${improvements.join("\n")}`);
  console.log("Run `bun scripts/lint-no-new-errors.ts --update` to lock the improvement in.");
}
if (regressions.length > 0) {
  console.error(`New or increased eslint errors:\n${regressions.join("\n")}`);
  process.exit(1);
}
console.log("No new eslint errors.");
