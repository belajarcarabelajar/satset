import type { DbPort } from "../db/port";

export const RESEND_COOLDOWN_MS = 60 * 1000;

// One conditional UPDATE claims the send, so parallel requests cannot both pass the cooldown.
// A failed send gives the claim back, so the user can retry at once. The same stamp limits the
// notice to a verified owner, so signup cannot be used to flood their inbox. Callers never see
// the cooldown: telling "cooldown" from "sent" would show which addresses have a profile.
export async function claimAndSend(db: DbPort, userId: string, send: () => Promise<boolean>): Promise<"sent" | "failed" | "cooldown"> {
  const stamp = await claimSend(db, userId);
  if (!stamp) return "cooldown";
  if (await send()) return "sent";
  await releaseClaim(db, userId, stamp);
  return "failed";
}

/** Takes the cooldown claim; returns its stamp (for releaseClaim), or null while the cooldown runs. */
export async function claimSend(db: DbPort, userId: string): Promise<string | null> {
  const now = Date.now();
  const stamp = new Date(now).toISOString();
  const claimed = await db
    .prepare(
      "UPDATE profiles SET verification_sent_at = ? WHERE id = ? AND (verification_sent_at IS NULL OR verification_sent_at < ?)"
    )
    .bind(stamp, userId, new Date(now - RESEND_COOLDOWN_MS).toISOString())
    .run();
  return claimed.meta?.changes ? stamp : null;
}

export async function releaseClaim(db: DbPort, userId: string, stamp: string): Promise<void> {
  await db.prepare("UPDATE profiles SET verification_sent_at = NULL WHERE id = ? AND verification_sent_at = ?").bind(userId, stamp).run();
}
