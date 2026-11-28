import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { supabase } from '@/integrations/supabase/client';
import { AiConsentDialog } from '@/components/ai/AiConsentDialog';
import { securityClaims } from '@/content/securityClaims';

/** Per-device record that the user agreed to send note content to the AI provider. */
export const AI_CONSENT_KEY = 'satset-ai-consent-v1';

const AI_CONSENT_DECLINED_MESSAGE =
    'Fitur AI dibatalkan. Isi catatan tidak dikirim ke penyedia AI karena belum ada persetujuan di perangkat ini.';

/** Per-device record that the user agreed to send photos to the AI provider for OCR; separate from notes. */
export const AI_PHOTO_CONSENT_KEY = 'satset-ai-photo-consent-v1';

const hasConsent = (key: string): boolean => {
    try {
        return localStorage.getItem(key) !== null;
    } catch {
        return false;
    }
};

export const hasAiConsent = (): boolean => hasConsent(AI_CONSENT_KEY);

const pendingConsents = new Map<string, Promise<boolean>>();

/**
 * Shows a consent dialog and resolves with the user's answer, recording a yes under `key`.
 * The dialog mounts itself so no app-level host is needed; concurrent calls for the same
 * key share one dialog.
 */
const askConsent = (key: string, dialog: { title?: string; description?: string }): Promise<boolean> => {
    if (hasConsent(key)) return Promise.resolve(true);
    const pending = pendingConsents.get(key);
    if (pending) return pending;

    const asked = new Promise<boolean>((resolve) => {
        const container = document.createElement('div');
        document.body.appendChild(container);
        const root = createRoot(container);
        let answered = false;

        // The confirm button also closes the dialog, which reports a second, false answer.
        const decide = (agreed: boolean) => {
            if (answered) return;
            answered = true;
            if (agreed) {
                try {
                    localStorage.setItem(key, new Date().toISOString());
                } catch {
                    // Storage unavailable: this call still proceeds, the next one asks again.
                }
            }
            pendingConsents.delete(key);
            resolve(agreed);
            queueMicrotask(() => {
                root.unmount();
                container.remove();
            });
        };

        root.render(createElement(AiConsentDialog, { open: true, onDecision: decide, ...dialog }));
    });

    pendingConsents.set(key, asked);
    return asked;
};

/** Asks once per device before note content is sent to the AI provider. */
export const requestAiConsent = (): Promise<boolean> => askConsent(AI_CONSENT_KEY, {});

/** Asks once per device, separately from notes, before a photo is sent to the AI provider for OCR. */
export const requestAiPhotoConsent = (): Promise<boolean> =>
    askConsent(AI_PHOTO_CONSENT_KEY, {
        title: 'Kirim foto ke penyedia AI?',
        description: securityClaims.limits.aiPhoto,
    });

/**
 * Shared constants and utilities for AI content generation
 * Used by labelGenerator.ts, titleGenerator.ts, summaryGenerator.ts, writingAssistantGenerator.ts
 */

// Minimum content length required for AI processing
export const MIN_CONTENT_LENGTH = 10;

// Maximum content length for AI processing, a cost bound (the server enforces
// the same 12,000 chars in server/ai/claude.ts).
// Partial selection mode (Smart Highlight): 5,000 chars
const MAX_AI_CONTENT_LENGTH_FULL = 12000;
const MAX_AI_CONTENT_LENGTH_PARTIAL = 5000;

/**
 * Options for AI content invocation.
 * Extends the basic invoke call with Smart Highlight metadata.
 */
export interface AIContentOptions {
    /** Whether this is a partial selection (Smart Highlight mode) */
    isPartialSelection?: boolean;
}

/**
 * Truncate content to the maximum length for AI processing.
 * Uses different limits based on whether it's a partial selection.
 */
const truncateForAI = (content: string, isPartial: boolean): string => {
    const maxLength = isPartial ? MAX_AI_CONTENT_LENGTH_PARTIAL : MAX_AI_CONTENT_LENGTH_FULL;
    return content.substring(0, maxLength);
};

export interface AIContentError {
    error: string;
    isLimitExceeded?: boolean;
}

export type AIGenerationType = 'title' | 'labels' | 'summarizer' | 'writing_assistant';

const RATE_LIMITED_MESSAGE =
    'Terlalu banyak permintaan dalam waktu singkat. Tunggu sekitar 10 detik, lalu coba lagi.';
const HTML_ERROR_MESSAGE = 'Kesalahan pada server AI. Coba lagi sebentar lagi.';
const AI_UNCONFIGURED_MESSAGE = 'Fitur AI sedang tidak aktif di server. Coba lagi nanti.';

/** Readable messages for the `code` field of the generate-ai-content error body. */
const AI_CODE_MESSAGES = new Map<string, string>([
    ['ai_unconfigured', AI_UNCONFIGURED_MESSAGE],
    ['ai_failed', 'Layanan AI gagal memproses catatan ini. Coba lagi sebentar lagi.'],
    ['ai_budget_exhausted', 'Kuota AI Satset bulan ini sudah habis. Fitur AI aktif lagi awal bulan depan.'],
]);

/** The `code` of the endpoint's JSON error body, if the text is one. */
const aiErrorCode = (text: string): string | undefined => {
    try {
        const parsed: unknown = JSON.parse(text);
        const code = (parsed as { code?: unknown } | null)?.code;
        return typeof code === 'string' ? code : undefined;
    } catch {
        return undefined;
    }
};

/** The message for a known endpoint error code (from the body field or a raw JSON body), else undefined. */
export const aiCodeMessage = (text: string, code?: string): string | undefined => {
    const known = AI_CODE_MESSAGES.get(code ?? aiErrorCode(text) ?? '');
    if (known) return known;
    if (text.includes('AI service configuration') || text.includes('AI service is not configured')) {
        return AI_UNCONFIGURED_MESSAGE;
    }
    return undefined;
};

