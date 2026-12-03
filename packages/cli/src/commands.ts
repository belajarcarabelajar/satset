import { spawnSync } from "node:child_process";
import { access, constants, lstat, mkdir, readFile, readlink, realpath, rename, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { PAIR_COMMAND, fingerprint, parsePairing, saveNote, unb64u } from "@satset/core";
import { loadPairing, pairingPath, savePairing } from "@satset/core/node";
import { HARNESSES, OPENCODE_LEGACY_RENDER, opencodeMajor, type RenderResult } from "./harness";

export type Io = {
  out(line: string): void;
  err(line: string): void;
  readStdin(): Promise<string>;
  /** Reads one line from an interactive terminal (used by satset pair when stdin is a TTY). */
  readLine(): Promise<string>;
  stdinIsTTY: boolean;
  env: Record<string, string | undefined>;
  cwd: string;
};

const TITLE_MAX = 120;

export const USAGE = `Usage:
  satset pair -                                  read the pairing string from stdin (paste it, or pipe it in)
  satset pair <pairing>                          same, from an argument (lands in shell history; prefer -)
  satset status                                  show the stored pairing
  satset save [--title t] [--labels a,b] [file]  seal a note (file or stdin) and send it to your inbox
  satset init <harness> [--project]              add the Satset MCP server to a harness config
    harness: ${Object.keys(HARNESSES).join(", ")}`;

class UsageError extends Error {}

function home(io: Io): string {
  return io.env.HOME || homedir();
}

export async function run(argv: string[], io: Io): Promise<number> {
  const [cmd, ...rest] = argv;
  try {
    switch (cmd) {
      case "pair":
        return await pair(rest, io);
      case "status":
        return await status(rest, io);
      case "save":
        return await save(rest, io);
      case "init":
        return await init(rest, io);
      case "help":
      case "--help":
      case "-h":
        io.out(USAGE);
        return 0;
      default:
        throw new UsageError(cmd ? `unknown command: ${cmd}` : "missing command");
    }
  } catch (e) {
    if (e instanceof UsageError) {
      io.err(`satset: ${e.message}`);
      io.err(USAGE);
      return 2;
    }
    throw e;
  }
}

async function readPairingInput(args: string[], io: Io): Promise<string> {
  if (args.length > 1) throw new UsageError("pair takes one pairing string, or - to read it from stdin");
  if (args.length === 1 && args[0] !== "-") return args[0];
  if (io.stdinIsTTY) {
    io.err("Paste the pairing string from the Satset web app, then press Enter:");
    return io.readLine();
  }
  return io.readStdin();
}

async function pair(args: string[], io: Io): Promise<number> {
  const input = (await readPairingInput(args, io)).trim();
  if (input === "") throw new UsageError("no pairing string (run satset pair - and paste or pipe it in)");
  let p;
  try {
    p = parsePairing(input);
  } catch (e) {
    const msg = (e as Error).message;
    io.err(msg === "bad_pairing" ? "satset: bad_pairing (copy the whole pairing string from the web app)" : `satset: ${msg}`);
    return 1;
  }
  const path = pairingPath(io.env);
  await savePairing(p, path);
  io.out(`Paired with ${p.base_url}`);
  io.out(`Fingerprint: ${await fingerprint(unb64u(p.inbox_pub))}`);
  io.out("Check that the web app shows the same fingerprint.");
  return 0;
}

async function status(args: string[], io: Io): Promise<number> {
  if (args.length !== 0) throw new UsageError("status takes no arguments");
  let p;
  try {
    p = await loadPairing(pairingPath(io.env));
  } catch {
    io.err(`satset: bad_pairing (the stored pairing is unreadable; run ${PAIR_COMMAND} again)`);
    return 1;
  }
  if (!p) {
    io.out(`Not paired. Run: ${PAIR_COMMAND}`);
    return 1;
  }
  io.out("Paired: yes");
  io.out(`Base URL: ${p.base_url}`);
  io.out(`API key: …${p.api_key.slice(-4)}`);
  io.out(`Key expires: ${p.expires_at === undefined ? "not recorded" : p.expires_at === null ? "never" : p.expires_at}`);
  io.out(`Fingerprint: ${await fingerprint(unb64u(p.inbox_pub))}`);
  return 0;
}

function parseSaveArgs(args: string[]) {
  let title: string | undefined;
  let labels: string[] = [];
  let file: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--title" || a === "--labels") {
      const v = args[++i];
      if (v === undefined) throw new UsageError(`${a} needs a value`);
      if (a === "--title") title = v;
      else labels = v.split(",").map((l) => l.trim()).filter(Boolean);
    } else if (a.startsWith("--")) {
      throw new UsageError(`unknown option: ${a}`);
    } else if (file === undefined) {
      file = a;
    } else {
      throw new UsageError("save takes at most one file");
    }
  }
  return { title, labels, file };
}

