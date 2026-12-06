/**
 * @file AttachmentUploader.tsx
 * @description Drag-and-drop / click-to-browse file uploader for forum posts and replies.
 * Uploads accepted files to the `forum-attachments` bucket (`/api/storage`),
 * compresses images to WebP before uploading, and calls the `onAttachmentsChange`
 * callback with the updated attachment list.
 *
 * Exports:
 * - {@link Attachment} – shared type for attachment metadata (also exported for consumers)
 * - {@link AttachmentUploader} – the uploader component (default export)
 *
 * @module components/forum
 */


import { useState, useRef, useCallback } from 'react';
import { Paperclip, X, FileText, Loader2, Upload } from 'lucide-react';
import { api } from '@/api/client';
import { toMediaUrl } from '@/lib/storageUrl';
import { useToast } from '@/hooks/use-toast';
import imageCompression from 'browser-image-compression';

/** Metadata for a single uploaded attachment stored through `/api/storage`. */
export interface Attachment {
  name: string;
  url: string;
  type: string;
  size: number;
}

/** Props for the {@link AttachmentUploader} component. */
interface AttachmentUploaderProps {
  /**
   * Unused: the server now names the stored object. Kept optional only because ReplyEditor and
   * ForumNewThread still pass it; drop it once those call sites stop.
   */
  userId?: string;
  /** Currently attached files, managed by the parent. */
  attachments: Attachment[];
  /** Called with the updated attachment array after every add/remove. */
  onAttachmentsChange: (attachments: Attachment[]) => void;
  /** Maximum number of files allowed. Defaults to `3`. */
  maxFiles?: number;
  /** When `true`, the upload zone and remove buttons are disabled. */
  disabled?: boolean;
}

/** Maximum allowed file size in bytes (5 MB). */
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
/** MIME types accepted by the uploader; must match what the storage endpoint sniffs, or it answers 415. */
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const BUCKET = 'forum-attachments';
const STORAGE_MARKER = `/api/storage/${BUCKET}/`;

