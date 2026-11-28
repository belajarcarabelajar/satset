/**
 * @file RichTextEditor.tsx
 * @description WYSIWYG contenteditable rich-text editor for the note editor.
 * Stores and emits content as Markdown while rendering it as sanitised HTML
 * internally. Provides cursor-position preservation, link insertion via
 * {@link FloatingLinkBubble}, and active-format reporting to the toolbar.
 *
 * Security: all HTML is passed through DOMPurify with a strict allowlist;
 * external links are forced to `rel="noopener noreferrer"` via a post-hook.
 *
 * @module components/note-editor
 */
import { useRef, useEffect, useCallback, useState } from 'react';
import DOMPurify from 'dompurify';
import { cn } from '@/lib/utils';
import { markdownToHtml, htmlToMarkdown } from '@/utils/markdownConverter';
import { useIsMobile } from '@/hooks/use-mobile';
import FloatingLinkBubble from './FloatingLinkBubble';

const SANITIZE_CONFIG = {
    ALLOWED_TAGS: ['span', 'b', 'strong', 'i', 'em', 'u', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'br', 'p', 'div', 'a'],
    ALLOWED_ATTR: ['style', 'href', 'target', 'rel'],
    ALLOW_DATA_ATTR: false,
    // SECURITY: Only allow http, https, and mailto. Block javascript:, data:, etc.
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):)/i,
};

// SECURITY: Force secure attributes on external links to prevent Reverse Tabnabbing
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
        const href = node.getAttribute('href');
        if (href && (href.startsWith('http') || href.startsWith('mailto'))) {
            node.setAttribute('target', '_blank');
            node.setAttribute('rel', 'noopener noreferrer');
        }
    }
});

/** Describes the currently active block and inline formatting at the cursor. */
export interface ActiveFormats {
    blockType: string;
    fontSize: string;
    lineHeight: string;
}

/** Props for the {@link RichTextEditor} component. */
interface RichTextEditorProps {
    /** Current note content in Markdown format. */
    content: string;
    /** Called with updated Markdown whenever the editor content changes. */
    onChange: (markdown: string) => void;
    /** Additional CSS class names applied to the editor container. */
    className?: string;
    /** When true applies dark-mode colour tokens to the editor surface. */
    isDarkMode?: boolean;
    /**
     * Called when the cursor position or selection changes with the active
     * formatting state (block type, font size, line height).
     */
    onSelectionChange?: (formats: ActiveFormats) => void;
}

/** Normalize whitespace so echo-cancellation doesn't fail on trivial diffs */
function normalizeMarkdown(md: string): string {
    return md.replace(/[ \t]+$/gm, '').replace(/\r\n/g, '\n').trim();
}

/** Walk text nodes to compute a flat character offset for cursor save */
function saveCursorPosition(el: HTMLElement): number | null {
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return null;
    const range = sel.getRangeAt(0);
    if (!el.contains(range.startContainer)) return null;

    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let offset = 0;
    while (walker.nextNode()) {
        if (walker.currentNode === range.startContainer) {
            return offset + range.startOffset;
        }
        offset += (walker.currentNode.textContent?.length ?? 0);
    }
    return null;
}

/** Restore cursor from a flat character offset */
function restoreCursorPosition(el: HTMLElement, targetOffset: number) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let offset = 0;
    while (walker.nextNode()) {
        const len = walker.currentNode.textContent?.length ?? 0;
        if (offset + len >= targetOffset) {
            const range = document.createRange();
            range.setStart(walker.currentNode, Math.min(targetOffset - offset, len));
            range.collapse(true);
            const sel = window.getSelection();
            sel?.removeAllRanges();
            sel?.addRange(range);
            return;
        }
        offset += len;
    }
}

