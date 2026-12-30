import { seal, unb64u } from "./envelope";
import type { Pairing } from "./pairing";

export type NotePayload = {
  v: 1;
  title: string;
  content: string;
  labels: string[];
  source: { client: "mcp" | "cli"; harness: string };
  created_at: string;
};

export type InboxResult = { ok: true; id: string } | { ok: false; status: number; code: string };

type NoteInput = { title: string; content: string; labels?: string[] };

export function buildPayload(note: NoteInput, source: NotePayload["source"], now: Date = new Date()): NotePayload {
  return {
    v: 1,
    title: note.title,
    content: note.content,
    labels: note.labels ?? [],
    source: { client: source.client, harness: source.harness },
    created_at: now.toISOString(),
  };
}

/** Parses the unsealed plaintext. Throws Error("bad_payload") unless it is a typed v1 payload. */
export function parsePayload(text: string): NotePayload {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    throw new Error("bad_payload");
  }
  const p = v as Record<string, unknown> | null;
  const src = p?.source as Record<string, unknown> | null | undefined;
  const ok =
    typeof p === "object" &&
    p !== null &&
    p.v === 1 &&
    typeof p.title === "string" &&
    typeof p.content === "string" &&
    Array.isArray(p.labels) &&
    p.labels.every((l) => typeof l === "string") &&
    typeof src === "object" &&
    src !== null &&
    (src.client === "mcp" || src.client === "cli") &&
    typeof src.harness === "string" &&
    typeof p.created_at === "string";
  if (!ok) throw new Error("bad_payload");
  return {
    v: 1,
    title: p.title as string,
    content: p.content as string,
    labels: p.labels as string[],
    source: { client: src.client as "mcp" | "cli", harness: src.harness as string },
    created_at: p.created_at as string,
  };
}

/** Drops trailing slashes. A loop, because /\/+$/ takes quadratic time on a long run of slashes inside the URL. */
function trimTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === "/") end--;
  return url.slice(0, end);
}

/** Seals the note to the pairing's inbox public key and posts it. This is the only request it makes. */
export async function saveNote(
  pairing: Pairing,
  note: NoteInput,
  source: NotePayload["source"],
  fetchImpl: typeof fetch = fetch,
): Promise<InboxResult> {
  const envelope = await seal(JSON.stringify(buildPayload(note, source)), unb64u(pairing.inbox_pub));
  const res = await fetchImpl(trimTrailingSlashes(pairing.base_url) + "/api/agent/inbox", {
    method: "POST",
    headers: { authorization: "Bearer " + pairing.api_key, "content-type": "application/json" },
    body: JSON.stringify({ envelope, inbox_key_id: pairing.inbox_key_id }),
  });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // A non-JSON body falls through to the http_<status> code below.
  }
  const b = (body ?? {}) as Record<string, unknown>;
  if (res.ok && typeof b.id === "string") return { ok: true, id: b.id };
  const code = !res.ok && typeof b.code === "string" && b.code ? b.code : `http_${res.status}`;
  return { ok: false, status: res.status, code };
}
