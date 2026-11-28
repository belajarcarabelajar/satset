/**
 * Prepares a photo for OCR: decode it, shrink it so the long edge is at most the
 * model's own maximum (Claude high-resolution tier, 2576 px), paint it on white and
 * re-encode it as JPEG. Every accepted format, BMP included, leaves as JPEG, which
 * the Claude API accepts, and large photos upload far less data.
 */

export const OCR_MAX_EDGE = 2576;
export const OCR_JPEG_QUALITY = 0.9;

const UNREADABLE_IMAGE_MESSAGE = 'Gambar tidak bisa dibaca. Coba foto lain.';

export interface DecodedImage {
    width: number;
    height: number;
    source: CanvasImageSource;
    close?: () => void;
}

/** The pixel work, injectable because jsdom has no canvas. */
export interface ImageCodec {
    decode(file: Blob): Promise<DecodedImage>;
    /** Returns the JPEG as base64 without the data URI prefix. */
    encodeJpeg(image: DecodedImage, width: number, height: number, quality: number): Promise<string>;
}

/** The largest size within `maxEdge` on the long edge that keeps the aspect ratio. */
export function fitWithin(width: number, height: number, maxEdge: number): { width: number; height: number } {
    const longEdge = Math.max(width, height);
    if (longEdge <= maxEdge) return { width, height };
    const scale = maxEdge / longEdge;
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
        reader.onerror = () => reject(reader.error ?? new Error('read failed'));
        reader.readAsDataURL(blob);
    });

export const browserCodec: ImageCodec = {
    async decode(file) {
        const bitmap = await createImageBitmap(file);
        return { width: bitmap.width, height: bitmap.height, source: bitmap, close: () => bitmap.close() };
    },
    async encodeJpeg(image, width, height, quality) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) throw new Error('no 2d context');
        // JPEG has no transparency; white keeps dark text on transparent PNGs readable.
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, width, height);
        context.drawImage(image.source, 0, 0, width, height);
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
        if (!blob) throw new Error('encode failed');
        return await blobToBase64(blob);
    },
};

export async function prepareImageForOcr(
    file: File,
    codec: ImageCodec = browserCodec,
): Promise<{ base64: string; mimeType: 'image/jpeg' }> {
    let image: DecodedImage;
    try {
        image = await codec.decode(file);
    } catch {
        throw new Error(UNREADABLE_IMAGE_MESSAGE);
    }
    try {
        const { width, height } = fitWithin(image.width, image.height, OCR_MAX_EDGE);
        const base64 = await codec.encodeJpeg(image, width, height, OCR_JPEG_QUALITY);
        if (!base64) throw new Error('empty encode');
        return { base64, mimeType: 'image/jpeg' };
    } catch {
        throw new Error(UNREADABLE_IMAGE_MESSAGE);
    } finally {
        image.close?.();
    }
}
