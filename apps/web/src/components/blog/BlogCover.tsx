import { useState } from 'react';
import { toMediaUrl } from '@/lib/storageUrl';
import { cn } from '@/lib/utils';

interface BlogCoverProps {
  cover?: string;
  alt: string;
  /** Classes of the wrapper block, which is dropped with the image when it fails to load. */
  className?: string;
  imgClassName?: string;
  lazy?: boolean;
}

/**
 * Cover image of a post. A cover that fails to load (static previews have no
 * /api/storage) removes its whole block, so no empty frame is left behind.
 */
export function BlogCover({ cover, alt, className, imgClassName, lazy = true }: BlogCoverProps) {
  const [failed, setFailed] = useState(false);
  const src = toMediaUrl(cover);
  if (!src || failed) return null;
  return (
    <div className={cn('overflow-hidden', className)}>
      <img
        src={src}
        alt={alt}
        className={imgClassName}
        loading={lazy ? 'lazy' : undefined}
        onError={() => setFailed(true)}
      />
    </div>
  );
}
