/**
 * @file AttachmentDisplay.tsx
 * @description Read-only component for rendering forum post attachments.
 * Separates image files (shown as thumbnails with lightbox) from other files
 * (shown as download links). Used inside forum thread and reply views.
 *
 * @module components/forum
 */

import { useState } from 'react';
import { FileText, Download, X } from 'lucide-react';
import { toMediaUrl } from '@/lib/storageUrl';

/** Represents a single file attachment stored through `/api/storage`. */
interface Attachment {
  name: string;
  url: string;
  type: string;
  size: number;
}

/** Props for the {@link AttachmentDisplay} component. */
interface AttachmentDisplayProps {
  /** List of attachments to render. If empty or undefined the component renders nothing. */
  attachments: Attachment[];
}

const isOwnStorageUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.origin === window.location.origin && parsed.pathname.startsWith('/api/storage/');
  } catch {
    return false;
  }
};

const isSafeAttachment = (value: unknown): value is Attachment => {
  if (!value || typeof value !== 'object') return false;
  const a = value as Record<string, unknown>;
  return (
    typeof a.type === 'string' &&
    typeof a.name === 'string' &&
    typeof a.url === 'string' &&
    isOwnStorageUrl(a.url)
  );
};

/**
 * Renders a list of attachments for a forum post or reply.
 *
 * - Image files are displayed as lazy-loaded thumbnails. Clicking one opens a
 *   full-screen lightbox overlay.
 * - Non-image files are rendered as download links with size information.
 *
 * Returns `null` when `attachments` is empty.
 *
 * @param props - {@link AttachmentDisplayProps}
 */
const AttachmentDisplay = ({ attachments }: AttachmentDisplayProps) => {
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Attachments arrive as unvalidated JSON from the post row, so anything
  // malformed or pointing outside our own storage route is dropped.
  const safeAttachments = Array.isArray(attachments)
    ? attachments
        .map((a: unknown) =>
          a && typeof a === 'object' && typeof (a as Attachment).url === 'string'
            ? { ...(a as Attachment), url: toMediaUrl((a as Attachment).url) }
            : a,
        )
        .filter(isSafeAttachment)
    : [];

  if (safeAttachments.length === 0) return null;

  const isImage = (type: string) => type.startsWith('image/');

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const images = safeAttachments.filter(a => isImage(a.type));
  const files = safeAttachments.filter(a => !isImage(a.type));

  return (
    <>
      <div className="space-y-3 mt-4">
        {images.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {images.map((img, index) => (
              <div
                key={index}
                className="relative rounded-lg overflow-hidden border cursor-pointer hover:opacity-90 transition-opacity"
                onClick={() => setLightboxUrl(img.url)}
              >
                <img
                  src={img.url}
                  alt={img.name}
                  className="max-h-64 max-w-full object-contain rounded-lg"
                  loading="lazy"
                  width={800}
                  height={600}
                />
              </div>
            ))}
          </div>
        )}

        {files.length > 0 && (
          <div className="flex flex-col gap-2">
            {files.map((file, index) => (
              <a
                key={index}
                href={file.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-sm text-primary hover:underline bg-muted/50 rounded-lg px-3 py-2 w-fit"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span className="truncate max-w-[200px]">{file.name}</span>
                <span className="text-xs text-muted-foreground">({formatFileSize(file.size)})</span>
                <Download className="h-3 w-3 shrink-0" />
              </a>
            ))}
          </div>
        )}
      </div>

      {lightboxUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setLightboxUrl(null)}
        >
          <button
            className="absolute top-4 right-4 text-white hover:text-white/80"
            onClick={() => setLightboxUrl(null)}
          >
            <X className="h-8 w-8" />
          </button>
          <img
            src={lightboxUrl}
            alt="Preview"
            className="max-h-[90vh] max-w-[90vw] object-contain rounded-lg"
            onClick={(e) => e.stopPropagation()}
            loading="lazy"
            width={1200}
            height={800}
          />
        </div>
      )}
    </>
  );
};

export default AttachmentDisplay;
