import { supabase } from './client';
import { toMediaUrl } from '@/lib/storageUrl';

const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/avif',
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const FIXED_UPLOAD_PREFIXES = new Set(['covers', 'editor-uploads']);

/**
 * Sanitise a filename: strip path-traversal sequences, replace
 * any character that is not alphanumeric, dot, hyphen, or underscore,
 * and truncate to 100 characters.
 */
function sanitiseFilename(name: string): string {
    return name
        .replace(/[/\\]/g, '')          // strip path separators
        .replace(/\.\./g, '')           // strip path traversal
        .replace(/[^\w.-]/g, '_')      // replace unsafe chars
        .slice(0, 100);
}

export const blogApi = {
    /** Upload an image to the blog-images storage bucket. */
    async uploadImage(file: File, postId: string) {
        // ── Client-side validation (defence in depth) ───────────────────
        if (!ALLOWED_MIME_TYPES.has(file.type)) {
            throw new Error(
                `Tipe file tidak didukung: ${file.type}. Hanya JPEG, PNG, WebP, GIF, dan AVIF yang diizinkan.`
            );
        }
        if (file.size > MAX_FILE_SIZE_BYTES) {
            throw new Error(
                `Ukuran file terlalu besar (${(file.size / 1024 / 1024).toFixed(1)} MB). Maksimum 10 MB.`
            );
        }

        const timestamp = Date.now();
        const safePostId = sanitiseFilename(postId);
        const safeFilename = sanitiseFilename(file.name);
        const path = `${safePostId}/${timestamp}-${safeFilename}`;

        // Convert to ArrayBuffer so the Supabase client sends raw binary
        // (Content-Type: image/*) instead of multipart/form-data.
        const arrayBuffer = await file.arrayBuffer();

        const { error } = await supabase.storage
            .from('blog-images')
            .upload(path, arrayBuffer, {
                cacheControl: '31536000',
                upsert: false,
                contentType: file.type,
            });

        if (error) throw error;

        const { data: urlData } = supabase.storage
            .from('blog-images')
            .getPublicUrl(path);

        return toMediaUrl(urlData.publicUrl);
    },

    /** Delete an image from the blog-images storage bucket. */
    async deleteImage(path: string) {
        // Validate path format: must be {prefix}/{filename} where the prefix is a
        // post UUID or one of the fixed upload folders (BlogFeaturedImage writes
        // covers/, BlogWysiwygEditor defaults to editor-uploads/). This prevents
        // callers from supplying an arbitrary path to delete unrelated objects.
        const firstSlash = path.indexOf('/');
        if (firstSlash <= 0) {
            throw new Error('Invalid image path: expected format is {postId}/{filename}');
        }
        const prefix = path.substring(0, firstSlash);
        const rest = path.substring(firstSlash + 1);
        if (rest === '' || rest.split('/').some((segment) => segment === '' || segment === '..')) {
            throw new Error('Invalid image path: filename is missing or contains a traversal segment');
        }
        const uuidPattern = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
        if (!uuidPattern.test(prefix) && !FIXED_UPLOAD_PREFIXES.has(prefix)) {
            throw new Error('Invalid image path: path prefix is not a valid post UUID or upload folder');
        }

        const { error } = await supabase.storage
            .from('blog-images')
            .remove([path]);

        if (error) throw error;
    },
};
