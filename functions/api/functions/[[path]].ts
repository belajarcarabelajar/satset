import { getUser, MissingSecretError, misconfigured, tokenIssuedAt, type AuthUser } from "../../../server/auth/jwt";

// How recent a password login must be for delete-account.
const REAUTH_MAX_AGE_S = 5 * 60;
import { AiFailedError, generateWithClaude, normalizeAction } from "../../../server/ai/claude";
import { addSpend, monthlyBudgetUsd, spentThisMonth } from "../../../server/ai/budget";
import { extractTextWithClaude, isOcrMediaType, MAX_IMAGE_BASE64_CHARS, type OcrMediaType } from "../../../server/ai/ocr";
import { AiRejectedError, MAX_AUDIO_BYTES, MULTIPART_OVERHEAD_BYTES, transcribeWithWhisper } from "../../../server/ai/whisper";
import { createCheckout, manageSubscription } from "../../../server/billing/creem";
import { getPlanTier, isCreator, planStatus } from "../../../server/billing/plan";
import { handleCreemWebhook } from "../../../server/billing/creemWebhook";
import {
  handleTelegramUpdate,
  newPairingCode,
  secretMatches,
  telegramApi,
  TELEGRAM_OCR_LIMITS,
  TELEGRAM_WEBHOOK_URL,
  type OcrOutcome,
  type TelegramUpdate,
} from "../../../server/telegram/bot";
import { EmailSendError, inviteEmail, sendEmail } from "../../../server/email/resend";

interface Env {
  DB: D1Database;
  ANTHROPIC_API_KEY?: string;
  /** Workers AI binding ([ai] in wrangler.toml), used by transcribe-audio. */
  AI?: Ai;
  /** Global monthly AI spend cap in USD; missing or invalid means the $5 default. */
  AI_MONTHLY_BUDGET_USD?: string;
  JWT_SECRET?: string;
  CREEM_API_KEY?: string;
  CREEM_API_KEY_TEST?: string;
  CREEM_WEBHOOK_SECRET?: string;
  CREEM_WEBHOOK_SECRET_TEST?: string;
  /** "true" only in the Pages preview environment: checkout uses Creem test mode. */
  CREEM_TEST_MODE?: string;
  TELEGRAM_BOT_TOKEN?: string;
  /** Telegram sends it back in X-Telegram-Bot-Api-Secret-Token; set through setWebhook. */
  TELEGRAM_WEBHOOK_SECRET?: string;
  /** Comma-separated user ids that may manage the webhook, besides the creator. */
  TELEGRAM_WEBHOOK_ADMIN_IDS?: string;
  RESEND_API_KEY?: string;
  /** Account with Team limits, no AI quotas and Telegram admin; unset means no creator. */
  CREATOR_USER_ID?: string;
}

// D1 and body parse messages can quote tables or request content, so only the error name is logged.
function internalError(fnName: string, error: unknown): Response {
  console.log(`[api/functions] ${fnName} failed:`, error instanceof Error ? error.name : typeof error);
  return new Response(JSON.stringify({ error: "Internal error", code: "internal" }), {
    status: 500,
    headers: { "Content-Type": "application/json" }
  });
}

