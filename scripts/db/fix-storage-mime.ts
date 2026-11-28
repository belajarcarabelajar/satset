// One-off repair: storage rows written before uploads were type-checked carry
// content_type application/octet-stream. This finds them, detects the real image
// type from the magic bytes, and with --apply updates content_type and nothing else.
//
// Usage (local SQLite file only):
//   bun scripts/db/fix-storage-mime.ts --sqlite <file>            dry-run, prints "bucket/path<TAB>type"
//   bun scripts/db/fix-storage-mime.ts --sqlite <file> --apply    writes content_type
// Rows whose bytes are not PNG, JPEG, WebP, or GIF print as "unknown" and are never changed.
//
// Production: running this against the production D1 is the owner's decision at deploy
// time and is not done by any agent. The path is to export the production D1 into a
// local SQLite file, run the dry-run above on that copy and review the list, then, if
// approved, call `runFixStorageMime(env.DB, { apply: true, log: console.log })` from a
// one-off Worker bound to the production database (D1Database satisfies DbPort).
import type { DbPort } from "../../server/db/port";
import { decodeStoredContent, detectImageType } from "../../server/storage/handler";

const OCTET_STREAM = "application/octet-stream";

export interface MimeCandidate {
  bucket: string;
  path: string;
  detected: string | null;
}

export async function findMimeCandidates(db: DbPort): Promise<MimeCandidate[]> {
  const { results } = await db
    .prepare("SELECT bucket, path, content FROM storage WHERE content_type = ? ORDER BY bucket, path")
    .bind(OCTET_STREAM)
    .all<{ bucket: string; path: string; content: unknown }>();
  return results.map((row) => ({
    bucket: row.bucket,
    path: row.path,
    detected: detectImageType(decodeStoredContent(row.content)),
  }));
}

export async function runFixStorageMime(
  db: DbPort,
  opts: { apply: boolean; log: (line: string) => void },
): Promise<{ candidates: MimeCandidate[]; updated: number }> {
  const candidates = await findMimeCandidates(db);
  for (const candidate of candidates) {
    opts.log(`${candidate.bucket}/${candidate.path}\t${candidate.detected ?? "unknown"}`);
  }
  let updated = 0;
  if (opts.apply) {
    for (const candidate of candidates) {
      if (!candidate.detected) continue;
      // The content_type guard keeps a second run, or a row changed since the scan, untouched.
      const result = await db
        .prepare("UPDATE storage SET content_type = ? WHERE bucket = ? AND path = ? AND content_type = ?")
        .bind(candidate.detected, candidate.bucket, candidate.path, OCTET_STREAM)
        .run();
      updated += result.meta.changes;
    }
  }
  return { candidates, updated };
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const sqliteIndex = args.indexOf("--sqlite");
  const file = sqliteIndex >= 0 ? args[sqliteIndex + 1] : undefined;
  if (!file) {
    console.error("usage: bun scripts/db/fix-storage-mime.ts --sqlite <file> [--apply]");
    process.exit(2);
  }
  const apply = args.includes("--apply");
  const { Database } = await import("bun:sqlite");
  const { d1FromSqlite } = await import("../../server/test/d1Sqlite");
  const sqlite = new Database(file, { readonly: !apply, create: false });
  try {
    const { candidates, updated } = await runFixStorageMime(d1FromSqlite(sqlite), { apply, log: console.log });
    console.error(apply ? `updated ${updated} of ${candidates.length} rows` : `dry-run: ${candidates.length} rows, nothing written`);
  } finally {
    sqlite.close();
  }
}
