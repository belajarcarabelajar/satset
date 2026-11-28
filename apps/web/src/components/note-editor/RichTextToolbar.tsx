/**
 * @file RichTextToolbar.tsx
 * @description Formatting toolbar displayed below the note-editor header when
 * rich-text mode is active. Provides bold, italic, ordered/unordered list,
 * heading, font-size, line-height, and undo/redo controls.
 *
 * Operates in two modes controlled by `isWysiwyg`:
 * - **WYSIWYG mode** (`isWysiwyg = true`): applies `execCommand`-based
 *   formatting directly to the contenteditable {@link RichTextEditor} and
 *   receives live active-format state via the `activeFormats` prop.
 * - **Markdown/plain-text mode** (`isWysiwyg = false`): wraps the selected
 *   text in the textarea referenced by `textareaRef` with Markdown syntax.
 *
 * Maintains its own undo/redo history stack (up to {@link HISTORY_LIMIT}
 * entries, debounced by {@link HISTORY_DEBOUNCE_MS} ms) so that Ctrl+Z/Ctrl+Y
 * can be intercepted before the browser's native undo merges too many changes.
 *
 * @module components/note-editor
 */

import { Bold, Italic, List, ListOrdered, Undo, Redo, ArrowUpDown } from 'lucide-react';
import { useState, useEffect, useCallback, useRef } from 'react';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/** Props for the {@link RichTextToolbar} component. */
interface RichTextToolbarProps {
    /** Ref to the plain-text textarea (used in non-WYSIWYG Markdown mode). */
    textareaRef: React.RefObject<HTMLTextAreaElement>;
    /** Called with the updated content string after a formatting action. */
    onContentChange: (newContent: string) => void;
    /** Current note content, used to seed the undo/redo history. */
    content: string;
    /**
     * When `true` the toolbar targets the contenteditable WYSIWYG editor via
     * `execCommand` and reads formatting state from `activeFormats`.
     * When `false` (default) it targets the plain-text textarea.
     */
    isWysiwyg?: boolean;
    /** Active formatting at the cursor, reported by {@link RichTextEditor}. */
    activeFormats?: {
        blockType: string;
        fontSize: string;
        lineHeight: string;
    };
}

/** Snapshot of content and cursor position stored in the undo/redo stack. */
interface HistoryState {
    content: string;
    cursorPosition: number;
}

/** Maximum number of undo/redo history entries to retain. */
const HISTORY_LIMIT = 50;
/** Milliseconds to debounce before recording a new history snapshot. */
const HISTORY_DEBOUNCE_MS = 500;



/**
 * RichTextToolbar renders the formatting controls for the note editor.
 * It manages its own debounced undo/redo history and adapts its formatting
 * commands to either WYSIWYG (`execCommand`) or Markdown-textarea mode
 * depending on the `isWysiwyg` prop.
 */