async function incrementUsage(
  db: D1Database,
  userId: string,
  metricName: string,
  periodType: string,
  incrementBy: number,
  limitAmount: number
): Promise<{ success: boolean; usage_count?: number; error?: string }> {
  const now = new Date();
  let resetAt: Date;
  if (periodType === 'daily') {
    resetAt = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  } else if (periodType === 'monthly') {
    resetAt = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  } else {
    resetAt = new Date(now.getFullYear() + 100, now.getMonth(), now.getDate());
  }

  const resetAtStr = resetAt.toISOString();

  try {
    // user_usage has no unique (user_id, metric_name) index, so the row is created only
    // when none exists; INSERT OR IGNORE with a random id added a row on every call.
    await db.prepare(
      "INSERT INTO user_usage (id, user_id, metric_name, usage_count, period_type, reset_at, created_at, updated_at) SELECT ?, ?, ?, 0, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM user_usage WHERE user_id = ? AND metric_name = ?)"
    ).bind(
      crypto.randomUUID(),
      userId,
      metricName,
      periodType,
      resetAtStr,
      now.toISOString(),
      now.toISOString(),
      userId,
      metricName
    ).run();
  } catch {
    // Row might already exist
  }

  const usageRow = await db.prepare(
    "SELECT id, usage_count, reset_at FROM user_usage WHERE user_id = ? AND metric_name = ?"
  ).bind(userId, metricName).first<{ id: string; usage_count: number; reset_at: string }>();

  if (!usageRow) {
    return { success: false, error: "Failed to locate/create usage record" };
  }

  let countBefore = usageRow.usage_count;

  if (new Date(usageRow.reset_at) <= now && periodType !== 'lifetime') {
    // Guarded on the reset_at that was read: of several parallel requests only one starts
    // the new period, so the others cannot wipe uses already counted in it.
    await db.prepare(
      "UPDATE user_usage SET usage_count = 0, period_type = ?, reset_at = ?, updated_at = ? WHERE id = ? AND reset_at = ?"
    ).bind(
      periodType,
      resetAtStr,
      now.toISOString(),
      usageRow.id,
      usageRow.reset_at
    ).run();
    countBefore = 0;
  }

  // The limit is checked inside the UPDATE itself: a count read earlier may be stale when
  // requests run in parallel, and each would then pass a check done in code.
  const unlimited = limitAmount < 0 ? 1 : 0;
  const counted = await db.prepare(
    "UPDATE user_usage SET usage_count = usage_count + ?, updated_at = ? WHERE id = ? AND (? = 1 OR usage_count + ? <= ?)"
  ).bind(
    incrementBy,
    now.toISOString(),
    usageRow.id,
    unlimited,
    incrementBy,
    limitAmount
  ).run();

  if (counted.meta.changes === 0) {
    return { success: false, error: `Rate limit exceeded: ${metricName} has limit of ${limitAmount}` };
  }

  // No caller reads usage_count; under parallel requests it is a lower bound.
  return { success: true, usage_count: countBefore + incrementBy };
}

/** Gives back one unit counted by incrementUsage, never going below zero. */
async function refundUsage(db: D1Database, userId: string, metricName: string): Promise<void> {
  await db.prepare(
    "UPDATE user_usage SET usage_count = MAX(usage_count - 1, 0), updated_at = ? WHERE user_id = ? AND metric_name = ?"
  ).bind(new Date().toISOString(), userId, metricName).run();
}

/**
 * Tables delete-account empties for the user, all keyed by user_id. Kept on purpose:
 * subscriptions (billing records), forum_threads, forum_replies and team_members (shared
 * content, owner decision pending).
 */
const USER_DATA_TABLES = [
  "notes",
  "deleted_notes",
  "shared_notes",
  "note_import_log",
  "ai_cache",
  "api_keys",
  "active_api_keys",
  "user_keys",
  "telegram_inbox",
  "telegram_integrations",
  "agent_inbox",
  "notifications",
  "onboarding_surveys",
  "forum_read_status",
  "forum_xp_tracking",
  "user_achievements",
  "user_stats",
  "user_usage",
] as const;

const jsonResponse = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

interface Quota {
  metric: string;
  period: string;
  /** -1 means unlimited. */
  limit: number;
}

/**
 * Runs one paid AI call for a user: counts a quota unit, refuses when the provider credential
 * (an API key or a binding) is missing or the global monthly budget is spent, records the real
 * cost, and gives the unit back on any failure, so an error never costs the user a use.
 */
async function meteredAi<Credential>(
  env: Env,
  userId: string,
  fnName: string,
  quota: Quota,
  credential: Credential | undefined,
  call: (credential: Credential) => Promise<{ body: unknown; costUsd: number }>,
): Promise<Response> {
  const usageResult = await incrementUsage(env.DB, userId, quota.metric, quota.period, 1, quota.limit);
  if (!usageResult.success) return jsonResponse({ error: usageResult.error }, 403);

  const aiError = async (status: number, error: string, code: string): Promise<Response> => {
    await refundUsage(env.DB, userId, quota.metric);
    return jsonResponse({ error, code }, status);
  };

  if (!credential) {
    return await aiError(503, "AI service is not configured", "ai_unconfigured");
  }

  // Global monthly spend cap: checked before the call, charged with the real cost after it.
  if ((await spentThisMonth(env.DB)) >= monthlyBudgetUsd(env.AI_MONTHLY_BUDGET_USD)) {
    return await aiError(503, "AI monthly budget reached", "ai_budget_exhausted");
  }

  // A failed spend write must not lose the user's answer; it is logged by name only.
  const recordSpend = async (usd: number): Promise<void> => {
    try {
      await addSpend(env.DB, usd);
    } catch (error: unknown) {
      console.log(`[api/functions] ${fnName} spend write failed:`, error instanceof Error ? error.name : typeof error);
    }
  };

  try {
    const { body, costUsd } = await call(credential);
    await recordSpend(costUsd);
    return jsonResponse(body);
  } catch (error: unknown) {
    if (error instanceof AiRejectedError) {
      await recordSpend(error.costUsd);
      return await aiError(error.status, error.message, error.code);
    }
    if (error instanceof AiFailedError) await recordSpend(error.costUsd);
    // Only the error name and status are logged: the message can quote the note or the photo text.
    const status = error instanceof Error && "status" in error ? (error as { status?: unknown }).status : undefined;
    console.log(`[api/functions] ${fnName} AI call failed:`, error instanceof Error ? error.name : typeof error, status ?? "");
    return await aiError(502, "AI provider request failed", "ai_failed");
  }
}