// Cloudflare's zone rate limit answers 429 with an HTML block page (error 1015).
const isCloudflareRateLimit = (text: string): boolean =>
    text.includes('Error 1015') || text.includes('You are being rate limited');

const isHtmlPage = (text: string): boolean =>
    text.trim().startsWith('<') || /<html|<!doctype/i.test(text);

/**
 * Invoke the AI content generation edge function.
 *
 * @param content - The content to process (will be truncated based on mode)
 * @param type - The type of generation (title, labels, summarizer, writing_assistant)
 * @param options - Additional options including Smart Highlight metadata
 * @returns The response data or null if error
 */
export const invokeAIContent = async <T>(
    content: string,
    type: 'title' | 'labels' | 'summarizer' | 'writing_assistant',
    options?: AIContentOptions
): Promise<{ result?: T; error?: AIContentError } | null> => {
    if (!hasAiConsent() && !(await requestAiConsent())) {
        return { error: { error: AI_CONSENT_DECLINED_MESSAGE } };
    }

    try {
        const isPartial = options?.isPartialSelection ?? false;
        const truncatedContent = truncateForAI(content, isPartial);

        const { data, error } = await supabase.functions.invoke('generate-ai-content', {
            body: {
                content: truncatedContent,
                type,
                isPartialSelection: isPartial
            }
        });

        if (error) {
            let errorMsg = typeof error === 'string' ? error : (error.message || 'Unknown error');
            if (typeof errorMsg === 'object') {
                try {
                    errorMsg = JSON.stringify(errorMsg);
                } catch {
                    errorMsg = 'Unknown error object';
                }
            }

            if (error?.context?.status === 429 || isCloudflareRateLimit(errorMsg)) {
                return { error: { error: RATE_LIMITED_MESSAGE } };
            }

            const codeMessage = aiCodeMessage(errorMsg);
            if (codeMessage) {
                return { error: { error: codeMessage } };
            }

            if (error?.context?.status === 403 || errorMsg.includes('Usage limit') || errorMsg.includes('Rate limit')) {
                return { error: { error: "Batas penggunaan AI Anda telah tercapai. Silakan upgrade paket Anda.", isLimitExceeded: true } };
            }

            if (errorMsg.includes('either "title" or "labels"')) {
                return { error: { error: "Fitur ini memerlukan pembaruan server. Pastikan Edge Function terbaru sudah di-deploy." } };
            }

            if (import.meta.env.DEV) {
                console.log("[ERROR]", `[aiContentUtils] Failed to generate ${type}:`, error);
            }
            if (isHtmlPage(errorMsg)) {
                return { error: { error: HTML_ERROR_MESSAGE } };
            }
            return { error: { error: `Kesalahan pada server AI: ${errorMsg}` } };
        }

        if (data?.error) {
            const errorMsg = typeof data.error === 'string' ? data.error : JSON.stringify(data.error);

            if (errorMsg.includes('Usage limit') || errorMsg.includes('Rate limit')) {
                return { error: { error: "Batas penggunaan AI Anda telah tercapai. Silakan upgrade paket Anda.", isLimitExceeded: true } };
            }

            if (errorMsg.includes('either "title" or "labels"')) {
                return { error: { error: "Sistem belum diperbarui. Pastikan Edge Function 'generate-ai-content' versi terbaru sudah Anda deploy." } };
            }

            const codeMessage = aiCodeMessage(errorMsg, typeof data.code === 'string' ? data.code : undefined);
            if (codeMessage) {
                return { error: { error: codeMessage } };
            }

            if (isHtmlPage(errorMsg)) {
                return { error: { error: HTML_ERROR_MESSAGE } };
            }

            return { error: { error: errorMsg } };
        }

        return data;
    } catch (error) {
        if (import.meta.env.DEV) {
            console.log("[ERROR]", `[aiContentUtils] Failed to generate ${type}:`, error);
        }
        const errorMsg = error instanceof Error ? error.message : "Kesalahan tidak dikenal";
        return { error: { error: `Gagal terhubung ke layanan AI: ${errorMsg}. Silakan periksa koneksi internet Anda.` } };
    }
};

/**
 * Generic AI content generator with consistent error handling.
 * Each type defines its own fallback value or throws on failure.
 *
 * @param content - The content to process
 * @param type - The generation type
 * @param options - AI invocation options
 * @param onError - Error handler that either throws or returns a fallback value
 */
/**
 * Generic AI content generator with consistent error handling.
 * Handles short content, limit exceeded, and generic errors uniformly.
 * Generators define their own fallback values and error messages.
 *
 * @param content - The content to process
 * @param type - The generation type
 * @param options - AI invocation options
 * @param fallback - Value returned when content is too short or result is empty/invalid
 * @param limitMsg - Error message thrown when AI usage limit is exceeded
 * @param genericMsg - Error message thrown on other AI errors
 */
export async function generateAIContent<T>(
    content: string,
    type: AIGenerationType,
    options: AIContentOptions,
    fallback: T,
    limitMsg: string,
    genericMsg: string
): Promise<T> {
    if (!content || content.length < MIN_CONTENT_LENGTH) {
        return fallback;
    }

    const response = await invokeAIContent<T>(content, type, options);

    if (response?.error) {
        if (response.error.isLimitExceeded) {
            throw new Error(limitMsg);
        }
        throw new Error(response.error.error || genericMsg);
    }

    const data = response?.result;

    if (!data || (typeof data === 'string' && data.trim() === '') || (Array.isArray(data) && data.length === 0)) {
        return fallback;
    }

    return data;
}
