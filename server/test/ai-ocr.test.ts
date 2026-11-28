// process-image: OCR of one photo with Claude Haiku 5.5. Only `fetch` (the Anthropic API)
// is stubbed; the real handler, the real SDK and a real SQLite schema run.
import { afterEach, describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { prodWithPendingSqlite } from "./d1Sqlite";
import { USER_ID, callFunction, message, stubAnthropic, usage } from "./aiHarness";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

// A 1x1 PNG.
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
// Clients built with the photo consent send this marker; older cached bundles do not.
const PHOTO = { imageBase64: PNG, mimeType: "image/png", photoConsent: "v1" };

const ocr = (sqlite: Database, body: Record<string, unknown> = PHOTO, env: Record<string, unknown> = {}, userId = USER_ID) =>
  callFunction("process-image", sqlite, body, env, userId);

const currentMonthId = (): string => `ai-cost:${new Date().toISOString().slice(0, 7)}`;

function spentThisMonth(sqlite: Database): number | null {
  const row = sqlite
    .query("SELECT usage_count FROM user_usage WHERE id = ? AND user_id = '__global__'")
    .get(currentMonthId()) as { usage_count: number } | null;
  return row?.usage_count ?? null;
}

interface OcrBody {
  model: string;
  max_tokens: number;
  output_config: { effort?: string; format?: { type: string; schema: { properties: Record<string, { type: string }>; required: string[] } } };
  messages: { role: string; content: { type: string; text?: string; source?: { type: string; media_type: string; data: string } }[] }[];
}

describe("process-image OCR", () => {
  it("sends the photo to Claude Haiku 5.5 and returns the text as extractedText", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message(JSON.stringify({ text: "Belanja: susu, roti" })));

    const res = await ocr(sqlite);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ extractedText: "Belanja: susu, roti" });
    expect(calls).toHaveLength(1);
    const body = calls[0].body as unknown as OcrBody;
    expect(body.model).toBe("claude-haiku-5-5");
    expect(body.max_tokens).toBe(8000);
    expect(body.output_config.effort).toBe("medium");
    expect(body.output_config.format?.type).toBe("json_schema");
    expect(body.output_config.format?.schema.properties.text).toEqual({ type: "string" });
    expect(body.output_config.format?.schema.required).toEqual(["text"]);
    const image = body.messages[0].content.find((block) => block.type === "image");
    expect(image?.source).toEqual({ type: "base64", media_type: "image/png", data: PNG });
  });

  it("counts one ai_ocr use per month and records the spend", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic(message(JSON.stringify({ text: "x" }), "end_turn", { input_tokens: 1_000_000, output_tokens: 1_000_000 }));

    expect((await ocr(sqlite)).status).toBe(200);

    expect(usage(sqlite, "ai_ocr")).toBe(1);
    const row = sqlite.query("SELECT period_type FROM user_usage WHERE user_id = ? AND metric_name = 'ai_ocr'").get(USER_ID) as { period_type: string };
    expect(row.period_type).toBe("monthly");
    expect(spentThisMonth(sqlite)).toBeCloseTo(0.6, 6);
  });

  it("returns an empty extractedText when the photo has no text", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic(message(JSON.stringify({ text: "" })));

    const res = await ocr(sqlite);

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ extractedText: "" });
  });

  it("refuses a request without the photo consent marker (a cached client from before the consent) with 400, before the API or the quota", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message(JSON.stringify({ text: "x" })));

    const res = await ocr(sqlite, { imageBase64: PNG, mimeType: "image/png" });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "consent_required" });
    expect(calls).toHaveLength(0);
    expect(usage(sqlite, "ai_ocr")).toBeNull();
  });

  it("refuses an unsupported media type with 400 before calling the API or counting quota", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message(JSON.stringify({ text: "x" })));

    const res = await ocr(sqlite, { ...PHOTO, mimeType: "image/bmp" });

    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "unsupported_image" });
    expect(calls).toHaveLength(0);
    expect(usage(sqlite, "ai_ocr")).toBeNull();
  });

  it("refuses an image over the size cap with 413 before calling the API or counting quota", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message(JSON.stringify({ text: "x" })));

    const res = await ocr(sqlite, { ...PHOTO, imageBase64: "A".repeat(7_000_004), mimeType: "image/jpeg" });

    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "image_too_large" });
    expect(calls).toHaveLength(0);
    expect(usage(sqlite, "ai_ocr")).toBeNull();
  });

  it("answers 502 ai_failed and gives the quota back when the API fails", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic({ status: 400, json: { type: "error", error: { type: "invalid_request_error", message: "bad image" } } });

    const res = await ocr(sqlite);

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_failed" });
    expect(usage(sqlite, "ai_ocr")).toBe(0);
  });

  it("answers 502 ai_failed when the reply has no text field", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic(message(JSON.stringify({ words: "x" })));

    const res = await ocr(sqlite);

    expect(res.status).toBe(502);
    expect(usage(sqlite, "ai_ocr")).toBe(0);
  });

  it("answers 503 ai_unconfigured without a key and gives the quota back", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message(JSON.stringify({ text: "x" })));

    const res = await ocr(sqlite, PHOTO, { ANTHROPIC_API_KEY: "" });

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_unconfigured" });
    expect(calls).toHaveLength(0);
    expect(usage(sqlite, "ai_ocr")).toBe(0);
  });

  it("answers 503 ai_budget_exhausted once the monthly budget is spent", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message(JSON.stringify({ text: "x" })));
    sqlite.run(
      "INSERT INTO user_usage (id, user_id, metric_name, usage_count, period_type, reset_at, created_at, updated_at) VALUES (?, '__global__', 'ai_cost_usd', 5, 'monthly', '2999-01-01T00:00:00.000Z', NULL, NULL)",
      [currentMonthId()],
    );

    const res = await ocr(sqlite);

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_budget_exhausted" });
    expect(calls).toHaveLength(0);
    expect(usage(sqlite, "ai_ocr")).toBe(0);
  });

  it("stops a free user at 10 photos a month", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic(message(JSON.stringify({ text: "x" })));

    for (let i = 0; i < 10; i++) expect((await ocr(sqlite)).status).toBe(200);
    const res = await ocr(sqlite);

    expect(res.status).toBe(403);
    expect(usage(sqlite, "ai_ocr")).toBe(10);
  });
});
