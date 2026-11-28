/**
 * @file BlogWysiwygEditor.tsx
 * @description Rich-text WYSIWYG editor for blog post content, built on
 * [Tiptap](https://tiptap.dev/) with a comprehensive extension set:
 * StarterKit, Underline, TextAlign, Link, Image, YouTube embed, Table, Heading,
 * Placeholder, and CharacterCount.
 *
 * The editor surface is paired with a fully custom toolbar (`Toolbar`) that
 * provides formatting, alignment, list, link, image, table, and embed controls.
 * Images uploaded via the toolbar are stored in the `blog-images` Supabase
 * Storage bucket.
 *
 * Key exports:
 * - `BlogWysiwygEditor` — controlled Tiptap editor with toolbar
 *
 * Internal helpers:
 * - `ToolbarButton` — accessible button with tooltip used inside `Toolbar`
 * - `isValidUrl` — lightweight URL validation helper
 * - `Toolbar` — full formatting toolbar component
 *
 * Related modules:
 * - `BlogMarkdown` — renders the HTML produced by this editor on the public site
 * - `BlogFeaturedImage` — companion upload field in the same editor form
 * - `@/integrations/supabase/client` — storage upload for inline images
 */

import { useEditor, EditorContent, type Editor } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { Underline } from '@tiptap/extension-underline';
import { TextAlign } from '@tiptap/extension-text-align';
import { Link } from '@tiptap/extension-link';
import { Image } from '@tiptap/extension-image';
import { Youtube } from '@tiptap/extension-youtube';
import { Table } from '@tiptap/extension-table';
import { TableRow } from '@tiptap/extension-table-row';
import { TableHeader } from '@tiptap/extension-table-header';
import { TableCell } from '@tiptap/extension-table-cell';
import { Placeholder } from '@tiptap/extension-placeholder';
import { Heading } from '@tiptap/extension-heading';
import CharacterCount from '@tiptap/extension-character-count';
import {
    Bold, Italic, Underline as UnderlineIcon, Strikethrough,
    Heading1, Heading2, Heading3, Heading4, Heading5, Link as LinkIcon,
    Image as ImageIcon, List, ListOrdered,
    Quote, AlignLeft, AlignCenter, AlignRight, AlignJustify, Minus, Eraser, Table as TableIcon,
    Smile, Undo, Redo, Code, Type
} from 'lucide-react';
import { Youtube as YoutubeIcon } from '@/components/icons/brandIcons';
import { Button } from '@/components/ui/button';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useCallback, useEffect, useRef, useState } from 'react';
import { marked } from 'marked';
import { sanitizeHtml, isYoutubeUrl } from '@/lib/sanitize';
import { blogApi } from '@/api/blogApi';
import { toast } from 'sonner';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

/** Props for {@link BlogWysiwygEditor}. */
interface BlogWysiwygEditorProps {
    /** Current HTML content of the editor (controlled). */
    content: string;
    /** Called with updated HTML whenever the editor content changes. */
    onChange: (content: string) => void;
    /** Optional callback invoked with the current word count on each change. */
    onWordCountChange?: (words: number) => void;
    /** Placeholder text displayed when the editor is empty. */
    placeholder?: string;
    /** Post ID used as a namespace for inline image uploads to Storage. */
    postId?: string;
}

const ToolbarButton = ({
    onClick,
    active = false,
    disabled = false,
    children,
    tooltip
}: {
    onClick: () => void;
    active?: boolean;
    disabled?: boolean;
    children: React.ReactNode;
    tooltip: string;
}) => (
    <Tooltip>
        <TooltipTrigger asChild>
            <Button
                variant="ghost"
                size="sm"
                onClick={(e) => { e.preventDefault(); onClick(); }}
                disabled={disabled}
                className={cn(
                    "h-8 w-8 p-0",
                    active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
                )}
            >
                {children}
            </Button>
        </TooltipTrigger>
        <TooltipContent side="top" className="text-[10px] px-2 py-1">
            {tooltip}
        </TooltipContent>
    </Tooltip>
);

