/**
 * @file BlogFeaturedImage.tsx
 * @description Featured image upload field for the blog post editor.
 * Supports three modes:
 *   1. Upload a file (compressed with browser-image-compression, max 1 MB / 1920 px)
 *   2. Paste a URL manually into the text input
 *   3. Replace an existing image via the overlay button on the preview
 *
 * Key exports:
 * - `BlogFeaturedImage` — controlled file-upload field with preview and clear button
 *
 * Related modules:
 * - `@/integrations/supabase/client` — storage upload
 * - `browser-image-compression` — client-side compression before upload
 * - `BlogWysiwygEditor` / admin blog post form — parent consumers
 */

import { useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { X, Upload, Loader2, RefreshCw, Link } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toMediaUrl } from '@/lib/storageUrl';
import { useToast } from '@/hooks/use-toast';
import imageCompression from 'browser-image-compression';

/** Props for {@link BlogFeaturedImage}. */
interface BlogFeaturedImageProps {
    /** Current featured image URL, or an empty string when none is set. */
    value: string;
    /** Called with the new public URL after a successful upload, or an empty
     *  string when the current image is cleared. */
    onChange: (url: string) => void;
}

/**
 * Controlled featured-image upload field with inline preview.
 *
 * Workflow:
 * 1. User selects an image file via the hidden file input.
 * 2. The file is compressed with `browser-image-compression` (max 1 MB, max 1920 px).
 * 3. The compressed file is uploaded to the `blog-images` Supabase Storage bucket
 *    under the `covers/` prefix with a timestamp-based unique filename.
 * 4. The resulting public URL is passed to `onChange`.
 *
 * Alternatively the user can paste a URL directly into the text input.
 *
 * @param props - See {@link BlogFeaturedImageProps}.
 */
export function BlogFeaturedImage({ value, onChange }: BlogFeaturedImageProps) {
    const [uploading, setUploading] = useState(false);
    const [urlInput, setUrlInput] = useState('');
    const { toast } = useToast();
    const replaceInputRef = useRef<HTMLInputElement>(null);

    const uploadFile = async (file: File): Promise<void> => {
        // Validate file type
        if (!file.type.startsWith('image/')) {
            toast({ title: 'Invalid file type', description: 'Please upload an image.', variant: 'destructive' });
            return;
        }

        setUploading(true);
        try {
            // Compress image — if compression fails, upload original
            let fileToUpload: File = file;
            try {
                fileToUpload = await imageCompression(file, {
                    maxSizeMB: 1,
                    maxWidthOrHeight: 1920,
                    // NOTE: useWebWorker:false — blob: Workers violate CSP worker-src 'self'
                    useWebWorker: false,
                });
            } catch {
                fileToUpload = file;
            }

            const fileExt = file.name.split('.').pop();
            const fileName = `${Math.random().toString(36).substring(2)}_${Date.now()}.${fileExt}`;
            // Use the same covers/ path as script-inserted images so the
            // Nginx static alias serves them correctly.
            const filePath = `covers/${fileName}`;

            // Convert to ArrayBuffer so the Supabase client sends raw binary
            // (Content-Type: image/*) instead of multipart/form-data, which
            // the upload proxy can handle directly via express.raw().
            const arrayBuffer = await fileToUpload.arrayBuffer();

            const { error } = await supabase.storage
                .from('blog-images')
                .upload(filePath, arrayBuffer, {
                    contentType: fileToUpload.type || 'image/png',
                    upsert: true,
                });

            if (error) throw error;

            const { data: { publicUrl } } = supabase.storage
                .from('blog-images')
                .getPublicUrl(filePath);

            onChange(toMediaUrl(publicUrl));
            toast({ title: 'Image uploaded successfully' });
        } catch (error: unknown) {
            const msg = error instanceof Error ? error.message : 'Upload gagal';
            toast({ title: 'Upload failed', description: msg, variant: 'destructive' });
        } finally {
            setUploading(false);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        // Reset so the same file can be re-selected
        e.target.value = '';
        if (file) void uploadFile(file);
    };

    const handleUrlApply = () => {
        const trimmed = urlInput.trim();
        if (!trimmed) return;
        onChange(trimmed);
        setUrlInput('');
    };

    const removeImage = () => {
        onChange('');
    };

    return (
        <div className="space-y-3">
            {value ? (
                <div className="relative aspect-video rounded-lg overflow-hidden border bg-muted">
                    <img
                        src={value}
                        alt="Featured image preview"
                        className="w-full h-full object-cover"
                        onError={(e) => {
                            // Show a broken-image placeholder so the user knows the URL is wrong
                            (e.currentTarget as HTMLImageElement).style.display = 'none';
                        }}
                    />

                    {/* Delete button — top-right */}
                    <Button
                        type="button"
                        variant="destructive"
                        size="icon"
                        className="absolute top-2 right-2 h-8 w-8"
                        onClick={removeImage}
                        disabled={uploading}
                        aria-label="Remove image"
                    >
                        <X className="h-4 w-4" />
                    </Button>

                    {/* Replace button — bottom-center overlay */}
                    <div className="absolute bottom-0 left-0 right-0 flex justify-center pb-3">
                        <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            className="gap-1.5 shadow-md opacity-90 hover:opacity-100"
                            onClick={() => replaceInputRef.current?.click()}
                            disabled={uploading}
                        >
                            {uploading ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                            )}
                            {uploading ? 'Uploading…' : 'Replace image'}
                        </Button>
                    </div>

                    {/* Hidden file input for replace action */}
                    <input
                        ref={replaceInputRef}
                        type="file"
                        className="hidden"
                        accept="image/*"
                        onChange={handleFileChange}
                        aria-label="Replace featured image"
                    />
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center aspect-video rounded-lg border-2 border-dashed border-muted-foreground/25 bg-muted/50 transition-colors hover:bg-muted/80">
                    {uploading ? (
                        <div className="flex flex-col items-center gap-2">
                            <Loader2 className="h-8 w-8 animate-spin text-primary" />
                            <p className="text-xs text-muted-foreground">Uploading...</p>
                        </div>
                    ) : (
                        <label className="flex flex-col items-center gap-2 cursor-pointer w-full h-full justify-center">
                            <div className="p-3 rounded-full bg-background shadow-xs border">
                                <Upload className="h-5 w-5 text-muted-foreground" />
                            </div>
                            <div className="text-center">
                                <p className="text-sm font-medium">Click to upload</p>
                                <p className="text-xs text-muted-foreground mt-1">Recommended size 1200x630px</p>
                            </div>
                            <input
                                type="file"
                                className="hidden"
                                accept="image/*"
                                onChange={handleFileChange}
                                disabled={uploading}
                            />
                        </label>
                    )}
                </div>
            )}

            {/* Manual URL input */}
            <div className="flex gap-2">
                <Input
                    type="url"
                    placeholder="Atau paste URL gambar..."
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleUrlApply(); } }}
                    className="h-8 text-xs"
                />
                <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5 shrink-0"
                    onClick={handleUrlApply}
                    disabled={!urlInput.trim()}
                    aria-label="Apply URL"
                >
                    <Link className="h-3.5 w-3.5" />
                </Button>
            </div>
        </div>
    );
}
