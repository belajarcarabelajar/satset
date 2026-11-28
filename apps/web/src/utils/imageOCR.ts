/**
 * Image OCR utilities: validate image files and read their text through the server-side
 * process-image function, which sends the photo to Claude Haiku 5.5 (Anthropic). The photo
 * leaves the device only after the separate per-device photo consent, shrunk to JPEG.
 */
import { supabase } from "@/integrations/supabase/client";
import { getSupabaseFunctionError } from '@/utils/errorUtils';
import { aiCodeMessage, requestAiPhotoConsent } from '@/utils/aiContentUtils';
import { browserCodec, prepareImageForOcr, type ImageCodec } from '@/utils/imagePrep';

const SUPPORTED_IMAGE_TYPES = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "image/bmp",
];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const PHOTO_CONSENT_DECLINED_MESSAGE =
    'Foto tidak dikirim ke penyedia AI karena belum ada persetujuan di perangkat ini.';
const NO_TEXT_MESSAGE = 'Tidak ada teks yang terdeteksi dalam gambar.';
const OCR_QUOTA_MESSAGE = 'Kuota foto ke teks bulan ini sudah habis.';

/** Photo-specific messages for process-image error codes; the rest come from note AI. */
const OCR_CODE_MESSAGES = new Map<string, string>([
    ['ai_failed', 'Layanan AI gagal membaca foto ini. Coba lagi sebentar lagi.'],
    ['unsupported_image', 'Format gambar tidak didukung. Gunakan JPG, PNG, GIF, atau WebP.'],
    ['image_too_large', 'Gambar terlalu besar. Coba foto yang lebih kecil.'],
    ['consent_required', 'Versi aplikasi ini sudah lama. Muat ulang halaman, lalu coba lagi.'],
]);

export function isImageFile(file: File): boolean {
    return SUPPORTED_IMAGE_TYPES.includes(file.type);
}

export function validateImageFile(file: File): string | null {
    if (!SUPPORTED_IMAGE_TYPES.includes(file.type)) {
        return `Format tidak didukung: ${file.type}. Gunakan JPG, PNG, GIF, atau WebP.`;
    }
    if (file.size > MAX_FILE_SIZE) {
        return "File terlalu besar. Maksimum 10MB.";
    }
    return null;
}

/** The client shim puts the response body text in `error.message`. */
const ocrErrorMessage = (text: string): string | undefined => {
    let code: string | undefined;
    let detail = '';
    try {
        const parsed = JSON.parse(text) as { code?: unknown; error?: unknown } | null;
        code = typeof parsed?.code === 'string' ? parsed.code : undefined;
        detail = typeof parsed?.error === 'string' ? parsed.error : '';
    } catch {
        // Not a JSON body.
    }
    if (code && OCR_CODE_MESSAGES.has(code)) return OCR_CODE_MESSAGES.get(code);
    if (detail.startsWith('Rate limit exceeded')) return OCR_QUOTA_MESSAGE;
    return aiCodeMessage(text, code);
};

export async function extractTextFromImage(file: File, codec: ImageCodec = browserCodec): Promise<string> {
    if (!(await requestAiPhotoConsent())) {
        throw new Error(PHOTO_CONSENT_DECLINED_MESSAGE);
    }

    const { base64, mimeType } = await prepareImageForOcr(file, codec);

    const { data, error } = await supabase.functions.invoke("process-image", {
        // The marker tells the server this client asked the photo consent first.
        body: { imageBase64: base64, mimeType, photoConsent: 'v1' },
    });

    if (error) {
        const known = ocrErrorMessage(typeof error.message === 'string' ? error.message : '');
        if (known) throw new Error(known);
        const errorMessage = await getSupabaseFunctionError(error, "Gagal memproses gambar. Silakan coba lagi.");
        throw new Error(errorMessage);
    }

    const text = typeof data?.extractedText === 'string' ? data.extractedText.trim() : '';
    if (!text) {
        throw new Error(NO_TEXT_MESSAGE);
    }

    return text;
}