/** The ai_ocr quota shared by process-image and Telegram photos. */
async function ocrQuota(db: D1Database, userId: string, creatorId: string | undefined): Promise<Quota> {
  if (isCreator(userId, creatorId)) return { metric: "ai_ocr", period: "monthly", limit: -1 };
  const planTier = await getPlanTier(db, userId, creatorId);
  return { metric: "ai_ocr", period: "monthly", limit: planTier === "team" ? 1000 : planTier === "pro" ? 100 : 10 };
}

/**
 * A Telegram photo on the process-image meter, with a 20 s timeout and no retry, because the
 * update is processed inside the webhook request.
 */
async function telegramOcr(env: Env, userId: string, imageBase64: string, mediaType: OcrMediaType): Promise<OcrOutcome> {
  const res = await meteredAi(env, userId, "telegram-webhook", await ocrQuota(env.DB, userId, env.CREATOR_USER_ID), env.ANTHROPIC_API_KEY, async (apiKey) => {
    const { text, costUsd } = await extractTextWithClaude(apiKey, imageBase64, mediaType, TELEGRAM_OCR_LIMITS);
    return { body: { text }, costUsd };
  });
  if (res.status === 403) return { ok: false, reason: "quota" };
  if (!res.ok) return { ok: false, reason: "failed" };
  const body = (await res.json()) as { text?: unknown };
  return typeof body.text === "string" ? { ok: true, text: body.text } : { ok: false, reason: "failed" };
}

