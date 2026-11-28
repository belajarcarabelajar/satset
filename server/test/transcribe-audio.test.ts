// transcribe-audio: speech to text through Workers AI Whisper. Only the AI binding
// (`env.AI.run`) is stubbed; the real handler and a real SQLite schema run.
import { describe, expect, it } from "bun:test";
import type { Database } from "bun:sqlite";
import { readFileSync } from "node:fs";
import { prodWithPendingSqlite } from "./d1Sqlite";
import { MAX_AUDIO_BYTES } from "../ai/whisper";
import { callMultipart, callRequest, usage } from "./aiHarness";

const METRIC = "voice_transcription";
const MODEL = "@cf/openai/whisper-large-v3-turbo";
const AUDIO = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02, 0x03]);
const AUDIO_BASE64 = "GkXfowECAw==";

interface AiCall {
  model: string;
  input: Record<string, unknown>;
}

type AiReply = { returns: unknown } | { throws: Error };

function stubAi(reply: AiReply): { binding: { run: (model: string, input: Record<string, unknown>) => Promise<unknown> }; calls: AiCall[] } {
  const calls: AiCall[] = [];
  return {
    calls,
    binding: {
      run: async (model, input) => {
        calls.push({ model, input });
        if ("throws" in reply) throw reply.throws;
        return reply.returns;
      },
    },
  };
}

function audioForm(bytes: Uint8Array = AUDIO): FormData {
  const form = new FormData();
  form.append("file", new Blob([bytes], { type: "audio/webm" }), "recording.webm");
  return form;
}

const transcribe = (sqlite: Database, form: FormData | null, env: Record<string, unknown>) =>
  callMultipart("transcribe-audio", sqlite, form, env);

const currentMonthId = (): string => `ai-cost:${new Date().toISOString().slice(0, 7)}`;

function spentThisMonth(sqlite: Database): number | null {
  const row = sqlite
    .query("SELECT usage_count FROM user_usage WHERE id = ? AND user_id = '__global__' AND metric_name = 'ai_cost_usd'")
    .get(currentMonthId()) as { usage_count: number } | null;
  return row?.usage_count ?? null;
}