const isValidUrl = (url: string) => {
    try {
        const parsed = new URL(url);
        return ['http:', 'https:'].includes(parsed.protocol);
    } catch { return false; }
};

// ─── Toolbar ──────────────────────────────────────────────────────────────────

const Toolbar = ({ editor, postId }: { editor: Editor | null, postId: string }) => {
    const fileInputRef = useRef<HTMLInputElement>(null);

    // ── Dialog state for link & YouTube ──
    const [linkDialog, setLinkDialog] = useState<{ open: boolean; value: string; error: string }>({ open: false, value: '', error: '' });
    const [ytDialog, setYtDialog] = useState<{ open: boolean; value: string; error: string }>({ open: false, value: '', error: '' });

    const openLinkDialog = useCallback(() => {
        if (!editor) return;
        const current = editor.getAttributes('link').href ?? '';
        setLinkDialog({ open: true, value: current, error: '' });
    }, [editor]);

    const applyLink = useCallback(() => {
        if (!editor) return;
        const url = linkDialog.value.trim();
        if (url === '') {
            editor.chain().focus().extendMarkRange('link').unsetLink().run();
            setLinkDialog(s => ({ ...s, open: false }));
            return;
        }
        if (!isValidUrl(url)) {
            setLinkDialog(s => ({ ...s, error: 'URL tidak valid. Contoh: https://example.com' }));
            return;
        }
        editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
        setLinkDialog({ open: false, value: '', error: '' });
    }, [editor, linkDialog.value]);

    const openYtDialog = useCallback(() => {
        setYtDialog({ open: true, value: '', error: '' });
    }, []);

    const applyYoutube = useCallback(() => {
        if (!editor) return;
        const url = ytDialog.value.trim();
        if (!isYoutubeUrl(url)) {
            setYtDialog(s => ({ ...s, error: 'Hanya URL YouTube yang diizinkan (youtube.com / youtube-nocookie.com)' }));
            return;
        }
        editor.chain().focus().setYoutubeVideo({ src: url }).run();
        setYtDialog({ open: false, value: '', error: '' });
    }, [editor, ytDialog.value]);

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (!editor || !e.target.files || e.target.files.length === 0) return;
        const file = e.target.files[0];
        const toastId = toast.loading('Mengunggah gambar...');
        try {
            const url = await blogApi.uploadImage(file, postId);
            editor.chain().focus().setImage({ src: url }).run();
            toast.success('Gambar berhasil diunggah', { id: toastId });
        } catch (error) {
            const msg = error instanceof Error ? error.message : 'Gagal mengunggah gambar';
            console.log('Image upload failed', error);
            toast.error(msg, { id: toastId });
        }
        e.target.value = '';
    };

    const addImage = useCallback(() => {
        fileInputRef.current?.click();
    }, []);

    if (!editor) return null;

    return (
        <>
            <TooltipProvider>
                <div className="flex flex-wrap items-center gap-0.5 p-1 border-b bg-muted/30 sticky top-0 z-10">
                    <input
                        type="file"
                        accept="image/*"
                        ref={fileInputRef}
                        className="hidden"
                        onChange={handleImageUpload}
                    />
                    {/* History */}
                    <ToolbarButton
                        onClick={() => editor.chain().focus().undo().run()}
                        disabled={!editor.can().undo()}
                        tooltip="Batal (Ctrl+Z)"
                    >
                        <Undo className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().redo().run()}
                        disabled={!editor.can().redo()}
                        tooltip="Ulang (Ctrl+Y)"
                    >
                        <Redo className="h-4 w-4" />
                    </ToolbarButton>
                    <div className="w-px h-6 bg-border mx-1" />

                    {/* Basic Formatting */}
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleBold().run()}
                        active={editor.isActive('bold')}
                        tooltip="Bold (Ctrl+B)"
                    >
                        <Bold className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleItalic().run()}
                        active={editor.isActive('italic')}
                        tooltip="Italic (Ctrl+I)"
                    >
                        <Italic className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleUnderline().run()}
                        active={editor.isActive('underline')}
                        tooltip="Underline (Ctrl+U)"
                    >
                        <UnderlineIcon className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleStrike().run()}
                        active={editor.isActive('strike')}
                        tooltip="Strikethrough (Ctrl+Shift+X)"
                    >
                        <Strikethrough className="h-4 w-4" />
                    </ToolbarButton>

                    <div className="w-px h-6 bg-border mx-1" />

                    {/* Text Styles */}
                    <ToolbarButton
                        onClick={() => editor.chain().focus().setParagraph().run()}
                        active={editor.isActive('paragraph')}
                        tooltip="Teks Normal (Ctrl+Alt+0)"
                    >
                        <Type className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()}
                        active={editor.isActive('heading', { level: 1 })}
                        tooltip="Heading 1 (Ctrl+Alt+1)"
                    >
                        <Heading1 className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
                        active={editor.isActive('heading', { level: 2 })}
                        tooltip="Heading 2 (Ctrl+Alt+2)"
                    >
                        <Heading2 className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()}
                        active={editor.isActive('heading', { level: 3 })}
                        tooltip="Heading 3 (Ctrl+Alt+3)"
                    >
                        <Heading3 className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleHeading({ level: 4 }).run()}
                        active={editor.isActive('heading', { level: 4 })}
                        tooltip="Heading 4 (Ctrl+Alt+4)"
                    >
                        <Heading4 className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleHeading({ level: 5 }).run()}
                        active={editor.isActive('heading', { level: 5 })}
                        tooltip="Heading 5 (Ctrl+Alt+5)"
                    >
                        <Heading5 className="h-4 w-4" />
                    </ToolbarButton>

                    <div className="w-px h-6 bg-border mx-1" />

                    {/* Alignment */}
                    <ToolbarButton
                        onClick={() => editor.chain().focus().setTextAlign('left').run()}
                        active={editor.isActive({ textAlign: 'left' })}
                        tooltip="Rata Kiri (Ctrl+Shift+L)"
                    >
                        <AlignLeft className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().setTextAlign('center').run()}
                        active={editor.isActive({ textAlign: 'center' })}
                        tooltip="Rata Tengah (Ctrl+Shift+E)"
                    >
                        <AlignCenter className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().setTextAlign('right').run()}
                        active={editor.isActive({ textAlign: 'right' })}
                        tooltip="Rata Kanan (Ctrl+Shift+R)"
                    >
                        <AlignRight className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().setTextAlign('justify').run()}
                        active={editor.isActive({ textAlign: 'justify' })}
                        tooltip="Rata Penuh (Ctrl+Shift+J)"
                    >
                        <AlignJustify className="h-4 w-4" />
                    </ToolbarButton>

                    <div className="w-px h-6 bg-border mx-1" />

                    {/* Lists */}
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleBulletList().run()}
                        active={editor.isActive('bulletList')}
                        tooltip="Bullet List (Ctrl+Shift+8)"
                    >
                        <List className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleOrderedList().run()}
                        active={editor.isActive('orderedList')}
                        tooltip="Ordered List (Ctrl+Shift+7)"
                    >
                        <ListOrdered className="h-4 w-4" />
                    </ToolbarButton>

                    <div className="w-px h-6 bg-border mx-1" />

                    {/* Other Blocks */}
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleBlockquote().run()}
                        active={editor.isActive('blockquote')}
                        tooltip="Kutipan (Ctrl+Shift+B)"
                    >
                        <Quote className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
                        active={editor.isActive('codeBlock')}
                        tooltip="Blok Kode (Ctrl+Alt+C)"
                    >
                        <Code className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={() => editor.chain().focus().setHorizontalRule().run()}
                        tooltip="Garis Horizontal"
                    >
                        <Minus className="h-4 w-4" />
                    </ToolbarButton>

                    <div className="w-px h-6 bg-border mx-1" />

                    {/* Media & Tables */}
                    <ToolbarButton
                        onClick={openLinkDialog}
                        active={editor.isActive('link')}
                        tooltip="Tambah Tautan"
                    >
                        <LinkIcon className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={addImage}
                        tooltip="Tambah Gambar"
                    >
                        <ImageIcon className="h-4 w-4" />
                    </ToolbarButton>
                    <ToolbarButton
                        onClick={openYtDialog}
                        tooltip="Tambah Video YouTube"
                    >
                        <YoutubeIcon className="h-4 w-4" />
                    </ToolbarButton>
                    <Popover>
                        <Tooltip>
                            <TooltipTrigger asChild>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        size="sm"
                                        onClick={(e) => e.preventDefault()}
                                        className={cn(
                                            "h-8 w-8 p-0",
                                            editor.isActive('table') ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted"
                                        )}
                                    >
                                        <TableIcon className="h-4 w-4" />
                                    </Button>
                                </PopoverTrigger>
                            </TooltipTrigger>
                            <TooltipContent side="top" className="text-[10px] px-2 py-1">Tabel</TooltipContent>
                        </Tooltip>
                        <PopoverContent className="w-48 p-2 flex flex-col gap-1" side="top">
                            {!editor.isActive('table') && (
                                <Button variant="ghost" size="sm" className="justify-start h-8 font-normal" onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>Sisipkan Tabel</Button>
                            )}
                            {editor.isActive('table') && (
                                <>
                                    <div className="text-[10px] font-medium text-muted-foreground px-2 py-1 uppercase tracking-wider">Kolom</div>
                                    <Button variant="ghost" size="sm" className="justify-start h-8 font-normal" onClick={() => editor.chain().focus().addColumnBefore().run()}>Sisipkan di Kiri</Button>
                                    <Button variant="ghost" size="sm" className="justify-start h-8 font-normal" onClick={() => editor.chain().focus().addColumnAfter().run()}>Sisipkan di Kanan</Button>
                                    <Button variant="ghost" size="sm" className="justify-start h-8 font-normal text-destructive" onClick={() => editor.chain().focus().deleteColumn().run()}>Hapus Kolom</Button>
                                    <div className="h-px bg-border my-1" />
                                    <div className="text-[10px] font-medium text-muted-foreground px-2 py-1 uppercase tracking-wider">Baris</div>
                                    <Button variant="ghost" size="sm" className="justify-start h-8 font-normal" onClick={() => editor.chain().focus().addRowBefore().run()}>Sisipkan di Atas</Button>
                                    <Button variant="ghost" size="sm" className="justify-start h-8 font-normal" onClick={() => editor.chain().focus().addRowAfter().run()}>Sisipkan di Bawah</Button>
                                    <Button variant="ghost" size="sm" className="justify-start h-8 font-normal text-destructive" onClick={() => editor.chain().focus().deleteRow().run()}>Hapus Baris</Button>
                                    <div className="h-px bg-border my-1" />
                                    <div className="text-[10px] font-medium text-muted-foreground px-2 py-1 uppercase tracking-wider">Sel</div>
                                    <Button variant="ghost" size="sm" className="justify-start h-8 font-normal" onClick={() => editor.chain().focus().mergeCells().run()}>Gabungkan Sel</Button>
                                    <Button variant="ghost" size="sm" className="justify-start h-8 font-normal" onClick={() => editor.chain().focus().splitCell().run()}>Pisahkan Sel</Button>
                                    <div className="h-px bg-border my-1" />
                                    <Button variant="ghost" size="sm" className="justify-start h-8 font-normal text-destructive" onClick={() => editor.chain().focus().deleteTable().run()}>Hapus Tabel</Button>
                                </>
                            )}
                        </PopoverContent>
                    </Popover>

                    <div className="w-px h-6 bg-border mx-1" />

                    {/* Utilities */}
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-muted-foreground hover:bg-muted"
                            >
                                <Smile className="h-4 w-4" />
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-64 p-2" side="top">
                            <div className="grid grid-cols-6 gap-1 max-h-48 overflow-y-auto">
                                {['😀', '😃', '😄', '😁', '😅', '😂', '🤣', '😊', '😇', '🙂', '🙃', '😉', '😌', '😍', '🥰', '😘', '😗', '😙', '😚', '😋', '😛', '😝', '😜', '🤪', '🤨', '🧐', '🤓', '😎', '🤩', '🥳', '😏', '😒', '😞', '😔', '😟', '😕', '🙁', '☹️', '😣', '😖', '😫', '😩', '🥺', '😢', '😭', '😤', '😠', '😡', '🤬', '🤯', '😳', '🥵', '🥶', '😱', '😨', '😰', '😥', '😓', '🤗', '🤔', '🤭', '🤫', '🤥', '😶', '😐', '😑', '😬', '🙄', '😯', '😦', '😧', '😮', '😲', '🥱', '😴', '🤤', '😪', '😵', '🤐', '🥴', '🤢', '🤮', '🤧', '😷', '🤒', '🤕', '🤑', '🤠', '😈', '👿', '👹', '👺', '🤡', '💩', '👻', '💀', '☠️', '👽', '👾', '🤖', '🎃', '😺', '😸', '😻', '😼', '😽', '🙀', '😿', '😾', '🤲', '👐', '🙌', '👏', '🤝', '👍', '👎', '👊', '✊', '🤛', '🤜', '🤞', '🤟', '🤘', '👌', '👈', '👉', '👆', '👇', '✋', '🤚', '🖐', '🖖', '👋', '🤙', '💪', '🖕', '✍️', '🙏', '💍', '💄', '💋', '👄', '👅', '👂', '👃', '👣', '👁', '👀', '🧠', '🗣', '👤', '👥'].map((emoji) => (
                                    <button
                                        key={emoji}
                                        className="h-8 w-8 text-lg flex items-center justify-center hover:bg-muted rounded"
                                        onClick={() => {
                                            editor.chain().focus().insertContent(emoji).run();
                                        }}
                                    >
                                        {emoji}
                                    </button>
                                ))}
                            </div>
                        </PopoverContent>
                    </Popover>

                    <ToolbarButton
                        onClick={() => editor.chain().focus().unsetAllMarks().clearNodes().run()}
                        tooltip="Hapus Semua Format"
                    >
                        <Eraser className="h-4 w-4" />
                    </ToolbarButton>
                </div>
            </TooltipProvider>

            {/* ── Link Dialog ── */}
            <Dialog open={linkDialog.open} onOpenChange={(o) => setLinkDialog(s => ({ ...s, open: o, error: '' }))}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader><DialogTitle>Sisipkan Tautan</DialogTitle></DialogHeader>
                    <div className="space-y-2 py-2">
                        <Label htmlFor="link-url">URL Tautan</Label>
                        <Input
                            id="link-url"
                            placeholder="https://example.com"
                            value={linkDialog.value}
                            onChange={(e) => setLinkDialog(s => ({ ...s, value: e.target.value, error: '' }))}
                            onKeyDown={(e) => e.key === 'Enter' && applyLink()}
                            autoFocus
                        />
                        {linkDialog.error && <p className="text-xs text-destructive">{linkDialog.error}</p>}
                        <p className="text-xs text-muted-foreground">Kosongkan untuk menghapus tautan.</p>
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setLinkDialog(s => ({ ...s, open: false }))}>Batal</Button>
                        <Button onClick={applyLink}>Terapkan</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* ── YouTube Dialog ── */}
            <Dialog open={ytDialog.open} onOpenChange={(o) => setYtDialog(s => ({ ...s, open: o, error: '' }))}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader><DialogTitle>Sisipkan Video YouTube</DialogTitle></DialogHeader>
                    <div className="space-y-2 py-2">
                        <Label htmlFor="yt-url">URL YouTube</Label>
                        <Input
                            id="yt-url"
                            placeholder="https://www.youtube.com/watch?v=..."
                            value={ytDialog.value}
                            onChange={(e) => setYtDialog(s => ({ ...s, value: e.target.value, error: '' }))}
                            onKeyDown={(e) => e.key === 'Enter' && applyYoutube()}
                            autoFocus
                        />
                        {ytDialog.error && <p className="text-xs text-destructive">{ytDialog.error}</p>}
                    </div>
                    <DialogFooter>
                        <Button variant="outline" onClick={() => setYtDialog(s => ({ ...s, open: false }))}>Batal</Button>
                        <Button onClick={applyYoutube}>Sisipkan</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </>
    );
};