/** Detect if pasted text contains markdown syntax */
function looksLikeMarkdown(text: string): boolean {
    // Each regex targets a distinct markdown feature so we can auto-convert
    // pasted plain-text markdown into rich text for the editor.
    const patterns = [
        /^#{1,4}\s/m,           // Headings: # H1 through #### H4
        /\*\*\*.+?\*\*\*/,      // Bold+italic: ***text***
        /\*\*.+?\*\*/,          // Bold: **text**
        /\*[^*\n]+\*/,          // Italic: *text*
        /^\s*[-*+]\s/m,         // Unordered lists: - item, * item, + item
        /^\s*\d+\.\s/m,         // Ordered lists: 1. item
        /\[.+?\]\(.+?\)/,       // Links: [label](url)
        /^>\s/m,                // Blockquotes: > text
        /^---$/m,               // Horizontal rules: ---
    ];
    return patterns.some(p => p.test(text));
}

/**
 * RichTextEditor is a WYSIWYG contenteditable editor that stores content as
 * Markdown. Internally it converts Markdown → HTML for display and HTML →
 * Markdown on every change, using DOMPurify to sanitise the HTML before
 * rendering.
 *
 * Key behaviour:
 * - All rendered HTML is sanitised through a strict DOMPurify allowlist.
 * - External links receive `target="_blank" rel="noopener noreferrer"` via a
 *   DOMPurify post-hook to prevent Reverse Tabnabbing.
 * - Cursor position is saved (flat text-node offset) before any programmatic
 *   innerHTML update and restored immediately after to prevent focus jumping.
 * - A `FloatingLinkBubble` is shown above text selections for link insertion
 *   on non-mobile devices.
 * - The `onSelectionChange` callback is fired on `selectionchange` events to
 *   keep the parent toolbar's active-format indicators in sync.
 */
