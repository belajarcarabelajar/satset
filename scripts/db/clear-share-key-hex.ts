// One-off cleanup for E2EE Fase B: share keys move to the link fragment, so the
// old `shared_notes.key_hex` values must not stay on the server. Links made
// before this change stop working once their key is cleared.
//
// Usage (local SQLite file only):
//   bun scripts/db/clear-share-key-hex.ts --sqlite <file>            dry run, prints how many rows hold a key
//   bun scripts/db/clear-share-key-hex.ts --sqlite <file> --apply    sets key_hex to NULL on those rows
//
// Production: running this against the production D1 is the owner's decision at deploy
// time and is not done by any agent. Export the production D1 to a local SQLite file and
// review the dry run there, then, if approved, call
// `clearShareKeyHex(env.DB, { apply: true })` from a one-off Worker bound to the
// production database (D1Database satisfies DbPort).
import type { DbPort } from "../../server/db/port";

const KEYED = "key_hex IS NOT NULL AND key_hex <> ''";

export async function clearShareKeyHex(db: DbPort, opts: { apply: boolean }): Promise<{ found: number; cleared: number }> {
  const row = await db.prepare(`SELECT COUNT(*) AS cnt FROM shared_notes WHERE ${KEYED}`).first<{ cnt: number }>();
  const found = row?.cnt ?? 0;
  if (!opts.apply || found === 0) return { found, cleared: 0 };
  const res = await db.prepare(`UPDATE shared_notes SET key_hex = NULL WHERE ${KEYED}`).run();
  return { found, cleared: res.meta.changes };
}

const USAGE = "Usage: bun scripts/db/clear-share-key-hex.ts --sqlite <file> [--apply]";

async function main(argv: string[]): Promise<number> {
  if (argv.includes("--help")) {
    console.log(USAGE);
    return 0;
  }
  const at = argv.indexOf("--sqlite");
  const file = at >= 0 ? argv[at + 1] : undefined;
  if (!file) {
    console.error(USAGE);
    return 2;
  }
  const { Database } = await import("bun:sqlite");
  const { d1FromSqlite } = await import("../../server/test/d1Sqlite");
  const sqlite = new Database(file);
  try {
    const apply = argv.includes("--apply");
    const { found, cleared } = await clearShareKeyHex(d1FromSqlite(sqlite), { apply });
    console.log(apply ? `rows with key_hex: ${found}, cleared: ${cleared}` : `rows with key_hex: ${found} (dry run, nothing changed)`);
    return 0;
  } finally {
    sqlite.close();
  }
}

if (import.meta.main) process.exit(await main(process.argv.slice(2)));