function isTelegramAdmin(userId: string, adminIds: string | undefined, creatorId: string | undefined): boolean {
  if (isCreator(userId, creatorId)) return true;
  return (adminIds ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .includes(userId);
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathParts = url.pathname.split("/").filter(Boolean); // ["api", "functions", functionName]

  if (pathParts.length < 3) {
    return new Response("Invalid function name", { status: 400 });
  }

  const fnName = pathParts[2];
  let maybeUser: AuthUser | null;
  try {
    maybeUser = await getUser(request, env);
  } catch (error: unknown) {
    if (error instanceof MissingSecretError) return misconfigured();
    throw error;
  }

  if (!maybeUser && fnName !== "telegram-webhook" && fnName !== "creem-webhook") {
    return new Response("Unauthorized", { status: 401 });
  }
  // Every route but the two webhooks returned 401 above without a user, and the webhook
  // handlers never read it; the type checker cannot follow that through fnName.
  const user = maybeUser as AuthUser;

  // 0. telegram-webhook: called by Telegram, authenticated by the secret header only.
  if (fnName === "telegram-webhook") {
    const expected = env.TELEGRAM_WEBHOOK_SECRET;
    if (!expected || !secretMatches(request.headers.get("X-Telegram-Bot-Api-Secret-Token"), expected)) {
      return new Response("Unauthorized", { status: 401 });
    }
    const token = env.TELEGRAM_BOT_TOKEN;
    if (!token) return jsonResponse({ error: "Telegram bot is not configured", code: "telegram_unconfigured" }, 503);
    try {
      const update = (await request.json()) as TelegramUpdate;
      await handleTelegramUpdate(
        {
          db: env.DB,
          token,
          ocrPhoto: (userId, imageBase64, mediaType) => telegramOcr(env, userId, imageBase64, mediaType),
          creatorId: env.CREATOR_USER_ID,
        },
        update,
      );
    } catch (error: unknown) {
      // Answered 200 anyway: the update_id row is written first, so a Telegram retry would be skipped.
      console.log(`[api/functions] ${fnName} failed:`, error instanceof Error ? error.name : typeof error);
    }
    return jsonResponse({ ok: true });
  }

  // 1. generate-ai-content
  if (fnName === "generate-ai-content") {
    try {
      const body = (await request.json()) as { content?: unknown; type?: unknown; action?: unknown } | null;
      const content = body?.content;
      const aiAction = normalizeAction(body?.type ?? body?.action);

      const planTier = await getPlanTier(env.DB, user.id, env.CREATOR_USER_ID);

      let metricName = "ai_writing_assistant";
      let periodType = "monthly";
      let limitAmount = 10;

      if (aiAction === "title") {
        metricName = "ai_title";
        periodType = "daily";
        limitAmount = planTier === "free" ? 10 : 100;
      } else if (aiAction === "labels") {
        metricName = "ai_labels";
        periodType = "daily";
        limitAmount = planTier === "free" ? 10 : 100;
      } else if (aiAction === "summary") {
        metricName = "ai_summarizer";
        periodType = "monthly";
        if (planTier === "team") limitAmount = 1000;
        else if (planTier === "pro") limitAmount = 100;
        else limitAmount = 10;
      } else {
        metricName = "ai_writing_assistant";
        periodType = "monthly";
        if (planTier === "team") limitAmount = 1000;
        else if (planTier === "pro") limitAmount = 100;
        else limitAmount = 10;
      }

      if (isCreator(user.id, env.CREATOR_USER_ID)) limitAmount = -1;

      return await meteredAi(env, user.id, fnName, { metric: metricName, period: periodType, limit: limitAmount }, env.ANTHROPIC_API_KEY, async (apiKey) => {
        const { result, costUsd } = await generateWithClaude(apiKey, aiAction, typeof content === "string" ? content : "");
        return { body: { result }, costUsd };
      });
    } catch (error: unknown) {
      return internalError(fnName, error);
    }
  }

  // 2. process-image (OCR)
  if (fnName === "process-image") {
    try {
      const body = (await request.json()) as { imageBase64?: unknown; mimeType?: unknown; photoConsent?: unknown } | null;
      const imageBase64 = body?.imageBase64;
      const mimeType = body?.mimeType;
      // Only clients built with the per-device photo consent send this marker. A bundle cached
      // by the service worker from before that consent must not send photos to Anthropic.
      if (body?.photoConsent !== "v1") {
        return jsonResponse({ error: "Photo consent required; reload the app", code: "consent_required" }, 400);
      }
      // Checked before the quota, so a bad upload never costs the user a use.
      if (!isOcrMediaType(mimeType) || typeof imageBase64 !== "string" || imageBase64 === "") {
        return jsonResponse({ error: "Unsupported image type", code: "unsupported_image" }, 400);
      }
      if (imageBase64.length > MAX_IMAGE_BASE64_CHARS) {
        return jsonResponse({ error: "Image is too large", code: "image_too_large" }, 413);
      }

      return await meteredAi(env, user.id, fnName, await ocrQuota(env.DB, user.id, env.CREATOR_USER_ID), env.ANTHROPIC_API_KEY, async (apiKey) => {
        const { text, costUsd } = await extractTextWithClaude(apiKey, imageBase64, mimeType);
        return { body: { extractedText: text }, costUsd };
      });
    } catch (error: unknown) {
      return internalError(fnName, error);
    }
  }

  // 3. transcribe-audio
  if (fnName === "transcribe-audio") {
    // Checked before the quota, so a bad upload never costs the user a use. A body that is not
    // multipart makes formData() throw, which is the client's fault, not a server error.
    // formData() buffers the whole body, so a declared oversize body is refused unread; a body
    // without Content-Length is still caught by the size check after parsing.
    const declaredLength = Number(request.headers.get("Content-Length"));
    if (Number.isFinite(declaredLength) && declaredLength > MAX_AUDIO_BYTES + MULTIPART_OVERHEAD_BYTES) {
      return jsonResponse({ error: "Recording is too large", code: "audio_too_large" }, 413);
    }
    let file: FormDataEntryValue | null;
    try {
      file = (await request.formData()).get("file");
    } catch {
      return jsonResponse({ error: "Send the recording as multipart field 'file'", code: "missing_audio" }, 400);
    }
    if (!(file instanceof Blob) || file.size === 0) {
      return jsonResponse({ error: "Send the recording as multipart field 'file'", code: "missing_audio" }, 400);
    }
    if (file.size > MAX_AUDIO_BYTES) {
      return jsonResponse({ error: "Recording is too large", code: "audio_too_large" }, 413);
    }
    const audio: Blob = file;

    try {
      const planTier = await getPlanTier(env.DB, user.id, env.CREATOR_USER_ID);
      let limitAmount = 10;
      if (planTier === "team") limitAmount = 1000;
      else if (planTier === "pro") limitAmount = 100;

      if (isCreator(user.id, env.CREATOR_USER_ID)) limitAmount = -1;

      const quota = { metric: "voice_transcription", period: "monthly", limit: limitAmount };
      return await meteredAi(env, user.id, fnName, quota, env.AI, async (ai) => {
        const { text, costUsd } = await transcribeWithWhisper(ai, new Uint8Array(await audio.arrayBuffer()));
        return { body: { text }, costUsd };
      });
    } catch (error: unknown) {
      return internalError(fnName, error);
    }
  }

  // 4. telegram-setup-webhook
  if (fnName === "telegram-setup-webhook") {
    try {
      const body = (await request.json().catch(() => null)) as { action?: unknown } | null;
      const action = body?.action;
      const isAdmin = isTelegramAdmin(user.id, env.TELEGRAM_WEBHOOK_ADMIN_IDS, env.CREATOR_USER_ID);
      if (action === "check_admin") return jsonResponse({ success: true, is_admin: isAdmin });
      if (!isAdmin) return jsonResponse({ error: "Forbidden", code: "forbidden" }, 403);

      const token = env.TELEGRAM_BOT_TOKEN;
      const secret = env.TELEGRAM_WEBHOOK_SECRET;
      // setWebhook accepts 1-256 characters of A-Z, a-z, 0-9, _ and - as secret_token.
      if (!token || !secret || !/^[A-Za-z0-9_-]{1,256}$/.test(secret)) {
        return jsonResponse({ error: "Telegram bot is not configured", code: "telegram_unconfigured" }, 503);
      }

      if (action === "verify") {
        const info = await telegramApi(token, "getWebhookInfo");
        return jsonResponse(info ? { success: true, webhook: info } : { success: false, error: "Failed to read webhook info" });
      }
      if (action === "setup") {
        const set = await telegramApi(token, "setWebhook", {
          url: TELEGRAM_WEBHOOK_URL,
          secret_token: secret,
          allowed_updates: ["message"],
        });
        if (set === null) return jsonResponse({ success: false, error: "Failed to set up webhook" });
        const info = await telegramApi(token, "getWebhookInfo");
        return jsonResponse({ success: true, webhook: info, message: "Webhook set up" });
      }
      if (action === "delete") {
        const removed = await telegramApi(token, "deleteWebhook");
        return jsonResponse({ success: removed !== null, message: removed !== null ? "Webhook deleted" : "Failed to delete webhook" });
      }
      return jsonResponse({ error: "Invalid action", code: "invalid_action" }, 400);
    } catch (error: unknown) {
      return internalError(fnName, error);
    }
  }

  // plan-status: the caller's tier and creator flags, so the web client needs no creator id.
  if (fnName === "plan-status") {
    try {
      return jsonResponse(await planStatus(env.DB, user.id, env.CREATOR_USER_ID));
    } catch (error: unknown) {
      return internalError(fnName, error);
    }
  }

  // telegram-pairing-code: only the server creates codes, so a client cannot choose one.
  if (fnName === "telegram-pairing-code") {
    try {
      return jsonResponse({ pairing_code: await newPairingCode(env.DB, user.id) });
    } catch (error: unknown) {
      return internalError(fnName, error);
    }
  }

  // 5. creem-checkout / creem-manage / creem-webhook
  if (fnName === "creem-webhook") {
    if (request.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);
    try {
      // The signature covers the exact bytes, so the body is read raw and parsed only after it is verified.
      const result = await handleCreemWebhook(env.DB, env, await request.text(), request.headers.get("creem-signature"));
      return jsonResponse(result.body, result.status);
    } catch (error: unknown) {
      return internalError(fnName, error);
    }
  }

  if (fnName === "creem-checkout" || fnName === "creem-manage") {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }
    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return jsonResponse({ error: "Invalid JSON body" }, 400);
    }
    try {
      const result = fnName === "creem-checkout"
        ? await createCheckout(env.DB, env, user, body as Record<string, unknown>)
        : await manageSubscription(env.DB, env, user.id, body as Record<string, unknown>);
      return jsonResponse(result.body, result.status);
    } catch (error: unknown) {
      return internalError(fnName, error);
    }
  }

  // 6. invite-user
  if (fnName === "invite-user") {
    try {
      const body = (await request.json()) as { email?: unknown } | null;
      const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      // Checked before the quota, so a typo never costs the user a use.
      if (email.length > 255) {
        return jsonResponse({ error: "Email terlalu panjang", code: "email_too_long" }, 400);
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse({ error: "Format email tidak valid", code: "invalid_email" }, 400);
      }
      const callerEmail = typeof user.email === "string" ? user.email.trim().toLowerCase() : "";
      if (email === callerEmail) {
        return jsonResponse({ error: "Anda tidak bisa mengirim undangan ke diri sendiri", code: "self_invite" }, 400);
      }

      const metric = "invite_email";
      const usageResult = await incrementUsage(env.DB, user.id, metric, "daily", 1, 20);
      if (!usageResult.success) return jsonResponse({ error: usageResult.error }, 403);

      // The 409 lookup is counted and not given back, so probing which addresses have an
      // account costs a use like an invite does.
      const existing = await env.DB.prepare("SELECT 1 AS found FROM profiles WHERE lower(trim(email)) = ? LIMIT 1")
        .bind(email)
        .first<{ found: number }>();
      if (existing) {
        return jsonResponse({ error: "Email ini sudah terdaftar sebagai pengguna", code: "already_registered" }, 409);
      }

      if (!env.RESEND_API_KEY) {
        await refundUsage(env.DB, user.id, metric);
        return jsonResponse({ error: "Layanan email belum dikonfigurasi", code: "email_unconfigured" }, 503);
      }

      // Never the display name: it is free text, and this mail goes out from our own domain.
      const inviter = callerEmail || "Seorang pengguna Satset";

      try {
        await sendEmail(env.RESEND_API_KEY, inviteEmail(email, inviter));
      } catch (error: unknown) {
        await refundUsage(env.DB, user.id, metric);
        // Status or error name only: the address and the key must never reach the logs.
        const reason = error instanceof EmailSendError ? error.status : error instanceof Error ? error.name : typeof error;
        console.log(`[api/functions] ${fnName} email failed:`, reason);
        return jsonResponse({ error: "Gagal mengirim undangan. Coba lagi nanti.", code: "email_failed" }, 502);
      }

      return jsonResponse({ success: true, message: `Undangan berhasil dikirim ke ${email}` });
    } catch (error: unknown) {
      return internalError(fnName, error);
    }
  }

  // 7. delete-account
  if (fnName === "delete-account") {
    try {
      const profile = await env.DB.prepare("SELECT email, password_hash FROM profiles WHERE id = ?")
        .bind(user.id)
        .first<{ email: unknown; password_hash: unknown }>();
      if (typeof profile?.password_hash === "string" && profile.password_hash !== "") {
        // A password account must have signed in again just now (ReauthDialog), so an
        // older token, stolen or left on a shared device, cannot delete the account.
        const issuedAt = await tokenIssuedAt(request, env);
        if (issuedAt === null || Math.floor(Date.now() / 1000) - issuedAt > REAUTH_MAX_AGE_S) {
          return jsonResponse({ error: "Masukkan password Anda lagi untuk menghapus akun", code: "reauth_required" }, 403);
        }
      } else {
        // A Google-only account has no password to re-enter; typing the email guards against
        // an accidental click, not against a stolen token.
        const body = (await request.json().catch(() => null)) as { confirmEmail?: unknown } | null;
        const typed = typeof body?.confirmEmail === "string" ? body.confirmEmail.trim().toLowerCase() : "";
        const stored = typeof profile?.email === "string" ? profile.email.trim().toLowerCase() : "";
        if (!typed || typed !== stored) {
          return jsonResponse({ error: "Email konfirmasi tidak cocok dengan email akun", code: "confirm_email_mismatch" }, 400);
        }
      }
      // The profile goes last: when a delete fails halfway the account still exists and the
      // request can be repeated.
      // api_key_rate is keyed by key id, so it goes before the api_keys rows it points at.
      await env.DB.prepare("DELETE FROM api_key_rate WHERE api_key_id IN (SELECT id FROM api_keys WHERE user_id = ?)").bind(user.id).run();
      for (const table of USER_DATA_TABLES) {
        await env.DB.prepare(`DELETE FROM ${table} WHERE user_id = ?`).bind(user.id).run();
      }
      await env.DB.prepare("DELETE FROM profiles WHERE id = ?").bind(user.id).run();
      return new Response(JSON.stringify({ success: true }), {
        headers: { "Content-Type": "application/json" }
      });
    } catch (error: unknown) {
      return internalError(fnName, error);
    }
  }

  return new Response("Unsupported Function", { status: 404 });
};