async function save(args: string[], io: Io): Promise<number> {
  const opts = parseSaveArgs(args);
  let content: string;
  if (opts.file !== undefined) {
    try {
      content = await readFile(resolve(io.cwd, opts.file), "utf8");
    } catch (e) {
      io.err(`satset: cannot read ${opts.file}: ${(e as { code?: string }).code ?? "error"}`);
      return 1;
    }
  } else {
    content = await io.readStdin();
  }
  if (content.trim() === "") throw new UsageError("nothing to save (empty input)");

  let p;
  try {
    p = await loadPairing(pairingPath(io.env));
  } catch {
    io.err(`satset: bad_pairing (the stored pairing is unreadable; run ${PAIR_COMMAND} again)`);
    return 1;
  }
  if (!p) {
    io.err(`satset: not_paired (run ${PAIR_COMMAND} first)`);
    return 1;
  }

  const firstLine = content.split("\n").find((l) => l.trim() !== "")?.trim() ?? "";
  const title = (opts.title ?? firstLine).slice(0, TITLE_MAX);
  const source = { client: "cli" as const, harness: io.env.SATSET_HARNESS ?? "cli" };
  let result;
  try {
    result = await saveNote(p, { title, content, labels: opts.labels }, source);
  } catch {
    io.err("satset: network_error (could not reach the Satset server)");
    return 1;
  }
  if (!result.ok) {
    io.err(`satset: ${result.code}`);
    return 1;
  }
  io.out(result.id);
  io.err("Sealed and sent. Open the bell in the Satset web app to import it as a note.");
  return 0;
}

async function writable(path: string): Promise<boolean> {
  try {
    await access(path, constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

/** Nearest existing ancestor must be writable for a new file to be created under it. */
async function creatable(path: string): Promise<boolean> {
  let dir = dirname(path);
  for (;;) {
    try {
      await stat(dir);
      return writable(dir);
    } catch {
      const up = dirname(dir);
      if (up === dir) return false;
      dir = up;
    }
  }
}

async function readIfExists(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (e) {
    if ((e as { code?: string }).code === "ENOENT") return null;
    throw e;
  }
}

async function exists(path: string): Promise<boolean> {
  return (await readIfExists(path).catch(() => "")) !== null;
}

function opencodeVersion(io: Io): number | null {
  const r = spawnSync("opencode", ["--version"], { env: io.env as NodeJS.ProcessEnv, encoding: "utf8", timeout: 10_000 });
  if (r.status !== 0 || typeof r.stdout !== "string") return null;
  return opencodeMajor(r.stdout);
}

function printSnippet(io: Io, path: string, why: string, snippet: string) {
  io.out(`${path}: ${why}. Add this yourself:`);
  io.out("");
  io.out(snippet.trimEnd());
}

async function init(args: string[], io: Io): Promise<number> {
  const project = args.includes("--project");
  const rest = args.filter((a) => a !== "--project");
  if (rest.length !== 1) throw new UsageError("init takes one harness name");
  const name = rest[0];
  const harness = HARNESSES[name];
  if (!harness) throw new UsageError(`unknown harness: ${name}`);

  let path = project ? harness.projectPath(io.cwd) : harness.userPath(home(io));
  let render = harness.render;
  if (name === "opencode") {
    // OpenCode reads opencode.json or opencode.jsonc; edit the one the user already has.
    const jsonc = path.replace(/\.json$/, ".jsonc");
    if (!(await exists(path)) && (await exists(jsonc))) path = jsonc;
    const major = opencodeVersion(io);
    if (major === null) {
      const r = harness.render(null) as { content: string };
      printSnippet(io, path, "could not detect the OpenCode version, so nothing was written (OpenCode 2 shape shown)", r.content);
      return 1;
    }
    if (major < 2) render = OPENCODE_LEGACY_RENDER;
  }

  const existing = await readIfExists(path);
  const result: RenderResult = render(existing);
  if ("snippet" in result) {
    if (result.reason === "exists") {
      printSnippet(io, path, "a satset entry is already there, so nothing was written", result.snippet);
      return 0;
    }
    printSnippet(io, path, `${result.detail ?? "not writable"}, so nothing was written`, result.snippet);
    return 1;
  }
  const canWrite = existing === null ? await creatable(path) : await writable(path);
  if (!canWrite) {
    printSnippet(io, path, "the file is not writable, so nothing was written", (render(null) as { content: string }).content);
    return 1;
  }
  await writeAtomic(path, result.content, existing === null ? null : (await stat(path)).mode & 0o777);
  io.out(`Wrote the satset MCP server to ${path}`);
  io.out(`Restart the harness, then pair this machine if you have not yet: ${PAIR_COMMAND}`);
  return 0;
}

/** A symlinked config (dotfiles repos) is written at its target, so the rename below keeps the link. */
async function linkTarget(path: string): Promise<string> {
  try {
    if (!(await lstat(path)).isSymbolicLink()) return path;
  } catch {
    return path;
  }
  try {
    return await realpath(path);
  } catch {
    return resolve(dirname(path), await readlink(path));
  }
}

/** Temp file plus rename, so a crash never leaves a half-written config; keeps the old file mode. */
async function writeAtomic(linkOrPath: string, content: string, mode: number | null): Promise<void> {
  const path = await linkTarget(linkOrPath);
  await mkdir(dirname(path), { recursive: true });
  const tmp = join(dirname(path), `.${process.pid}.satset.tmp`);
  await writeFile(tmp, content, { mode: mode ?? 0o644 });
  await rename(tmp, path);
}