/** Recovers the object path from a public URL built by `getPublicUrl` (and `toMediaUrl`). */
const storagePathFromUrl = (url: string): string | null => {
  const at = url.indexOf(STORAGE_MARKER);
  if (at === -1) return null;
  const path = url.slice(at + STORAGE_MARKER.length).split(/[?#]/)[0];
  if (!path || path.split('/').includes('..')) return null;
  return path;
};

/**
 * File uploader with drag-and-drop support for forum attachments.
 *
 * Handles file validation, image compression (to WebP via `browser-image-compression`),
 * and upload to the `forum-attachments` bucket (`/api/storage`).
 * Renders thumbnail previews for uploaded files with a remove button.
 *
 * @param props - {@link AttachmentUploaderProps}
 */
const AttachmentUploader = ({
  attachments,
  onAttachmentsChange,
  maxFiles = 3,
  disabled = false,
}: AttachmentUploaderProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragCounterRef = useRef(0);
  const attachmentsRef = useRef(attachments);
  attachmentsRef.current = attachments;
  const { toast } = useToast();

  const processFiles = useCallback(async (files: File[]) => {
    if (files.length === 0) return;

    if (attachments.length + files.length > maxFiles) {
      toast({
        title: 'Terlalu banyak file',
        description: `Maksimal ${maxFiles} file per posting`,
        variant: 'destructive',
      });
      return;
    }

    setUploading(true);
    const newAttachments: Attachment[] = [];

    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        toast({
          title: 'Tipe file tidak didukung',
          description: `${file.name}: Hanya gambar (JPG, PNG, GIF, WebP) yang diizinkan`,
          variant: 'destructive',
        });
        continue;
      }

      if (file.size > MAX_FILE_SIZE) {
        toast({
          title: 'File terlalu besar',
          description: `${file.name}: Maksimal 5MB per file`,
          variant: 'destructive',
        });
        continue;
      }

      const timestamp = Date.now();
      let fileToUpload = file;
      let path = `${timestamp}_${file.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;

      // Compress images before upload
      if (file.type.startsWith('image/')) {
        try {
          const options = {
            maxSizeMB: 1, // Compress to max 1MB
            maxWidthOrHeight: 1920,
            // NOTE: useWebWorker:false — blob: Workers violate CSP worker-src 'self'
            useWebWorker: false,
            fileType: 'image/webp' as const, // Convert to webp
          };
          const compressedFile = await imageCompression(file, options);
          fileToUpload = new File([compressedFile], file.name.replace(/\.[^/.]+$/, "") + ".webp", {
            type: "image/webp",
          });
          path = `${timestamp}_${fileToUpload.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
        } catch (error) {
          if (import.meta.env.DEV) console.log("Compression error", error);
          // The original still carries EXIF (GPS) and the bucket is public, so never fall back to it.
          toast({
            title: 'Gagal memproses gambar',
            description: `${file.name}: Gambar tidak dapat dikompresi, file dilewati`,
            variant: 'destructive',
          });
          continue;
        }
      }

      const arrayBuffer = await fileToUpload.arrayBuffer();

      try {
        const { data: uploaded, error: uploadError } = await api.storage
          .from('forum-attachments')
          .upload(path, arrayBuffer, {
            contentType: fileToUpload.type || 'application/octet-stream',
            upsert: false,
          });

        if (uploadError) throw uploadError;
        if (!uploaded?.path) throw new Error('Upload response has no path');

        const { data: urlData } = api.storage
          .from('forum-attachments')
          .getPublicUrl(uploaded.path);

        const publicUrl = toMediaUrl(urlData.publicUrl);

        newAttachments.push({
          name: fileToUpload.name,
          url: publicUrl,
          type: fileToUpload.type,
          size: fileToUpload.size,
        });
      } catch (error) {
        if (import.meta.env.DEV) {

          console.log("[ERROR]", 'Upload error:', error);
        }
        toast({
          title: 'Gagal mengunggah',
          description: `${file.name}: Terjadi kesalahan saat mengunggah file`,
          variant: 'destructive',
        });
      }
    }

    if (newAttachments.length > 0) {
      // Read the ref, not the closure: the parent may have removed items during the awaits above.
      onAttachmentsChange([...attachmentsRef.current, ...newAttachments]);
    }
    setUploading(false);
  }, [attachments, maxFiles, onAttachmentsChange, toast]);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await processFiles(files);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current += 1;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current -= 1;
    if (dragCounterRef.current === 0) {
      setIsDragging(false);
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setIsDragging(false);

    if (disabled || uploading || attachments.length >= maxFiles) return;

    const files = Array.from(e.dataTransfer.files);
    await processFiles(files);
  }, [disabled, uploading, attachments.length, maxFiles, processFiles]);

  const handleRemove = (index: number) => {
    const removed = attachments[index];
    const updated = attachments.filter((_, i) => i !== index);
    onAttachmentsChange(updated);

    const path = removed ? storagePathFromUrl(removed.url) : null;
    if (path) {
      void api.storage
        .from(BUCKET)
        .remove([path])
        .catch(() => {
          // Best effort: a leftover object costs storage but must not block editing.
        });
    }
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const isImage = (type: string) => type.startsWith('image/');
  const isDisabled = disabled || uploading || attachments.length >= maxFiles;

  return (
    <div className="space-y-3">
      {/* Drop Zone */}
      <div
        onDragEnter={handleDragEnter}
        onDragLeave={handleDragLeave}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        onClick={() => !isDisabled && fileInputRef.current?.click()}
        className={`
          relative border-2 border-dashed rounded-lg transition-all duration-200 cursor-pointer
          ${isDisabled ? 'opacity-50 cursor-not-allowed' : 'hover:border-primary/50 hover:bg-primary/5'}
          ${isDragging
            ? 'border-primary bg-primary/10 scale-[1.01]'
            : 'border-muted-foreground/25'
          }
        `}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          multiple
          onChange={handleFileSelect}
          disabled={isDisabled}
          className="hidden"
        />

        <div className="flex flex-col items-center justify-center py-4 sm:py-6 px-3 sm:px-4">
          {uploading ? (
            <>
              <Loader2 className="h-6 w-6 sm:h-8 sm:w-8 text-primary animate-spin mb-2" />
              <p className="text-xs sm:text-sm font-medium text-primary">Mengunggah...</p>
            </>
          ) : isDragging ? (
            <>
              <Upload className="h-6 w-6 sm:h-8 sm:w-8 text-primary mb-2 animate-bounce" />
              <p className="text-xs sm:text-sm font-medium text-primary">
                <span className="hidden sm:inline">Lepaskan file di sini!</span>
                <span className="sm:hidden">Lepaskan!</span>
              </p>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2 mb-1">
                <Paperclip className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground" />
                <p className="text-xs sm:text-sm font-medium text-foreground">
                  <span className="hidden sm:inline">Klik atau seret file ke sini</span>
                  <span className="sm:hidden">Ketuk untuk upload</span>
                </p>
              </div>
              <p className="text-[10px] sm:text-xs text-muted-foreground">
                <span className="hidden sm:inline">
                  {attachments.length}/{maxFiles} file · Maks 5MB · JPG, PNG, GIF, WebP
                </span>
                <span className="sm:hidden">
                  {attachments.length}/{maxFiles} · Maks 5MB · Gambar
                </span>
              </p>
            </>
          )}
        </div>

        {isDragging && (
          <div className="absolute inset-0 rounded-lg bg-primary/5 pointer-events-none" />
        )}
      </div>

      {/* Preview Thumbnails */}
      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2 sm:gap-3">
          {attachments.map((att, index) => (
            <div
              key={index}
              className="relative group border rounded-lg overflow-hidden bg-muted/50"
            >
              {isImage(att.type) ? (
                <div className="w-20 h-20 sm:w-24 sm:h-24 relative">
                  <img
                    src={att.url}
                    alt={att.name}
                    className="w-full h-full object-cover"
                    loading="lazy"
                    width={96}
                    height={96}
                  />
                </div>
              ) : (
                <div className="w-20 h-20 sm:w-24 sm:h-24 flex flex-col items-center justify-center p-2">
                  <FileText className="h-6 w-6 sm:h-8 sm:w-8 text-muted-foreground mb-1" />
                  <span className="text-[9px] sm:text-[10px] text-muted-foreground text-center truncate w-full">
                    {att.name}
                  </span>
                </div>
              )}
              <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-[9px] sm:text-[10px] text-white px-1 py-0.5 text-center truncate">
                {formatFileSize(att.size)}
              </div>
              {!disabled && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemove(index);
                  }}
                  className="absolute top-0.5 right-0.5 sm:top-1 sm:right-1 bg-destructive text-destructive-foreground rounded-full p-0.5 opacity-0 group-hover:opacity-100 sm:transition-opacity"
                  style={{ opacity: undefined }}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AttachmentUploader;
