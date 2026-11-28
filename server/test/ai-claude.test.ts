import { afterEach, describe, expect, it } from "bun:test";
import { prodWithPendingSqlite } from "./d1Sqlite";
import {
  API_KEY,
  MESSAGES_URL,
  NOTE,
  callAi,
  lastMessage,
  message,
  sentFormat,
  stubAnthropic,
  usage,
} from "./aiHarness";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

describe("generate-ai-content calls Claude Haiku 5.5", () => {
  it("sends a title request to the Anthropic Messages API and returns the text block", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message("Rapat Mingguan Tim Produk"));

    const res = await callAi(sqlite, { content: NOTE, type: "title" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: "Rapat Mingguan Tim Produk" });
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call.url).toBe(MESSAGES_URL);
    // SDK 1.x sends an API key as a bearer token.
    expect(call.headers.get("authorization")).toBe(`Bearer ${API_KEY}`);
    expect(call.body.model).toBe("claude-haiku-5-5");
    expect(call.body.output_config.effort).toBe("medium");
    expect(call.body).not.toHaveProperty("temperature");
    const last = lastMessage(call);
    expect(last.role).toBe("user");
    expect(last.content).toContain(`<note>\n${NOTE}\n</note>`);
  });

  it("asks for labels with a JSON schema and returns at most 4 as result", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message(JSON.stringify({ labels: ["rapat", " produk ", "", "rilis", "tugas", "jadwal"] })));

    const res = await callAi(sqlite, { content: NOTE, type: "labels" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: ["rapat", "produk", "rilis", "tugas"] });
    const format = sentFormat(calls[0]);
    expect(format.type).toBe("json_schema");
    expect(format.schema.properties.labels.type).toBe("array");
    expect(format.schema.additionalProperties).toBe(false);
  });

  it("treats the client's summarizer type as a summary, counted on the summarizer quota", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message("• Rapat Senin\n• Jadwal rilis\n• Pembagian tugas"));

    const res = await callAi(sqlite, { content: NOTE, type: "summarizer" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: "• Rapat Senin\n• Jadwal rilis\n• Pembagian tugas" });
    expect(lastMessage(calls[0]).content.toLowerCase()).toContain("summar");
    expect(usage(sqlite, "ai_summarizer")).toBe(1);
    expect(usage(sqlite, "ai_writing_assistant")).toBeNull();
  });

  it("sends at most 12,000 characters of the note, whatever the client sends", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message("Catatan Panjang"));
    const longNote = "a".repeat(12000) + "b".repeat(3000);

    const res = await callAi(sqlite, { content: longNote, type: "title" });

    expect(res.status).toBe(200);
    const sent = lastMessage(calls[0]).content;
    expect(sent).toContain(`<note>\n${"a".repeat(12000)}\n</note>`);
    expect(sent).not.toContain("ab");
  });

  it("returns the improved text for the writing assistant", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic(message("Rapat mingguan tim produk pada hari Senin membahas jadwal rilis."));

    const res = await callAi(sqlite, { content: NOTE, type: "writing_assistant" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ result: "Rapat mingguan tim produk pada hari Senin membahas jadwal rilis." });
    expect(usage(sqlite, "ai_writing_assistant")).toBe(1);
  });
});

describe("generate-ai-content answers explicit errors instead of fallbacks", () => {
  it("answers 503 ai_unconfigured without calling out when the key is missing, and refunds the quota", async () => {
    const sqlite = prodWithPendingSqlite();
    const calls = stubAnthropic(message("unused"));

    const res = await callAi(sqlite, { content: NOTE, type: "title" }, { ANTHROPIC_API_KEY: undefined });

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_unconfigured" });
    expect(calls).toHaveLength(0);
    expect(usage(sqlite, "ai_title")).toBe(0);
  });

  it("answers 502 ai_failed when the API rejects the request, and refunds the quota", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic({
      status: 400,
      json: { type: "error", error: { type: "invalid_request_error", message: "bad request" } },
    });

    const res = await callAi(sqlite, { content: NOTE, type: "labels" });

    expect(res.status).toBe(502);
    const body = await res.json();
    expect(body).toEqual({ error: expect.any(String), code: "ai_failed" });
    expect(JSON.stringify(body)).not.toContain("bad request");
    expect(usage(sqlite, "ai_labels")).toBe(0);
  });

  it("answers 502 ai_failed when the model refuses", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic(message("", "refusal"));

    const res = await callAi(sqlite, { content: NOTE, type: "title" });

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_failed" });
    expect(usage(sqlite, "ai_title")).toBe(0);
  });

  it("answers 502 ai_failed when the output was cut off at max_tokens", async () => {
    const sqlite = prodWithPendingSqlite();
    stubAnthropic(message("Rapat Ming", "max_tokens"));

    const res = await callAi(sqlite, { content: NOTE, type: "title" });

    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: expect.any(String), code: "ai_failed" });
  });
});
