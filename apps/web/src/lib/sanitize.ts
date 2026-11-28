/**
 * Centralised DOMPurify configuration for blog content.
 * Both the WYSIWYG editor (paste) and the public viewer (BlogMarkdown)
 * import from here so sanitisation rules are always in sync.
 */
import DOMPurify from 'dompurify';

// ─── Allowed tag / attribute allow-lists ─────────────────────────────────────

const BLOG_ALLOWED_TAGS = [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'a', 'img', 'ul', 'ol', 'li',
    'code', 'pre', 'blockquote', 'em', 'strong', 'u', 's',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    'col', 'colgroup',
    'br', 'hr', 'div', 'span',
    'figure', 'figcaption',
    'iframe',
];

const BLOG_ALLOWED_ATTR = [
    'href', 'src', 'alt', 'title', 'class', 'id',
    'width', 'height',
    // iframe-specific — kept narrow
    'allowfullscreen', 'frameborder', 'allow',
    // table
    'colspan', 'rowspan', 'scope',
    // alignment set by TipTap TextAlign extension
    'data-text-align',
    // NOTE: 'style' is intentionally EXCLUDED to prevent CSS injection.
];

// ─── YouTube domain allow-list ────────────────────────────────────────────────

const YOUTUBE_HOSTS = new Set([
    'www.youtube.com',
    'youtube.com',
    'www.youtube-nocookie.com',
    'youtube-nocookie.com',
]);

/**
 * Returns true only for URLs whose host is whitelisted as a YouTube domain.
 */
export function isYoutubeUrl(url: string): boolean {
    try {
        const parsed = new URL(url);
        return (
            ['http:', 'https:'].includes(parsed.protocol) &&
            YOUTUBE_HOSTS.has(parsed.hostname)
        );
    } catch {
        return false;
    }
}

// ─── DOMPurify hook: strip non-YouTube iframes ───────────────────────────────

/**
 * MUST be called once at app start (or lazily on first use in a browser context).
 * Registers a DOMPurify hook that removes <iframe> elements whose src is not
 * from a whitelisted YouTube domain.
 */
let hooksInstalled = false;
function ensureHooks() {
    if (hooksInstalled || typeof window === 'undefined') return;
    hooksInstalled = true;

    DOMPurify.addHook('afterSanitizeAttributes', (node) => {
        if (node.tagName !== 'IFRAME') return;
        const src = node.getAttribute('src') ?? '';
        if (!isYoutubeUrl(src)) {
            node.parentNode?.removeChild(node);
        }
    });
}

// ─── Public API ───────────────────────────────────────────────────────────────

export interface SanitizeOptions {
    /** Allow iframes (YouTube only). Default: true */
    allowIframe?: boolean;
}

/**
 * Sanitise untrusted HTML for safe insertion into the DOM.
 * - Strips `style` attributes (CSS injection prevention)
 * - Only allows YouTube <iframe> embeds
 */
export function sanitizeHtml(html: string, options: SanitizeOptions = {}): string {
    const { allowIframe = true } = options;
    ensureHooks();

    const tags = allowIframe ? BLOG_ALLOWED_TAGS : BLOG_ALLOWED_TAGS.filter(t => t !== 'iframe');

    return DOMPurify.sanitize(html, {
        ALLOWED_TAGS: tags,
        ALLOWED_ATTR: BLOG_ALLOWED_ATTR,
        ALLOW_DATA_ATTR: false,
    });
}