describe("transcribe-audio", () => {
  it("returns the trimmed Whisper text, sends base64 audio to whisper-large-v3-turbo, and counts one unit", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "  Halo, ini catatan rapat.  ", transcription_info: { duration: 120 } } });

    const res = await transcribe(sqlite, audioForm(), { AI: ai.binding });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: "Halo, ini catatan rapat." });
    expect(ai.calls).toHaveLength(1);
    expect(ai.calls[0].model).toBe(MODEL);
    expect(ai.calls[0].input.audio).toBe(AUDIO_BASE64);
    expect(usage(sqlite, METRIC)).toBe(1);
  });

  it("records $0.000513 per audio minute from transcription_info.duration", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "Halo", transcription_info: { duration: 120 } } });

    await transcribe(sqlite, audioForm(), { AI: ai.binding });

    expect(spentThisMonth(sqlite)).toBeCloseTo(0.001026, 9);
  });

  it("still records some spend when the response has no duration", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "Halo" } });

    await transcribe(sqlite, audioForm(), { AI: ai.binding });

    expect(spentThisMonth(sqlite) ?? 0).toBeGreaterThan(0);
  });

  it("answers 502 ai_failed and gives the unit back when Workers AI throws", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ throws: new Error("InferenceUpstreamError") });

    const res = await transcribe(sqlite, audioForm(), { AI: ai.binding });

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_failed" });
    expect(usage(sqlite, METRIC)).toBe(0);
  });

  it("answers 502 ai_failed and gives the unit back when the reply has no text", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { vtt: "WEBVTT" } });

    const res = await transcribe(sqlite, audioForm(), { AI: ai.binding });

    expect(res.status).toBe(502);
    expect(usage(sqlite, METRIC)).toBe(0);
  });

  it("answers 503 ai_unconfigured and gives the unit back when the AI binding is missing", async () => {
    const sqlite = prodWithPendingSqlite();

    const res = await transcribe(sqlite, audioForm(), {});

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_unconfigured" });
    expect(usage(sqlite, METRIC)).toBe(0);
  });

  it("answers 400 without counting a unit when no file is sent", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "Halo" } });

    const res = await transcribe(sqlite, new FormData(), { AI: ai.binding });

    expect(res.status).toBe(400);
    expect(ai.calls).toHaveLength(0);
    expect(usage(sqlite, METRIC)).toBeNull();
  });

  it("answers 400 without counting a unit when the file is empty", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "Halo" } });

    const res = await transcribe(sqlite, audioForm(new Uint8Array(0)), { AI: ai.binding });

    expect(res.status).toBe(400);
    expect(ai.calls).toHaveLength(0);
    expect(usage(sqlite, METRIC)).toBeNull();
  });

  it("answers 400 without counting a unit when the body is not multipart", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "Halo" } });

    const res = await transcribe(sqlite, null, { AI: ai.binding });

    expect(res.status).toBe(400);
    expect(ai.calls).toHaveLength(0);
    expect(usage(sqlite, METRIC)).toBeNull();
  });

  it("caps uploads at 10 MB", () => {
    expect(MAX_AUDIO_BYTES).toBe(10 * 1024 * 1024);
  });

  it("answers 413 without counting a unit when the file is over 10 MB", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "Halo" } });

    const res = await transcribe(sqlite, audioForm(new Uint8Array(10 * 1024 * 1024 + 1)), { AI: ai.binding });

    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "audio_too_large" });
    expect(ai.calls).toHaveLength(0);
    expect(usage(sqlite, METRIC)).toBeNull();
  });

  it("answers 413 from Content-Length alone, without parsing the body or counting a unit", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "Halo" } });
    let formDataCalls = 0;

    const res = await callRequest(
      "transcribe-audio",
      sqlite,
      (url, token) => {
        const request = new Request(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: audioForm() });
        // Bun recomputes Content-Length for a real body, so the header and the parser are replaced.
        const headers = new Headers(request.headers);
        headers.set("Content-Length", String(80 * 1024 * 1024));
        Object.defineProperty(request, "headers", { value: headers });
        Object.defineProperty(request, "formData", {
          value: async () => {
            formDataCalls += 1;
            throw new Error("formData must not run for an oversized body");
          },
        });
        return request;
      },
      { AI: ai.binding },
    );

    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "audio_too_large" });
    expect(formDataCalls).toBe(0);
    expect(ai.calls).toHaveLength(0);
    expect(usage(sqlite, METRIC)).toBeNull();
  });

  it("bills at least bytes / 32000 seconds when Whisper reports a near-zero duration", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "Halo", transcription_info: { duration: 0.01 } } });

    // 3,200,000 bytes at 32,000 bytes/s is 100 s; 100 s at $0.000513/min is $0.000855.
    await transcribe(sqlite, audioForm(new Uint8Array(3_200_000)), { AI: ai.binding });

    expect(spentThisMonth(sqlite)).toBeCloseTo(0.000855, 9);
  });

  it("answers 422 no_speech and gives the unit back when the transcript is empty", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "   ", transcription_info: { duration: 60 } } });

    const res = await transcribe(sqlite, audioForm(), { AI: ai.binding });

    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "no_speech" });
    expect(usage(sqlite, METRIC)).toBe(0);
    // The audio minute is still billed by Workers AI.
    expect(spentThisMonth(sqlite)).toBeCloseTo(0.000513, 9);
  });

  it("answers 503 ai_budget_exhausted before calling Workers AI once the monthly budget is spent", async () => {
    const sqlite = prodWithPendingSqlite();
    const ai = stubAi({ returns: { text: "Halo" } });
    sqlite.run(
      "INSERT INTO user_usage (id, user_id, metric_name, usage_count, period_type, reset_at, created_at, updated_at) VALUES (?, '__global__', 'ai_cost_usd', 5, 'monthly', '2999-01-01T00:00:00.000Z', NULL, NULL)",
      [currentMonthId()],
    );

    const res = await transcribe(sqlite, audioForm(), { AI: ai.binding });

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_budget_exhausted" });
    expect(ai.calls).toHaveLength(0);
    expect(usage(sqlite, METRIC)).toBe(0);
  });

  it("keeps no mock transcription in the functions handler", () => {
    const source = readFileSync(new URL("../../functions/api/functions/[[path]].ts", import.meta.url), "utf8");
    expect(source.includes("Mock")).toBe(false);
  });
});
