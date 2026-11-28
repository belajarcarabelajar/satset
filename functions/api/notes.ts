import { type AuthUser, getUser, MissingSecretError, misconfigured } from "../../server/auth/jwt";
import { NOTE_LIMIT_MESSAGE, overNoteLimit } from "../../server/billing/plan";
import { guardV3Write } from "../../server/policy/e2ee";
import { PolicyError } from "../../server/policy/types";

interface Env {
  DB: D1Database;
  JWT_SECRET?: string;
  /** Account with Team limits and no quotas; unset means no creator. */
  CREATOR_USER_ID?: string;
}

/** Request body of POST and PUT; every field is untrusted. */
interface NoteBody {
  id?: string;
  title?: string;
  content?: string;
  pinned?: boolean;
  labels?: unknown;
  archived?: boolean;
  timestamp?: number;
  encrypted?: boolean;
  encryption_version?: string;
}

/** Same v3 write guard as /api/db; null when the write may go ahead. */
async function v3Refusal(db: D1Database, userId: string, note: { title: unknown; content: unknown }): Promise<Response | null> {
  try {
    await guardV3Write(db, userId, [note]);
    return null;
  } catch (error: unknown) {
    if (!(error instanceof PolicyError)) throw error;
    return new Response(JSON.stringify({ error: error.message, code: error.code }), {
      status: error.status,
      headers: { "Content-Type": "application/json" }
    });
  }
}

// D1 messages name tables and constraints, so only the error name is logged and nothing raw is returned.
function internalError(error: unknown): Response {
  console.log("[api/notes] request failed:", error instanceof Error ? error.name : typeof error);
  return new Response(JSON.stringify({ error: "Internal error", code: "internal" }), {
    status: 500,
    headers: { "Content-Type": "application/json" }
  });
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  let user: AuthUser | null;
  try {
    user = await getUser(request, env);
  } catch (error: unknown) {
    if (error instanceof MissingSecretError) return misconfigured();
    throw error;
  }

  if (!user) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { "Content-Type": "application/json" }
    });
  }

  // GET /api/notes
  if (path === "/api/notes" && request.method === "GET") {
    try {
      const { results } = await env.DB.prepare(
        "SELECT * FROM notes WHERE user_id = ? AND archived = 0 ORDER BY timestamp DESC"
      )
        .bind(user.id)
        .all();

      // Format labels from string to array for frontend
      const formattedResults = results.map((row: Record<string, unknown>) => ({
        ...row,
        pinned: row.pinned === 1,
        archived: row.archived === 1,
        encrypted: row.encrypted === 1,
        labels: typeof row.labels === "string" && row.labels ? JSON.parse(row.labels) : []
      }));

      return new Response(JSON.stringify(formattedResults), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } catch (error: unknown) {
      return internalError(error);
    }
  }

  // POST /api/notes
  if (path === "/api/notes" && request.method === "POST") {
    try {
      const note = (await request.json()) as NoteBody;
      const { id, title, content, pinned, labels, archived, timestamp, encrypted, encryption_version } = note;

      if (!id || !title) {
        return new Response(JSON.stringify({ error: "Missing id or title" }), {
          status: 400,
          headers: { "Content-Type": "application/json" }
        });
      }

      const refused = await v3Refusal(env.DB, user.id, { title, content });
      if (refused) return refused;
      if (await overNoteLimit(env.DB, user.id, 1, env.CREATOR_USER_ID)) {
        return new Response(JSON.stringify({ error: NOTE_LIMIT_MESSAGE, code: "note_limit" }), {
          status: 403,
          headers: { "Content-Type": "application/json" }
        });
      }

      await env.DB.prepare(
        `INSERT INTO notes (id, user_id, title, content, pinned, labels, archived, timestamp, encrypted, encryption_version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')), (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')))`
      )
        .bind(
          id,
          user.id,
          title,
          content || "",
          pinned ? 1 : 0,
          labels ? JSON.stringify(labels) : "[]",
          archived ? 1 : 0,
          timestamp || Date.now(),
          encrypted ? 1 : 0,
          encryption_version || "v1"
        )
        .run();

      return new Response(JSON.stringify({ success: true, note }), {
        status: 201,
        headers: { "Content-Type": "application/json" }
      });
    } catch (error: unknown) {
      return internalError(error);
    }
  }

  // PUT /api/notes
  if (path === "/api/notes" && request.method === "PUT") {
    try {
      const note = (await request.json()) as NoteBody;
      const { id, title, content, pinned, labels, archived, timestamp, encrypted, encryption_version } = note;

      if (!id) {
        return new Response(JSON.stringify({ error: "Missing note id" }), {
          status: 400,
          headers: { "Content-Type": "application/json" }
        });
      }

      // Check ownership
      const existing = await env.DB.prepare("SELECT user_id FROM notes WHERE id = ?")
        .bind(id)
        .first();

      if (!existing || existing.user_id !== user.id) {
        return new Response(JSON.stringify({ error: "Forbidden or not found" }), {
          status: 403,
          headers: { "Content-Type": "application/json" }
        });
      }

      const refused = await v3Refusal(env.DB, user.id, { title, content });
      if (refused) return refused;

      await env.DB.prepare(
        `UPDATE notes
         SET title = ?, content = ?, pinned = ?, labels = ?, archived = ?, timestamp = ?, encrypted = ?, encryption_version = ?, updated_at = (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
         WHERE id = ? AND user_id = ?`
      )
        .bind(
          title,
          content || "",
          pinned ? 1 : 0,
          labels ? JSON.stringify(labels) : "[]",
          archived ? 1 : 0,
          timestamp || Date.now(),
          encrypted ? 1 : 0,
          encryption_version || "v1",
          id,
          user.id
        )
        .run();

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } catch (error: unknown) {
      return internalError(error);
    }
  }

  // DELETE /api/notes
  if (path === "/api/notes" && request.method === "DELETE") {
    try {
      const id = url.searchParams.get("id");
      if (!id) {
        return new Response(JSON.stringify({ error: "Missing note id" }), {
          status: 400,
          headers: { "Content-Type": "application/json" }
        });
      }

      // Check ownership
      const existing = await env.DB.prepare("SELECT user_id FROM notes WHERE id = ?")
        .bind(id)
        .first();

      if (!existing || existing.user_id !== user.id) {
        return new Response(JSON.stringify({ error: "Forbidden or not found" }), {
          status: 403,
          headers: { "Content-Type": "application/json" }
        });
      }

      await env.DB.prepare("DELETE FROM notes WHERE id = ? AND user_id = ?")
        .bind(id, user.id)
        .run();

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" }
      });
    } catch (error: unknown) {
      return internalError(error);
    }
  }

  return new Response("Not Found", { status: 404 });
};