const RichTextToolbar = ({ textareaRef, onContentChange, content, isWysiwyg = false, activeFormats }: RichTextToolbarProps) => {
    // ─── Refs for history (avoids stale closures & unnecessary re-renders) ───
    const historyRef = useRef<HistoryState[]>([]);
    const historyIndexRef = useRef(-1);
    const isUndoRedoAction = useRef(false);       // Synchronous flag — never useState
    const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const contentRef = useRef(content);            // Always-fresh content for callbacks
    // eslint-disable-next-line react-hooks/refs
    contentRef.current = content;

    // ─── Minimal state: only what needs to trigger UI re-render ───
    const [canUndo, setCanUndo] = useState(false);
    const [canRedo, setCanRedo] = useState(false);

    const updateButtonStates = useCallback(() => {
        setCanUndo(historyIndexRef.current > 0);
        setCanRedo(historyIndexRef.current < historyRef.current.length - 1);
    }, []);

    // ─── Initialize history on first meaningful content ───
    useEffect(() => {
        if (historyRef.current.length === 0 && content) {
            historyRef.current = [{
                content,
                cursorPosition: textareaRef.current?.selectionStart || 0
            }];
            historyIndexRef.current = 0;
            updateButtonStates();
        }
    }, [content, textareaRef, updateButtonStates]);

    // ─── Debounced history recording ───
    useEffect(() => {
        if (isUndoRedoAction.current) {
            isUndoRedoAction.current = false;
            return;
        }

        if (debounceTimer.current) clearTimeout(debounceTimer.current);

        debounceTimer.current = setTimeout(() => {
            const lastContent = historyRef.current[historyIndexRef.current]?.content;
            if (content !== lastContent) {
                const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
                newHistory.push({
                    content,
                    cursorPosition: textareaRef.current?.selectionStart || 0
                });
                if (newHistory.length > HISTORY_LIMIT) newHistory.shift();
                historyRef.current = newHistory;
                historyIndexRef.current = newHistory.length - 1;
                updateButtonStates();
            }
        }, HISTORY_DEBOUNCE_MS);

        return () => {
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
        };
    }, [content, textareaRef, updateButtonStates]);

    /** Flush any pending debounced entry so undo doesn't skip the latest state */
    const flushPendingHistory = useCallback(() => {
        if (debounceTimer.current) {
            clearTimeout(debounceTimer.current);
            debounceTimer.current = null;

            const current = contentRef.current;
            const lastContent = historyRef.current[historyIndexRef.current]?.content;
            if (current !== lastContent) {
                const newHistory = historyRef.current.slice(0, historyIndexRef.current + 1);
                newHistory.push({
                    content: current,
                    cursorPosition: textareaRef.current?.selectionStart || 0
                });
                if (newHistory.length > HISTORY_LIMIT) newHistory.shift();
                historyRef.current = newHistory;
                historyIndexRef.current = newHistory.length - 1;
            }
        }
    }, [textareaRef]);

    // ─── Undo ───
    const handleUndo = useCallback(() => {
        if (isWysiwyg) {
            document.execCommand('undo');
            return;
        }

        flushPendingHistory();

        if (historyIndexRef.current > 0) {
            const newIndex = historyIndexRef.current - 1;
            const prev = historyRef.current[newIndex];

            isUndoRedoAction.current = true;
            historyIndexRef.current = newIndex;
            updateButtonStates();
            onContentChange(prev.content);

            setTimeout(() => {
                if (textareaRef.current) {
                    textareaRef.current.focus();
                    textareaRef.current.setSelectionRange(prev.cursorPosition, prev.cursorPosition);
                }
            }, 0);
        }
    }, [isWysiwyg, flushPendingHistory, onContentChange, textareaRef, updateButtonStates]);

    // ─── Redo ───
    const handleRedo = useCallback(() => {
        if (isWysiwyg) {
            document.execCommand('redo');
            return;
        }

        if (historyIndexRef.current < historyRef.current.length - 1) {
            const newIndex = historyIndexRef.current + 1;
            const next = historyRef.current[newIndex];

            isUndoRedoAction.current = true;
            historyIndexRef.current = newIndex;
            updateButtonStates();
            onContentChange(next.content);

            setTimeout(() => {
                if (textareaRef.current) {
                    textareaRef.current.focus();
                    textareaRef.current.setSelectionRange(next.cursorPosition, next.cursorPosition);
                }
            }, 0);
        }
    }, [isWysiwyg, onContentChange, textareaRef, updateButtonStates]);

    // ─── Scoped keyboard shortcuts (textarea only, not global window) ───
    useEffect(() => {
        // In WYSIWYG mode, let the browser handle Ctrl+Z/Y natively
        if (isWysiwyg) return;

        const textarea = textareaRef.current;
        if (!textarea) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'z') {
                e.preventDefault();
                handleUndo();
            } else if (
                ((e.ctrlKey || e.metaKey) && e.key === 'y') ||
                ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'z')
            ) {
                e.preventDefault();
                handleRedo();
            }
        };

        textarea.addEventListener('keydown', handleKeyDown);
        return () => textarea.removeEventListener('keydown', handleKeyDown);
    }, [isWysiwyg, handleUndo, handleRedo, textareaRef]);

    // ─── WYSIWYG helpers ───
    const execCommand = (command: string, value: string = '') => {
        document.execCommand(command, false, value);
    };

    const handleWysiwygFormat = (format: string, value?: string) => {
        switch (format) {
            case 'bold': execCommand('bold'); break;
            case 'italic': execCommand('italic'); break;
            case 'heading': {
                execCommand('formatBlock', `H${value}`);

                // Sync Logic: Remove conflicting inline styles from the new Heading block
                const selection = window.getSelection();
                if (selection && selection.rangeCount > 0) {
                    let node = selection.anchorNode as HTMLElement;
                    // Find the heading element we just created/modified
                    while (node && (node.nodeType !== Node.ELEMENT_NODE || !/^H[1-6]$/.test(node.tagName))) {
                        node = node.parentElement as HTMLElement;
                        if (!node || node.contentEditable === 'true') break;
                    }

                    if (node && /^H[1-6]$/.test(node.tagName)) {
                        // Remove inline font-size and line-height from the Heading itself
                        node.style.removeProperty('font-size');
                        node.style.removeProperty('line-height');

                        // Remove inline font-size and line-height from all child spans to ensure Heading style wins
                        const spans = node.querySelectorAll('span');
                        spans.forEach(span => {
                            span.style.removeProperty('font-size');
                            span.style.removeProperty('line-height');

                            // If span has no other styles, unwrap it (optional cleanup)
                            if (span.style.length === 0) {
                                const parent = span.parentNode;
                                while (span.firstChild) parent?.insertBefore(span.firstChild, span);
                                parent?.removeChild(span);
                            }
                        });
                    }
                }
                break;
            }
            case 'body': {
                execCommand('formatBlock', 'P');
                // Similar cleanup for Body if desired? existing logic usually keeps styles for Body.
                // Request specifically mentioned "Heading 1-4 sync", so focusing on Heading case.
                break;
            }
            case 'unordered-list': execCommand('insertUnorderedList'); break;
            case 'ordered-list': execCommand('insertOrderedList'); break;
        }
    };

    const applyStyle = (styleName: string, value: string) => {
        if (!isWysiwyg) return;

        const selection = window.getSelection();
        if (!selection || selection.rangeCount === 0) return;

        const range = selection.getRangeAt(0);

        // Smart Cursor: If collapsed (no selection), apply to the entire block
        if (range.collapsed) {
            let block = range.commonAncestorContainer as HTMLElement;
            // Traverse up to find the nearest block ELEMENT (P, H1-H6, LI, DIV)
            while (block && block.nodeType !== Node.ELEMENT_NODE) {
                block = block.parentElement as HTMLElement;
            }
            while (
                block &&
                !['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'LI', 'DIV'].includes(block.tagName) &&
                block.contentEditable !== 'true'
            ) {
                block = block.parentElement as HTMLElement;
            }

            if (block && block.contentEditable !== 'true') {
                // Determine if we should apply style to the block directly or wrap contents
                // For font-size and line-height, applying to the block is usually preferred for "whole line" effect
                block.style.setProperty(styleName, value);

                // If applying line-height to a block, we might want to ensure children don't override it?
                // For now, let's trust CSS inheritance.
            } else {
                // Fallback if no block found (shouldn't happen in contentEditable)
                const span = document.createElement('span');
                span.style.setProperty(styleName, value);
                span.innerHTML = '&#8203;'; // Zero-width space to allow typing
                range.insertNode(span);
                range.setStart(span, 1);
                range.setEnd(span, 1);
            }
        } else {
            // Standard behavior for selection
            const content = range.extractContents();
            const span = document.createElement('span');
            span.style.setProperty(styleName, value);
            span.appendChild(content);
            range.insertNode(span);

            // Interaction Refinement: Restore selection to the new span
            // This allows the user to apply multiple styles (spacing, size) without re-selecting
            const newRange = document.createRange();
            newRange.selectNodeContents(span);
            selection.removeAllRanges();
            selection.addRange(newRange);
        }

        // Trigger input event to save changes
        const editor = document.querySelector('[contenteditable="true"]');
        if (editor) {
            editor.dispatchEvent(new Event('input', { bubbles: true }));
        }
    };

    // ─── Markdown inline formatting (bold / italic) ───
    const insertFormat = (prefix: string, suffix: string = '') => {
        if (isWysiwyg) {
            if (prefix === '**') handleWysiwygFormat('bold');
            if (prefix === '*') handleWysiwygFormat('italic');
            return;
        }

        const textarea = textareaRef.current;
        if (!textarea) return;

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;
        const selectedText = content.substring(start, end);
        const beforeText = content.substring(0, start);
        const afterText = content.substring(end);

        // Toggle OFF: selection includes the tokens (e.g. user selected "**bold**")
        if (
            selectedText.startsWith(prefix) &&
            selectedText.endsWith(suffix) &&
            selectedText.length >= prefix.length + suffix.length
        ) {
            const unformatted = selectedText.substring(prefix.length, selectedText.length - suffix.length);
            onContentChange(beforeText + unformatted + afterText);

            setTimeout(() => {
                if (textareaRef.current) {
                    textareaRef.current.focus();
                    textareaRef.current.setSelectionRange(start, start + unformatted.length);
                }
            }, 0);
            return;
        }

        // Toggle OFF: tokens surround the selection (e.g. cursor/selection inside **bold**)
        if (beforeText.endsWith(prefix) && afterText.startsWith(suffix)) {
            const newBefore = beforeText.substring(0, beforeText.length - prefix.length);
            const newAfter = afterText.substring(suffix.length);
            onContentChange(newBefore + selectedText + newAfter);

            setTimeout(() => {
                if (textareaRef.current) {
                    textareaRef.current.focus();
                    textareaRef.current.setSelectionRange(start - prefix.length, end - prefix.length);
                }
            }, 0);
            return;
        }

        // Toggle ON
        onContentChange(beforeText + prefix + selectedText + suffix + afterText);
        setTimeout(() => {
            if (textareaRef.current) {
                textareaRef.current.focus();
                textareaRef.current.setSelectionRange(start + prefix.length, end + prefix.length);
            }
        }, 0);
    };

    // ─── Markdown heading toggle ───
    const toggleHeading = (level: number | 'body') => {
        if (isWysiwyg) {
            if (level === 'body') {
                handleWysiwygFormat('body');
            } else {
                handleWysiwygFormat('heading', level.toString());
            }
            return;
        }

        if (level === 'body') return; // Markdown doesn't really have "body" command usually

        const textarea = textareaRef.current;
        if (!textarea) return;

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;

        const lineStart = content.lastIndexOf('\n', start - 1) + 1;
        const lineEnd = content.indexOf('\n', end) === -1 ? content.length : content.indexOf('\n', end);

        const currentLine = content.substring(lineStart, lineEnd);
        const beforeLine = content.substring(0, lineStart);
        const afterLine = content.substring(lineEnd);

        const headingRegex = /^(#{1,6})\s/;
        const listRegex = /^([-*]|\d+\.)\s/;
        const match = currentLine.match(headingRegex);
        const listMatch = currentLine.match(listRegex);
        const newPrefix = '#'.repeat(level as number) + ' ';

        let newLine: string;
        if (match) {
            newLine = match[0] === newPrefix
                ? currentLine.substring(match[0].length)         // Same level → toggle off
                : newPrefix + currentLine.substring(match[0].length); // Different → replace
        } else if (listMatch) {
            newLine = newPrefix + currentLine.substring(listMatch[0].length); // Replace list
        } else {
            newLine = newPrefix + currentLine;                   // Add heading
        }

        onContentChange(beforeLine + newLine + afterLine);
        setTimeout(() => {
            if (textareaRef.current) {
                textareaRef.current.focus();
                const diff = newLine.length - currentLine.length;
                const pos = Math.max(lineStart, Math.min(start + diff, lineStart + newLine.length));
                textareaRef.current.setSelectionRange(pos, pos);
            }
        }, 0);
    };

    // ─── Markdown list toggle (supports multi-line selection) ───
    const insertLineFormat = (prefix: string) => {
        if (isWysiwyg) {
            if (prefix === '- ') handleWysiwygFormat('unordered-list');
            if (prefix === '1. ') handleWysiwygFormat('ordered-list');
            return;
        }

        const textarea = textareaRef.current;
        if (!textarea) return;

        const start = textarea.selectionStart;
        const end = textarea.selectionEnd;

        // Expand selection to encompass full lines
        const lineStart = content.lastIndexOf('\n', start - 1) + 1;
        const lineEnd = content.indexOf('\n', end) === -1 ? content.length : content.indexOf('\n', end);

        const selectedBlock = content.substring(lineStart, lineEnd);
        const lines = selectedBlock.split('\n');
        const formatRegex = /^(#{1,6}\s|[-*]\s|\d+\.\s)/;

        const newLines = lines.map((line, i) => {
            const match = line.match(formatRegex);
            const actualPrefix = prefix === '1. ' ? `${i + 1}. ` : prefix;

            if (match) {
                const isSameType =
                    (prefix === '- ' && /^[-*]\s/.test(match[0])) ||
                    (prefix === '1. ' && /^\d+\.\s/.test(match[0]));

                if (isSameType) return line.substring(match[0].length); // Toggle off
                return actualPrefix + line.substring(match[0].length);  // Replace
            }
            return actualPrefix + line; // Add new
        });

        const newBlock = newLines.join('\n');
        const newContent = content.substring(0, lineStart) + newBlock + content.substring(lineEnd);
        onContentChange(newContent);

        setTimeout(() => {
            if (textareaRef.current) {
                textareaRef.current.focus();
                textareaRef.current.setSelectionRange(lineStart, lineStart + newBlock.length);
            }
        }, 0);
    };

    // Helper to extract numeric value for display
    const getFontSizeLabel = (val: string) => {
        if (!val || val === '16px') return '16px';
        return val;
    }

    const getLineHeightLabel = (val: string) => {
        if (val === '1' || val === '1.0') return 'Compact';
        if (val === '1.5') return 'Normal';
        if (val === '1.8') return 'Relaxed';
        if (val === '2' || val === '2.0') return 'Loose';
        // Handle calculated pixel values roughly if needed, for now exact match
        return 'Spacing';
    }

    // ─── Render ───
    return (
        <div className="flex items-center gap-1 p-2 bg-gray-50 dark:bg-zinc-900 border-t border-gray-200 dark:border-gray-800 animate-in slide-in-from-top-2 duration-200 flex-wrap">

            {/* Undo / Redo */}
            <button
                data-tour="undo"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleUndo}
                disabled={isWysiwyg ? false : !canUndo}
                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                title="Undo (Ctrl+Z)"
            >
                <Undo className="w-4 h-4" />
            </button>

            <button
                data-tour="redo"
                onMouseDown={(e) => e.preventDefault()}
                onClick={handleRedo}
                disabled={isWysiwyg ? false : !canRedo}
                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
            >
                <Redo className="w-4 h-4" />
            </button>

            <div className="w-px h-4 bg-gray-300 dark:bg-zinc-700 mx-1" />

            {/* Heading dropdown (Word-like) */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button
                        data-tour="heading"
                        onMouseDown={(e) => e.preventDefault()}
                        className="h-8 px-2 rounded hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1 text-sm font-medium w-auto min-w-[80px] justify-between border border-transparent hover:border-gray-300 dark:hover:border-gray-600"
                        title="Heading Style"
                    >
                        <span className="truncate max-w-[100px]">{activeFormats?.blockType || "Body"}</span>
                        <ArrowUpDown className="w-3 h-3 opacity-50" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent onCloseAutoFocus={(e) => e.preventDefault()} align="start" className="w-56">
                    <DropdownMenuItem onSelect={() => toggleHeading('body')}>
                        <span className="text-base text-muted-foreground">Normal Text</span>
                    </DropdownMenuItem>
                    {[1, 2, 3, 4].map(level => (
                        <DropdownMenuItem key={level} onSelect={() => toggleHeading(level as number)}>
                            <span className={`font-bold ${level === 1 ? 'text-2xl' :
                                level === 2 ? 'text-xl' :
                                    level === 3 ? 'text-lg' :
                                        'text-base'
                                }`}>
                                Heading {level}
                            </span>
                        </DropdownMenuItem>
                    ))}
                </DropdownMenuContent>
            </DropdownMenu>

            <div className="w-px h-4 bg-gray-300 dark:bg-zinc-700 mx-1" />

            {/* Font Size Dropdown */}
            {isWysiwyg && (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            data-tour="font-size"
                            onMouseDown={(e) => e.preventDefault()}
                            className="h-8 px-2 rounded hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1 text-sm font-medium min-w-[60px] justify-between"
                            title="Font Size"
                        >
                            <span>{getFontSizeLabel(activeFormats?.fontSize || '16px')}</span>
                            <ArrowUpDown className="w-3 h-3 opacity-50" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent onCloseAutoFocus={(e) => e.preventDefault()}>
                        {['12px', '14px', '16px', '18px', '20px', '24px', '30px', '36px', '48px'].map(size => (
                            <DropdownMenuItem key={size} onSelect={() => applyStyle('font-size', size)} className="py-2.5 my-1 cursor-pointer">
                                <span style={{ fontSize: size }}>{size}</span>
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            )}

            {/* Line Height Dropdown */}
            {isWysiwyg && (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <button
                            data-tour="line-height"
                            onMouseDown={(e) => e.preventDefault()}
                            className="h-8 px-2 rounded hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors flex items-center gap-1 text-sm font-medium min-w-[80px] justify-between"
                            title="Line Height / Spacing"
                        >
                            <span className="truncate">{getLineHeightLabel(activeFormats?.lineHeight || '1.5')}</span>
                            <ArrowUpDown className="w-3 h-3 opacity-50" />
                        </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent onCloseAutoFocus={(e) => e.preventDefault()}>
                        <DropdownMenuItem onSelect={() => applyStyle('line-height', 'inherit')}>
                            <span>Default</span>
                        </DropdownMenuItem>
                        {[
                            { label: 'Compact', value: '1.0' },
                            { label: 'Normal', value: '1.5' },
                            { label: 'Relaxed', value: '1.8' },
                            { label: 'Loose', value: '2.0' },
                            { label: 'Very Loose', value: '2.5' }
                        ].map(spacing => (
                            <DropdownMenuItem key={spacing.value} onSelect={() => applyStyle('line-height', spacing.value)}>
                                <span style={{ lineHeight: spacing.value }}>{spacing.label} ({spacing.value})</span>
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            )}

            <div className="w-px h-4 bg-gray-300 dark:bg-zinc-700 mx-1" />

            {/* Bold */}
            <button
                data-tour="bold"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertFormat('**', '**')}
                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"
                title="Bold (Ctrl+B)"
            >
                <Bold className="w-4 h-4" />
            </button>

            {/* Italic */}
            <button
                data-tour="italic"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertFormat('*', '*')}
                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"
                title="Italic (Ctrl+I)"
            >
                <Italic className="w-4 h-4" />
            </button>

            {/* Link Popover removed in favor of floating bubble */}

            <div className="w-px h-4 bg-gray-300 dark:bg-zinc-700 mx-1" />

            {/* Bullet list */}
            <button
                data-tour="bullet-list"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertLineFormat('- ')}
                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"
                title="Bullet List"
            >
                <List className="w-4 h-4" />
            </button>

            {/* Numbered list */}
            <button
                data-tour="numbered-list"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertLineFormat('1. ')}
                className="p-1.5 rounded hover:bg-gray-200 dark:hover:bg-zinc-800 transition-colors"
                title="Numbered List"
            >
                <ListOrdered className="w-4 h-4" />
            </button>
        </div>
    );
};

export default RichTextToolbar;