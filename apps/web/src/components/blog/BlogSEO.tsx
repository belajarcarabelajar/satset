/**
 * @file BlogSEO.tsx
 * @description Head metadata component for blog pages.  Injects `<title>`,
 * meta description, canonical URL, Open Graph, and Twitter Card tags via
 * `react-helmet-async`.  Supports both `website` and `article` OG types.
 *
 * Key exports:
 * - `BlogSEO` — renders `<Helmet>` tags; produces no visible DOM output
 *
 * Constants:
 * - `SITE_NAME` — "Satset Blog" appended to all page titles
 * - `DEFAULT_IMAGE` — fallback social-share image URL
 *
 * Related modules:
 * - `react-helmet-async` — head tag injection
 * - Blog index, category, and post detail pages — consumers
 */

import { Helmet } from 'react-helmet-async';

/** Props for {@link BlogSEO}. */
interface BlogSEOProps {
  /** Page title (without site-name suffix). */
  title: string;
  /** Meta description and OG/Twitter description. */
  description: string;
  /** Social-share image URL; falls back to `DEFAULT_IMAGE` when not provided. */
  image?: string | null;
  /** Canonical URL of the current page. */
  url: string;
  /** OG type; `'article'` activates article-specific meta tags. */
  type?: 'website' | 'article';
  /** ISO 8601 publish date, used for `article:published_time` meta. */
  publishedAt?: string | null;
  /** Author name used for `article:author` meta. */
  author?: string;
}

/** Suffix appended to all blog page `<title>` tags. */
const SITE_NAME = 'Satset Blog';
/** Default social-share image used when no post-specific image is available. */
const DEFAULT_IMAGE = 'https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png';

/**
 * Social crawlers reject relative `og:image` values, but post covers arrive as site-relative
 * paths (e.g. `/api/storage/...` from `toMediaUrl`). Resolve against the page URL; an
 * unparseable page URL leaves the value untouched.
 */
function absoluteUrl(value: string, base: string): string {
  try {
    return new URL(value, base).href;
  } catch {
    return value;
  }
}

/**
 * Injects SEO metadata for blog pages using `react-helmet-async`.
 *
 * Sets `<title>`, `<meta name="description">`, canonical `<link>`, and full
 * Open Graph + Twitter Card tags.  When `type` is `'article'`, also emits
 * `article:published_time` and `article:author` meta tags.
 *
 * @param props - See {@link BlogSEOProps}.
 */
export function BlogSEO({
  title,
  description,
  image,
  url,
  type = 'website',
  publishedAt,
  author,
}: BlogSEOProps) {
  const fullTitle = `${title} — ${SITE_NAME}`;
  const imageUrl = absoluteUrl(image || DEFAULT_IMAGE, url);

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />

      {/* Open Graph */}
      <meta property="og:type" content={type} />
      <meta property="og:url" content={url} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={imageUrl} />
      <meta property="og:site_name" content={SITE_NAME} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:url" content={url} />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={imageUrl} />

      {/* Article-specific */}
      {type === 'article' && publishedAt && (
        <meta property="article:published_time" content={publishedAt} />
      )}
      {type === 'article' && author && (
        <meta property="article:author" content={author} />
      )}
    </Helmet>
  );
}
