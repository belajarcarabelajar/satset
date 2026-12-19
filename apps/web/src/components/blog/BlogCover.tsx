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
  /**
   * Keep the wrapper (muted) when the cover fails. For wrappers sized before the
   * image loads (aspect-video cards): removing them after paint shifts every card
   * below it, which failed Lighthouse CLS on /blog in CI previews without /api/storage.
   */
  keepFrameOnError?: boolean;
}

/**
 * Cover image of a post. A cover that fails to load (static previews have no
 * /api/storage) removes its whole block, so no empty frame is left behind,
 * unless keepFrameOnError asks to keep the sized frame.
 */
export function BlogCover({
  cover,
  alt,
  className,
  imgClassName,
  lazy = true,
  keepFrameOnError = false,
}: BlogCoverProps) {
  const [failed, setFailed] = useState(false);
  const src = toMediaUrl(cover);
  if (!src || (failed && !keepFrameOnError)) return null;
  if (failed) return <div className={cn('overflow-hidden bg-muted', className)} aria-hidden="true" />;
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
