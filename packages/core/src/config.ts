// Node and Bun only ("@satset/core/node"): the local pairing store written by `satset pair`.
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { assertPairing, type Pairing } from "./pairing";

export function pairingPath(env: Record<string, string | undefined> = process.env): string {
  if (env.SATSET_PAIRING) return env.SATSET_PAIRING;
  return join(env.HOME || homedir(), ".config", "satset", "pairing.json");
}

/** Writes the pairing as JSON with mode 0600; directories it creates get mode 0700. */
export async function savePairing(p: Pairing, path: string = pairingPath()): Promise<void> {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify(assertPairing(p), null, 2) + "\n", { mode: 0o600 });
  // writeFile's mode only applies when the file is created, so an older looser file is tightened here.
  await chmod(path, 0o600);
}

/** Returns null when the file does not exist; throws Error("bad_pairing") when it is malformed. */
export async function loadPairing(path: string = pairingPath()): Promise<Pairing | null> {
  let text: string;
  try {
    text = await readFile(path, "utf8");
  } catch (e) {
    if ((e as { code?: string }).code === "ENOENT") return null;
    throw e;
  }
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error("bad_pairing");
  }
  return assertPairing(value);
}
