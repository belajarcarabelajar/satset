/**
 * @file FloatingLinkBubble.tsx
 * @description Floating action button that appears above selected text in the
 * rich-text editor and opens an inline popover for inserting hyperlinks.
 *
 * The component listens to `selectionchange` events on the document and
 * positions itself (via `fixed` CSS) centered above the selection bounding
 * rect. When the popover is open, selection-change events are suppressed to
 * prevent the bubble from jumping or closing.
 *
 * Before opening the popover the current `Range` is cloned and saved; it is
 * restored before calling `onInsertLink` so that the link is inserted at the
 * original cursor position even though the popover input stole focus.
 *
 * Hidden on mobile (`_isMobile === true`) where link insertion is handled
 * by the toolbar dropdown instead.
 *
 * @module components/note-editor
 */

import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

/** Props for the {@link FloatingLinkBubble} component. */
interface FloatingLinkBubbleProps {
    /** Ref to the contenteditable editor element used to verify that the
     *  selection is inside our editor before showing the bubble. */
    editorRef: React.RefObject<HTMLDivElement>;
    /**
     * Called when the user confirms a URL.
     * @param url   - The URL entered in the popover input.
     * @param start - Start offset (reserved for future use; currently 0).
     * @param end   - End offset (reserved for future use; currently 0).
     */
    onInsertLink: (url: string, start: number, end: number) => void;
    /** When true the component returns null (mobile uses toolbar instead). */
    _isMobile: boolean;
}

/**
 * FloatingLinkBubble renders a small floating button above selected text.
 * Clicking it opens a popover where the user can type a URL and press Enter
 * or click Insert to wrap the selection in a hyperlink.
 */
const FloatingLinkBubble = ({ editorRef, onInsertLink, _isMobile }: FloatingLinkBubbleProps) => {
    const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
    const [isVisible, setIsVisible] = useState(false);
    const [isOpen, setIsOpen] = useState(false); // Controls Popover state
    const savedRange = useRef<Range | null>(null);
    const bubbleRef = useRef<HTMLDivElement>(null);

    // Track selection changes
    useEffect(() => {
        const handleSelectionChange = () => {
            // If popover is open, don't update position/visibility to prevent jumping or closing
            if (isOpen) return;

            const selection = window.getSelection();
            if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
                setIsVisible(false);
                return;
            }

            const range = selection.getRangeAt(0);
            const rect = range.getBoundingClientRect();

            // Ensure selection is inside OUR editor
            if (editorRef.current && !editorRef.current.contains(range.commonAncestorContainer)) {
                setIsVisible(false);
                return;
            }

            if (rect.width > 0) {
                // Calculate position relative to viewport (fixed positioning)
                // Position above the selection
                setPosition({
                    top: rect.top - 40, // 40px above
                    left: rect.left + (rect.width / 2) // Centered horizontally
                });
                setIsVisible(true);
            } else {
                setIsVisible(false);
            }
        };

        document.addEventListener('selectionchange', handleSelectionChange);
        // Also listen to scroll to update position? Popover/Fixed might need it. 
        // For MVP let's rely on selectionchange which fires on some scrolls, or just hide on scroll.

        return () => document.removeEventListener('selectionchange', handleSelectionChange);
    }, [editorRef, isOpen]);

    const handleOpenPopover = () => {
        // Save the current selection range before opening popover (which might take focus)
        const selection = window.getSelection();
        if (selection && selection.rangeCount > 0) {
            savedRange.current = selection.getRangeAt(0).cloneRange();
        }
        setIsOpen(true);
    };

    const handleInsert = (url: string) => {
        if (!url) return;

        // Restore selection
        if (savedRange.current) {
            const selection = window.getSelection();
            if (selection) {
                selection.removeAllRanges();
                selection.addRange(savedRange.current);
            }
        }

        // Insert
        onInsertLink(url, 0, 0);
        setIsOpen(false);
        setIsVisible(false);
        savedRange.current = null;
    };

    if (!isVisible && !isOpen) return null;
    if (_isMobile) return null; // Logic is handled in Toolbar for mobile usually, user asked for desktop efficiency.

    return (
        <div
            ref={bubbleRef}
            className={cn(
                "fixed z-50 transition-opacity duration-200",
                isVisible ? "opacity-100" : "opacity-0 pointer-events-none"
            )}
            style={{
                top: position?.top ?? 0,
                left: position?.left ?? 0,
                transform: 'translateX(-50%)'
            }}
            onMouseDown={(e) => e.preventDefault()} // Prevent stealing focus from editor
        >
            <Popover open={isOpen} onOpenChange={(open) => {
                if (open) {
                    handleOpenPopover();
                } else {
                    setIsOpen(false);
                }
            }}>
                <PopoverTrigger asChild>
                    <button
                        className="bg-zinc-900 text-white p-2 rounded-full shadow-lg hover:bg-zinc-700 transition-colors flex items-center justify-center animate-in zoom-in-50 duration-200"
                        title="Add Link"
                        onClick={handleOpenPopover}
                    >
                        <Link className="w-4 h-4" />
                    </button>
                </PopoverTrigger>
                <PopoverContent
                    className="w-80 p-3"
                    align="center"
                    side="top"
                    sideOffset={10}
                    onOpenAutoFocus={(e) => e.preventDefault()} // Prevent stealing focus immediately? No, we want focus on input.
                >
                    <div className="flex flex-col gap-3">
                        <div className="space-y-2">
                            <h4 className="font-medium leading-none">Insert Link</h4>
                        </div>
                        <div className="flex gap-2">
                            <input
                                id="floating-link-url"
                                autoFocus
                                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs transition-colors focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
                                placeholder="https://..."
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        handleInsert(e.currentTarget.value);
                                    }
                                }}
                            />
                        </div>
                        <div className="flex justify-end gap-2">
                            <button
                                onClick={() => setIsOpen(false)}
                                className="text-sm text-muted-foreground hover:text-foreground"
                            >
                                Cancel
                            </button>
                            <button
                                className="bg-primary text-primary-foreground hover:bg-primary/90 h-8 px-3 rounded-md text-xs font-medium"
                                onClick={() => {
                                    const input = document.getElementById('floating-link-url') as HTMLInputElement;
                                    handleInsert(input?.value);
                                }}
                            >
                                Insert
                            </button>
                        </div>
                    </div>
                </PopoverContent>
            </Popover>
        </div>
    );
};

export default FloatingLinkBubble;