const RichTextEditor = ({ content, onChange, className, isDarkMode, onSelectionChange }: RichTextEditorProps) => {
    const editorRef = useRef<HTMLDivElement>(null);
    const lastEmittedMarkdown = useRef<string | null>(null);
    const lastHtml = useRef<string>('');
    const isComposing = useRef(false);
    const isShiftPressed = useRef(false);
    const isMobile = useIsMobile();

    // ── Track Shift key state for Ctrl+Shift+V (paste as plain text) ──
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Shift') isShiftPressed.current = true;
        };
        const handleKeyUp = (e: KeyboardEvent) => {
            if (e.key === 'Shift') isShiftPressed.current = false;
        };
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, []);

    // ── Parent → Editor sync ──
    useEffect(() => {
        if (
            lastEmittedMarkdown.current !== null &&
            normalizeMarkdown(content) === normalizeMarkdown(lastEmittedMarkdown.current)
        ) {
            return; // Echo of our own change — skip
        }

        const newHtml = markdownToHtml(content);
        if (editorRef.current && newHtml !== lastHtml.current) {
            const savedOffset = saveCursorPosition(editorRef.current);

            try {
                // Refuse to render HTML without sanitization
                if (!DOMPurify || typeof DOMPurify.sanitize !== 'function') {
                    if (import.meta.env.DEV) {
                         
                        console.log("[ERROR]",'[RichTextEditor] DOMPurify not available — refusing to render HTML');
                    }
                    editorRef.current.textContent = content;
                    return;
                }

                const sanitizedHtml = DOMPurify.sanitize(newHtml, SANITIZE_CONFIG);

                editorRef.current.innerHTML = sanitizedHtml;
                lastHtml.current = sanitizedHtml;
                lastEmittedMarkdown.current = content;

                if (savedOffset !== null) {
                    restoreCursorPosition(editorRef.current, savedOffset);
                }
            } catch (error) {
                if (import.meta.env.DEV) {
                     
                    console.log("[ERROR]",'[RichTextEditor] Error rendering Rich Text content:', error);
                }
                // Fallback to safe text if sanitization crashes
                if (editorRef.current) {
                    editorRef.current.textContent = content;
                }
            }
        }
    }, [content]);

    // Auto-focus on mount
    useEffect(() => {
        if (editorRef.current) {
            editorRef.current.focus();
        }
    }, []);

    // ── Editor → Parent sync ──
    const handleInput = useCallback(() => {
        if (!editorRef.current || isComposing.current) return;

        const html = editorRef.current.innerHTML;
        lastHtml.current = html;

        const markdown = htmlToMarkdown(html);
        lastEmittedMarkdown.current = markdown;

        onChange(markdown);
    }, [onChange]);

    // ── Selection & Format Detection ──
    const checkActiveFormats = useCallback(() => {
        if (!onSelectionChange) return;

        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) return;

        // 1. Block Type (Heading / Body)
        let blockType = 'Body';
        let node = selection.anchorNode;
        while (node && node !== editorRef.current) {
            if (node.nodeType === Node.ELEMENT_NODE) {
                const tagName = (node as HTMLElement).tagName.toLowerCase();
                if (['h1', 'h2', 'h3', 'h4', 'h5', 'h6'].includes(tagName)) {
                    blockType = 'Heading ' + tagName.replace('h', '');
                    break;
                }
            }
            node = node.parentNode;
        }

        // 2. Computed Styles (Font Size, Line Height)
        const element = (selection.anchorNode?.nodeType === Node.ELEMENT_NODE
            ? selection.anchorNode
            : selection.anchorNode?.parentElement) as HTMLElement;

        let fontSize = '16px';
        let lineHeight = '1.5';

        if (element && editorRef.current?.contains(element)) {
            const computed = window.getComputedStyle(element);
            fontSize = computed.fontSize;
            lineHeight = computed.lineHeight;

            let currentEl: HTMLElement | null = element;
            while (currentEl && currentEl !== editorRef.current) {
                if (currentEl.style.fontSize) {
                    fontSize = currentEl.style.fontSize;
                }
                if (currentEl.style.lineHeight) {
                    lineHeight = currentEl.style.lineHeight;
                }
                currentEl = currentEl.parentElement;
            }
        }

        onSelectionChange({
            blockType,
            fontSize,
            lineHeight
        });
    }, [onSelectionChange]);

    useEffect(() => {
        const handleSelectionChange = () => checkActiveFormats();
        document.addEventListener('selectionchange', handleSelectionChange);
        return () => document.removeEventListener('selectionchange', handleSelectionChange);
    }, [checkActiveFormats]);

    // ─── Paste Strategy (priority order) ───
    // 0. Ctrl+Shift+V → raw plain text (no conversion)
    // 1. HTML from clipboard (e.g. copied from browser/app) → sanitize & insert
    // 2. Plain text with markdown syntax → convert to rich text
    // 3. Plain text with URLs → auto-linkify bare URLs
    // 4. Plain text fallback → insert as-is
    const handlePaste = useCallback((e: React.ClipboardEvent) => {
        e.preventDefault();
        const text = e.clipboardData.getData('text/plain');

        // Ctrl+Shift+V: paste as raw plain text, skip all conversions
        if (isShiftPressed.current) {
            document.execCommand('insertText', false, text);
            return;
        }

        const html = e.clipboardData.getData('text/html');

        // 1. Rich HTML from another app/website → sanitize and insert
        if (html) {
            const cleanHtml = DOMPurify.sanitize(html, SANITIZE_CONFIG);
            document.execCommand('insertHTML', false, cleanHtml);
            return;
        }

        // 2. Plain text containing markdown → convert to rich text
        if (looksLikeMarkdown(text)) {
            const convertedHtml = markdownToHtml(text);
            const sanitizedHtml = DOMPurify.sanitize(convertedHtml, SANITIZE_CONFIG);
            document.execCommand('insertHTML', false, sanitizedHtml);
            return;
        }

        // 3. Plain text containing URLs → wrap bare URLs in anchor tags
        const urlRegex = /(https?:\/\/[^\s<>"']+)/g;
        if (urlRegex.test(text)) {
            const escapeHtml = (str: string) => {
                return str
                    .replace(/&/g, "&amp;")
                    .replace(/</g, "&lt;")
                    .replace(/>/g, "&gt;")
                    .replace(/"/g, "&quot;")
                    .replace(/'/g, "&#039;")
                    .replace(/\n/g, "<br>");
            };

            let htmlContent = '';
            let lastIndex = 0;
            const globalRegex = /(https?:\/\/[^\s<>"']+)/g;
            let match;

            while ((match = globalRegex.exec(text)) !== null) {
                const before = text.slice(lastIndex, match.index);
                htmlContent += escapeHtml(before);
                const safeUrl = escapeHtml(match[0]);
                htmlContent += `<a href="${safeUrl}" target="_blank" rel="noopener noreferrer">${safeUrl}</a>`;
                lastIndex = globalRegex.lastIndex;
            }
            htmlContent += escapeHtml(text.slice(lastIndex));

            document.execCommand('insertHTML', false, DOMPurify.sanitize(htmlContent, SANITIZE_CONFIG));
        } else {
            // 4. Plain text fallback — insert without any conversion
            document.execCommand('insertText', false, text);
        }
    }, []);

    // ── Inline formatting shortcuts ──
    const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
        // Format shortcuts
        if (e.ctrlKey || e.metaKey) {
            switch (e.key.toLowerCase()) {
                case 'b':
                    e.preventDefault();
                    document.execCommand('bold');
                    checkActiveFormats();
                    break;
                case 'i':
                    e.preventDefault();
                    document.execCommand('italic');
                    checkActiveFormats();
                    break;
                case 'u':
                    e.preventDefault();
                    document.execCommand('underline');
                    checkActiveFormats();
                    break;
                case 'k':
                    e.preventDefault();
                    if (!isMobile) {
                        const url = window.prompt("Enter link URL:");
                        if (url) {
                            document.execCommand('createLink', false, url);
                            checkActiveFormats();
                        }
                    }
                    break;
            }
        }

        // Auto-linkify: detect bare URLs typed by the user and wrap them in
        // anchor tags when Space or Enter is pressed after the URL.
        if (e.key === ' ' || e.key === 'Enter') {
            const selection = window.getSelection();
            if (selection && selection.rangeCount > 0 && selection.isCollapsed) {
                const anchorNode = selection.anchorNode;
                const anchorOffset = selection.anchorOffset;

                if (anchorNode && anchorNode.nodeType === Node.TEXT_NODE && anchorNode.textContent) {
                    const textBefore = anchorNode.textContent.slice(0, anchorOffset);
                    const match = textBefore.match(/(https?:\/\/[^\s]+)$/);

                    if (match) {
                        const url = match[1];
                        const start = anchorOffset - url.length;
                        const end = anchorOffset;

                        const range = document.createRange();
                        range.setStart(anchorNode, start);
                        range.setEnd(anchorNode, end);
                        selection.removeAllRanges();
                        selection.addRange(range);

                        document.execCommand('createLink', false, url);

                        selection.collapseToEnd();

                        const focusNode = selection.focusNode;
                        if (focusNode && focusNode.parentElement?.tagName === 'A') {
                            const anchorEl = focusNode.parentElement;
                            const spaceNode = document.createTextNode(' ');
                            if (anchorEl.parentNode) {
                                anchorEl.parentNode.insertBefore(spaceNode, anchorEl.nextSibling);

                                const newRange = document.createRange();
                                newRange.setStart(spaceNode, 1);
                                newRange.setEnd(spaceNode, 1);
                                selection.removeAllRanges();
                                selection.addRange(newRange);
                            }
                        }

                        e.preventDefault();

                        if (e.key === ' ') {
                            document.execCommand('insertText', false, ' ');
                        } else {
                            document.execCommand('insertParagraph');
                        }
                    }
                }
            }
        }

        // Double Enter to exit Block (Heading/List)
        if (e.key === 'Enter') {
            const selection = window.getSelection();
            if (selection && selection.rangeCount > 0 && selection.isCollapsed) {
                let node = selection.anchorNode;
                while (node && node !== editorRef.current) {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        const el = node as HTMLElement;
                        if (['LI', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6'].includes(el.tagName)) {
                            const textContent = el.textContent || '';
                            if (textContent.trim() === '') {
                                e.preventDefault();
                                if (el.tagName === 'LI') {
                                    document.execCommand('outdent');
                                } else {
                                    document.execCommand('formatBlock', false, 'P');
                                }
                                checkActiveFormats();
                                return;
                            }
                            break;
                        }
                    }
                    node = node.parentNode;
                }
            }
        }
    }, [checkActiveFormats, isMobile]);

    // ─── Click Handler (Ctrl+Click to open) ───
    const handleClick = useCallback((e: React.MouseEvent) => {
        if (e.ctrlKey || e.metaKey) {
            const target = e.target as HTMLElement;
            if (target.tagName === 'A') {
                const href = target.getAttribute('href');
                if (href) {
                    window.open(href, '_blank', 'noopener,noreferrer');
                }
            }
        }
    }, []);

    // ─── Hover Tooltip ───
    const [hoveredLink, setHoveredLink] = useState<{ url: string, x: number, y: number } | null>(null);

    const handleMouseOver = useCallback((e: React.MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.tagName === 'A') {
            const href = target.getAttribute('href');
            if (href) {
                const rect = target.getBoundingClientRect();
                setHoveredLink({
                    url: href,
                    x: rect.left + (rect.width / 2),
                    y: rect.bottom + 5
                });
            }
        } else {
            setHoveredLink(null);
        }
    }, []);

    const handleMouseOut = useCallback((e: React.MouseEvent) => {
        const target = e.target as HTMLElement;
        if (target.tagName === 'A') {
            setHoveredLink(null);
        }
    }, []);

    useEffect(() => {
        let rafId: number | null = null;
        const scrollListenerOptions = { passive: true, capture: true } as const;
        const handleScroll = () => {
            if (rafId !== null) return;
            rafId = requestAnimationFrame(() => {
                setHoveredLink(null);
                rafId = null;
            });
        };
        window.addEventListener('scroll', handleScroll, scrollListenerOptions);
        return () => {
            window.removeEventListener('scroll', handleScroll, scrollListenerOptions);
            if (rafId !== null) cancelAnimationFrame(rafId);
        };
    }, []);

    return (
        <div className="relative w-full h-full flex flex-col">
            {hoveredLink && (
                <div
                    className="fixed z-50 px-2 py-1 text-xs text-white bg-black rounded shadow-md pointer-events-none transform -translate-x-1/2"
                    style={{
                        left: hoveredLink.x,
                        top: hoveredLink.y,
                    }}
                >
                    Ctrl + Click to open
                </div>
            )}
            <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning={true}
                className={cn(
                    "flex-1 p-4 outline-hidden w-full h-full overflow-auto",
                    "prose prose-sm max-w-none dark:prose-invert",
                    "focus:outline-hidden",
                    "[&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5",
                    "[&_li]:my-0",
                    "[&_h1]:text-4xl [&_h1]:font-bold [&_h1]:mt-6 [&_h1]:mb-4",
                    "[&_h2]:text-3xl [&_h2]:font-bold [&_h2]:mt-5 [&_h2]:mb-3",
                    "[&_h3]:text-2xl [&_h3]:font-bold [&_h3]:mt-4 [&_h3]:mb-2",
                    "[&_h4]:text-xl [&_h4]:font-bold [&_h4]:mt-3 [&_h4]:mb-2",
                    "[&_blockquote]:border-l-4 [&_blockquote]:pl-4 [&_blockquote]:italic",
                    "[&_a]:text-blue-500 [&_a]:underline [&_a]:cursor-pointer [&_a]:hover:text-blue-600",
                    isDarkMode ? "bg-black text-white" : "bg-white text-black",
                    className
                )}
                onInput={handleInput}
                onPaste={handlePaste}
                onKeyDown={handleKeyDown}
                onClick={handleClick}
                onMouseOver={handleMouseOver}
                onMouseOut={handleMouseOut}
                onMouseUp={checkActiveFormats}
                onKeyUp={checkActiveFormats}
                onCompositionStart={() => { isComposing.current = true; }}
                onCompositionEnd={() => {
                    isComposing.current = false;
                    handleInput();
                }}
                style={{
                    minHeight: '100%',
                    wordWrap: 'break-word',
                    overflowWrap: 'break-word',
                }}
            />
            {/* Floating Link Bubble */}
            <FloatingLinkBubble
                editorRef={editorRef}
                _isMobile={isMobile}
                onInsertLink={(url) => {
                    document.execCommand('createLink', false, url);
                    const selection = window.getSelection();
                    if (selection) selection.collapseToEnd();
                }}
            />
        </div>
    );
};

export default RichTextEditor;