/**
 * Controlled Tiptap rich-text editor with a full formatting toolbar.
 *
 * Renders `EditorContent` below a sticky `Toolbar`.  The editor syncs with the
 * `content` prop (external updates overwrite the internal state when the value
 * actually differs) and fires `onChange` on every keystroke.
 * `onWordCountChange` is debounced via Tiptap's built-in `CharacterCount` extension.
 *
 * @param props - See {@link BlogWysiwygEditorProps}.
 */
export const BlogWysiwygEditor = ({ content, onChange, onWordCountChange, placeholder, postId = 'editor-uploads' }: BlogWysiwygEditorProps) => {
    const editorRef = useRef<Editor | null>(null);
    const debounceTimerRef = useRef<number | null>(null);
    const pendingFlushRef = useRef<(() => void) | null>(null);

    // A pending debounced edit is sent on unmount (preview toggle, leaving the
    // page) instead of being dropped with the timer.
    useEffect(() => {
        return () => {
            if (debounceTimerRef.current) {
                window.clearTimeout(debounceTimerRef.current);
                debounceTimerRef.current = null;
                pendingFlushRef.current?.();
            }
            pendingFlushRef.current = null;
        };
    }, []);

    const editor = useEditor({
        immediatelyRender: false,
        extensions: [
            CharacterCount,
            StarterKit.configure({
                heading: false,
            }),
            Heading.configure({
                levels: [1, 2, 3, 4, 5, 6],
            }),
            Underline,
            TextAlign.configure({
                types: ['heading', 'paragraph'],
            }),
            Link.configure({
                openOnClick: false,
                HTMLAttributes: {
                    class: 'text-primary underline cursor-pointer',
                },
            }),
            Image.configure({
                HTMLAttributes: {
                    class: 'rounded-lg border shadow-xs max-w-full h-auto mx-auto',
                },
            }),
            Youtube.configure({
                width: 840,
                height: 480,
                HTMLAttributes: {
                    class: 'aspect-video w-full rounded-lg border shadow-xs overflow-hidden my-4 mx-auto',
                },
            }),
            Table.configure({
                resizable: true,
            }),
            TableRow,
            TableHeader,
            TableCell,
            Placeholder.configure({
                placeholder: placeholder || 'Tulis isi blog di sini...',
            }),
        ],
        content: content,
        onUpdate: ({ editor }) => {
            // Update word count immediately
            if (onWordCountChange) {
                const words = editor.storage.characterCount.words();
                onWordCountChange(words);
            }

            // Debounce HTML content update to parent
            if (debounceTimerRef.current) {
                window.clearTimeout(debounceTimerRef.current);
            }

            pendingFlushRef.current = () => onChange(editor.getHTML());
            debounceTimerRef.current = window.setTimeout(() => {
                debounceTimerRef.current = null;
                pendingFlushRef.current = null;
                const html = editor.getHTML();
                onChange(html);
            }, 300);
        },
        editorProps: {
            attributes: {
                class: 'prose prose-neutral dark:prose-invert max-w-none min-h-[400px] px-4 py-3 focus:outline-hidden',
            },
            handleDrop: (view, event, slice, moved) => {
                if (!moved && event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files.length > 0) {
                    const files = Array.from(event.dataTransfer.files);
                    const images = files.filter(file => file.type.startsWith('image/'));
                    if (images.length > 0) {
                        event.preventDefault();
                        images.forEach(async (image) => {
                            const toastId = toast.loading('Mengunggah gambar...');
                            try {
                                const url = await blogApi.uploadImage(image, postId);
                                editorRef.current?.chain().focus().setImage({ src: url }).run();
                                toast.success('Gambar berhasil diunggah', { id: toastId });
                            } catch (e) {
                                console.log('Image upload failed', e);
                                toast.error('Gagal mengunggah gambar', { id: toastId });
                            }
                        });
                        return true;
                    }
                }
                return false;
            },
            handlePaste: (view, event) => {
                const hasFiles = event.clipboardData?.files?.length;
                if (hasFiles) {
                    const files = Array.from(event.clipboardData.files);
                    const images = files.filter(file => file.type.startsWith('image/'));
                    if (images.length > 0) {
                        event.preventDefault();
                        images.forEach(async (image) => {
                            const toastId = toast.loading('Mengunggah gambar dari clipboard...');
                            try {
                                const url = await blogApi.uploadImage(image, postId);
                                editorRef.current?.chain().focus().setImage({ src: url }).run();
                                toast.success('Gambar berhasil diunggah', { id: toastId });
                            } catch (e) {
                                console.log('Image upload failed', e);
                                toast.error('Gagal mengunggah gambar', { id: toastId });
                            }
                        });
                        return true;
                    }
                }

                const text = event.clipboardData?.getData('text/plain');

                // Extremely basic heuristic checks if the paste might be markdown
                const isMarkdown = text && (
                    /^#+\s/m.test(text) ||
                    /\*\*(.*?)\*\*/.test(text) ||
                    /__(.*?)__/.test(text) ||
                    /^-\s/m.test(text) ||
                    /\[(.*?)\]\((.*?)\)/.test(text) ||
                    /```/.test(text) ||
                    /^\d+\.\s/m.test(text)
                );

                if (isMarkdown && editorRef.current) {
                    try {
                        const htmlOrPromise = marked.parse(text);
                        if (htmlOrPromise instanceof Promise) {
                            htmlOrPromise.then(html => {
                                const cleanHtml = sanitizeHtml(html);
                                editorRef.current?.commands.insertContent(cleanHtml);
                            }).catch(e => console.log('Failed to parse markdown', e));
                        } else {
                            const cleanHtml = sanitizeHtml(htmlOrPromise);
                            editorRef.current.commands.insertContent(cleanHtml);
                        }
                        return true;
                    } catch (e) {
                        console.log('Failed to parse markdown on paste', e);
                    }
                }

                // Fallback for HTML content sanitization
                const html = event.clipboardData?.getData('text/html');
                if (html && editorRef.current) {
                    const cleanHtml = sanitizeHtml(html);
                    editorRef.current.commands.insertContent(cleanHtml);
                    return true;
                }

                return false;
            }
        },
    });

    useEffect(() => {
        editorRef.current = editor;
    }, [editor]);

    // Sinkronisasi Content Satu Arah
    useEffect(() => {
        // If the editor is focused, skip the update to prevent cursor position reset / infinite loop
        if (!editor || editor.isDestroyed || editor.isFocused) return;

        // Check if the content from the parent differs from the current TipTap state
        const currentHtml = editor.getHTML();
        if (content && content !== currentHtml) {
            editor.commands.setContent(content);
        }
    }, [content, editor]);

    return (
        <div className="flex flex-col border rounded-lg overflow-hidden bg-background ring-offset-background focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 transition-all">
            <Toolbar editor={editor} postId={postId} />
            <EditorContent editor={editor} />
            <div className="flex items-center justify-between px-3 py-1 bg-muted/20 border-t text-[10px] text-muted-foreground">
                <span>Gunakan toolbar di atas untuk memformat teks.</span>
                <span className="font-medium">
                    {editor?.storage.characterCount?.words() || 0} Kata · {editor?.storage.characterCount?.characters() || 0} Karakter
                </span>
            </div>
        </div>
    );
};
