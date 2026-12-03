import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { PAIR_COMMAND, fingerprint, saveNote, unb64u, type Pairing } from "@satset/core";
import { loadPairing, pairingPath } from "@satset/core/node";
import { z } from "zod";

export const PAIR_HINT = `run ${PAIR_COMMAND} in a terminal and paste the string.`;
const VERSION = "0.1.1";

type Env = Record<string, string | undefined>;
type Loaded = { pairing: Pairing } | { pairing: null; code: "not_paired" | "bad_pairing" };

async function readPairing(env: Env): Promise<Loaded> {
  try {
    const pairing = await loadPairing(pairingPath(env));
    return pairing ? { pairing } : { pairing: null, code: "not_paired" };
  } catch {
    return { pairing: null, code: "bad_pairing" };
  }
}

const text = (t: string, isError = false): CallToolResult => (isError ? { content: [{ type: "text", text: t }], isError: true } : { content: [{ type: "text", text: t }] });

function unpairedText(code: "not_paired" | "bad_pairing"): string {
  const why = code === "bad_pairing" ? "The local pairing file is unreadable (bad_pairing)." : "Not paired with a Satset inbox (not_paired).";
  return `${why} Create a pairing string in the Satset web app, then ${PAIR_HINT}`;
}

/** Shows the key's prefix and last four characters only; the full key never reaches the agent. */
export function keyPreview(apiKey: string): string {
  return apiKey.slice(0, 14) + "..." + apiKey.slice(-4);
}

export async function saveNoteTool(args: { title: string; content: string; labels?: string[] }, env: Env): Promise<CallToolResult> {
  const loaded = await readPairing(env);
  if (!loaded.pairing) return text(unpairedText(loaded.code), true);
  let result;
  try {
    result = await saveNote(loaded.pairing, args, { client: "mcp", harness: env.SATSET_HARNESS ?? "unknown" });
  } catch {
    return text(`Could not reach the Satset inbox at ${loaded.pairing.base_url} (network_error).`, true);
  }
  if (result.ok) return text(`Saved to your Satset agent inbox (id ${result.id}). Open the bell in the Satset web app to import it as a note.`);
  return text(`The Satset inbox refused the note: ${result.code} (HTTP ${result.status}).`, true);
}

export async function statusTool(env: Env): Promise<CallToolResult> {
  const loaded = await readPairing(env);
  if (!loaded.pairing) return text(`Paired: no. ${unpairedText(loaded.code)}`);
  const p = loaded.pairing;
  const fp = await fingerprint(unb64u(p.inbox_pub));
  return text(
    [
      "Paired: yes",
      `Base URL: ${p.base_url}`,
      `API key: ${keyPreview(p.api_key)}`,
      `Key expires: ${p.expires_at === undefined ? "not recorded" : p.expires_at === null ? "never" : p.expires_at}`,
      `Inbox key fingerprint: ${fp} (must match the one shown in the web app)`,
    ].join("\n"),
  );
}

export function createServer(env: Env = process.env): McpServer {
  const server = new McpServer({ name: "satset", version: VERSION });
  server.registerTool(
    "satset_save_note",
    {
      title: "Save a note to Satset",
      description:
        "Seals a note on this machine and posts it to the user's Satset agent inbox. The server never sees the plaintext. The user opens the bell in the Satset web app to import it as a note. Write-only: there is no tool to read or search notes.",
      inputSchema: {
        title: z.string().describe("Note title"),
        content: z.string().describe("Note body (Markdown or plain text)"),
        labels: z.array(z.string()).optional().describe("Optional labels"),
      },
    },
    (args) => saveNoteTool(args, env),
  );
  server.registerTool(
    "satset_status",
    {
      title: "Satset pairing status",
      description: "Shows whether this machine is paired with a Satset inbox: base URL, API key preview, key expiry and inbox key fingerprint.",
    },
    () => statusTool(env),
  );
  return server;
}
