/**
 * OCR of one photo with Claude Haiku 5.5. The image goes in as one base64 block and the
 * model answers JSON `{ text }`; an empty string means the photo has no text. The photo is
 * only held for the request and never stored.
 */
import Anthropic from "@anthropic-ai/sdk";
import { costUsd } from "./budget";
import { AI_MODEL, AiFailedError } from "./claude";

/** The image types the Claude API accepts (vision doc, 2026-11-10). */
export const OCR_MEDIA_TYPES = ["image/jpeg", "image/png", "image/gif", "image/webp"] as const;
export type OcrMediaType = (typeof OCR_MEDIA_TYPES)[number];

/** About 5 MB of image; the browser shrinks photos far below this before upload. */
export const MAX_IMAGE_BASE64_CHARS = 7_000_000;

export const isOcrMediaType = (value: unknown): value is OcrMediaType =>
  typeof value === "string" && (OCR_MEDIA_TYPES as readonly string[]).includes(value);

const INSTRUCTION =
  "Salin semua teks yang terlihat di foto ini persis seperti tertulis, mengikuti urutan baca dan baris barunya. " +
  "Jangan menerjemahkan, meringkas, membetulkan, atau menambah apa pun. Jika foto tidak memuat teks, isi text dengan string kosong.";

const TEXT_SCHEMA = {
  type: "object",
  properties: { text: { type: "string" } },
  required: ["text"],
  additionalProperties: false,
};

// Thinking counts against max_tokens; 8000 leaves room for a dense page of text.
const MAX_TOKENS = 8000;
const TIMEOUT_MS = 60_000;

/** Per-call limits; process-image keeps the defaults (60 s, one retry). */
export interface OcrCallOptions {
  timeoutMs?: number;
  maxRetries?: number;
}

export async function extractTextWithClaude(
  apiKey: string,
  imageBase64: string,
  mediaType: OcrMediaType,
  options: OcrCallOptions = {},
): Promise<{ text: string; costUsd: number }> {
  const client = new Anthropic({ apiKey, maxRetries: options.maxRetries ?? 1, timeout: options.timeoutMs ?? TIMEOUT_MS });
  const response = await client.messages.create({
    model: AI_MODEL,
    max_tokens: MAX_TOKENS,
    output_config: { effort: "medium", format: { type: "json_schema", schema: TEXT_SCHEMA } },
    messages: [
      {
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: imageBase64 } },
          { type: "text", text: INSTRUCTION },
        ],
      },
    ],
  });

  const cost = costUsd(response.usage);
  // A cut-off answer is not valid JSON under the schema, so it fails like a refusal.
  if (response.stop_reason !== "end_turn") {
    throw new AiFailedError(`stop_reason ${response.stop_reason}`, cost);
  }

  const raw = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new AiFailedError("ocr reply is not JSON", cost);
  }
  const text = (parsed as { text?: unknown }).text;
  if (typeof text !== "string") throw new AiFailedError("ocr reply has no text", cost);
  return { text: text.trim(), costUsd: cost };
}
