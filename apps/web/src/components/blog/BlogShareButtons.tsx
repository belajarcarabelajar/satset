/**
 * @file BlogShareButtons.tsx
 * @description Social-sharing controls for a blog post.  Provides a
 * "Copy Link" button (Clipboard API) and — where available — a native
 * "Share" button (Web Share API).
 *
 * Key exports:
 * - `BlogShareButtons` — inline share action group
 *
 * Related modules:
 * - Blog post detail page — passes `url` and `title` to this component
 * - `@/hooks/use-toast` — used to display copy-success / copy-failure toasts
 */

import { Button } from '@/components/ui/button';
import { Link2, Share2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

/** Props for {@link BlogShareButtons}. */
interface BlogShareButtonsProps {
  /** Full URL of the blog post to share. */
  url: string;
  /** Title of the blog post, used by the Web Share API. */
  title: string;
}

/**
 * Sharing action buttons for a blog post detail page.
 *
 * Always renders a "Copy Link" button that writes `url` to the clipboard.
 * A "Share" button using the Web Share API is conditionally rendered when
 * `navigator.share` is available (typically on mobile browsers).
 *
 * @param props - See {@link BlogShareButtonsProps}.
 */
export function BlogShareButtons({ url, title }: BlogShareButtonsProps) {
  const { toast } = useToast();

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ title: 'Link copied to clipboard' });
    } catch {
      toast({ title: 'Failed to copy link', variant: 'destructive' });
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title, url });
      } catch {
        // User cancelled share — do nothing
      }
    }
  };

  return (
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" onClick={handleCopyLink}>
        <Link2 className="h-4 w-4 mr-1" />
        Copy Link
      </Button>
      {typeof navigator.share === 'function' && (
        <Button variant="outline" size="sm" onClick={handleNativeShare}>
          <Share2 className="h-4 w-4 mr-1" />
          Share
        </Button>
      )}
    </div>
  );
}
