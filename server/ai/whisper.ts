/**
 * Speech to text with Workers AI Whisper (whisper-large-v3-turbo). The audio goes in as one
 * base64 string; the language is left out so Whisper detects Indonesian or English itself.
 * Input and output shapes: https://developers.cloudflare.com/workers-ai/models/whisper-large-v3-turbo/
 * (schema-input.json, schema-output.json).
 */
import { toBase64 } from "../util/base64";

export const WHISPER_MODEL = "@cf/openai/whisper-large-v3-turbo";

/** Largest upload accepted; the recorder stops at 5 minutes, about 1 to 3 MB of Opus. */
export const MAX_AUDIO_BYTES = 10 * 1024 * 1024;

/** Room for the multipart boundary and part headers on top of the file itself. */
export const MULTIPART_OVERHEAD_BYTES = 64 * 1024;

// Unit price on the model page (2026-11-11): $0.000513 per audio minute.
const USD_PER_AUDIO_SECOND = 0.000513 / 60;

// Used only when the reply has no duration. 16 kbit/s is below what MediaRecorder's Opus
// usually writes, so the estimate runs long and the budget errs on the safe side.
const FALLBACK_BYTES_PER_SECOND = 16_000 / 8;

// 256 kbit/s is above any Opus voice bitrate, so bytes / this is a floor on the real length;
// it stops a near-zero reported duration from making a large file almost free.
const MAX_BYTES_PER_SECOND = 32_000;

/** The part of the Workers AI binding this module calls. */
export interface WorkersAi {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

/** A provider answer the user cannot use; its cost is still charged to the budget. */
export class AiRejectedError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly costUsd: number,
  ) {
    super(message);
    this.name = "AiRejectedError";
  }
}

export function whisperCostUsd(durationSeconds: number): number {
  return Math.max(durationSeconds, 0) * USD_PER_AUDIO_SECOND;
}

export async function transcribeWithWhisper(ai: WorkersAi, audio: Uint8Array): Promise<{ text: string; costUsd: number }> {
  const reply = (await ai.run(WHISPER_MODEL, { audio: toBase64(audio) })) as {
    text?: unknown;
    transcription_info?: { duration?: unknown };
  } | null;
  if (typeof reply?.text !== "string") throw new Error("Whisper reply had no text");

  const duration = reply.transcription_info?.duration;
  const seconds =
    typeof duration === "number" && Number.isFinite(duration)
      ? Math.max(duration, audio.byteLength / MAX_BYTES_PER_SECOND)
      : audio.byteLength / FALLBACK_BYTES_PER_SECOND;
  const costUsd = whisperCostUsd(seconds);

  const text = reply.text.trim();
  if (text === "") throw new AiRejectedError(422, "no_speech", "No speech detected in the recording", costUsd);
  return { text, costUsd };
}
