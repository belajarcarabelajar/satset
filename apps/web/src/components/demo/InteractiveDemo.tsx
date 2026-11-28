/**
 * @file InteractiveDemo.tsx
 * @description Fully functional in-browser demo of the Satset note-taking app.
 * Operates on ephemeral in-memory notes managed by {@link useDemoNotes} —
 * no authentication or Supabase connection required. Demonstrates core
 * features: note creation/deletion, pinning, AI title generation, AI label
 * generation, and label filtering.
 *
 * Supports keyboard shortcuts: Ctrl/Cmd+M (new note), Ctrl/Cmd+T (generate
 * title), Ctrl/Cmd+L (generate labels).
 *
 * @module components/demo
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { useDemoNotes } from '@/hooks/useDemoNotes';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Plus,
  Trash2,
  Pin,
  Sparkles,
  Tag,
  RotateCcw,
  CheckCircle,
  PinOff,
  Menu
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { generateTitle } from '@/utils/titleGenerator';
import { generateLabels } from '@/utils/labelGenerator';
import { useToast } from '@/hooks/use-toast';

/**
 * Interactive in-browser demo of the Satset note editor.
 *
 * Renders a split-pane layout: a note list sidebar and a main editor area.
 * On mobile the sidebar is toggled via a hamburger button. Notes are stored
 * only in React state (via {@link useDemoNotes}); all changes are lost on
 * page reload.
 *
 * State:
 * - `title` / `content` – local editor state, debounce-synced to the note store
 * - `isGeneratingTitle` / `isGeneratingLabels` – AI operation loading flags
 * - `selectedLabel` – active label filter applied to the note list
 * - `showSidebar` – mobile sidebar visibility toggle
 */
const InteractiveDemo = () => {
  const {
    notes,
    activeNote,
    activeNoteId,
    setActiveNoteId,
    addNote,
    updateNote,
    deleteNote,
    togglePinned,
    resetDemo
  } = useDemoNotes();

  const { toast } = useToast();
  const [title, setTitle] = useState(activeNote?.title || '');
  const [content, setContent] = useState(activeNote?.content || '');
  const [isGeneratingTitle, setIsGeneratingTitle] = useState(false);
  const [isGeneratingLabels, setIsGeneratingLabels] = useState(false);
  const [selectedLabel, setSelectedLabel] = useState<string | null>(null);
  const [showSidebar, setShowSidebar] = useState(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout>>();

  // Update local state when active note changes
  useEffect(() => {
    if (activeNote) {
      setTitle(activeNote.title);
      setContent(activeNote.content);
    }
  }, [activeNote]);

  // Cleanup debounce timer on unmount
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Debounced update function
  const debouncedUpdateNote = useCallback(
    (id: string, updates: Partial<{ title: string; content: string; labels: string[] }>) => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        updateNote(id, updates);
      }, 300);
    },
    [updateNote]
  );

  const handleNoteSelect = (id: string) => {
    // Flush any pending debounced updates immediately before switching
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = undefined;
    }
    // Save current note immediately before switching
    updateNote(activeNoteId, { title, content });

    setActiveNoteId(id);
    const newNote = notes.find(n => n.id === id);
    if (newNote) {
      setTitle(newNote.title);
      setContent(newNote.content);
    }
    // Close sidebar on mobile after selecting a note
    setShowSidebar(false);
  };

  const handleTitleChange = (newTitle: string) => {
    setTitle(newTitle);
    debouncedUpdateNote(activeNoteId, { title: newTitle });
  };

  const handleContentChange = (newContent: string) => {
    setContent(newContent);
    debouncedUpdateNote(activeNoteId, { content: newContent });
  };

  const handleGenerateTitle = useCallback(async () => {
    if (!content || isGeneratingTitle) return;

    setIsGeneratingTitle(true);
    try {
      const generatedTitle = await generateTitle(content);
      setTitle(generatedTitle);
      updateNote(activeNoteId, { title: generatedTitle });
    } catch (error) {
      if (import.meta.env.DEV) {

        console.log("[ERROR]", '[InteractiveDemo] Failed to generate title:', error);
      }
    } finally {
      setIsGeneratingTitle(false);
    }
  }, [content, isGeneratingTitle, activeNoteId, updateNote]);

  const handleGenerateLabels = useCallback(async () => {
    if (!content || isGeneratingLabels) return;

    setIsGeneratingLabels(true);
    try {
      const generatedLabels = await generateLabels(content);
      updateNote(activeNoteId, { labels: generatedLabels });
    } catch (error) {
      if (import.meta.env.DEV) {

        console.log("[ERROR]", '[InteractiveDemo] Failed to generate labels:', error);
      }
    } finally {
      setIsGeneratingLabels(false);
    }
  }, [content, isGeneratingLabels, activeNoteId, updateNote]);

  const handleAddNote = useCallback(() => {
    // Flush pending updates and save current note first
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = undefined;
    }
    updateNote(activeNoteId, { title, content });
    addNote();
  }, [activeNoteId, title, content, updateNote, addNote]);

  const handleDeleteNote = (id: string) => {
    if (notes.length === 1) {
      toast({
        title: "Tidak bisa dihapus",
        description: "Minimal harus ada 1 note tersisa di demo.",
        variant: "destructive",
      });
      return;
    }
    deleteNote(id);
  };

  const handleLabelClick = (label: string) => {
    setSelectedLabel(selectedLabel === label ? null : label);
  };

  const sortedNotes = [...notes].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return b.timestamp - a.timestamp;
  });

  const filteredNotes = selectedLabel
    ? sortedNotes.filter(note => note.labels.includes(selectedLabel))
    : sortedNotes;

  const formatDate = (timestamp: number) => {
    const date = new Date(timestamp);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));

    if (hours < 1) return 'Baru saja';
    if (hours < 24) return `${hours}j lalu`;

    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}h lalu`;

    return date.toLocaleDateString();
  };

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const modifier = isMac ? e.metaKey : e.ctrlKey;

      if (!modifier) return;

      switch (e.key.toLowerCase()) {
        case 't':
          e.preventDefault();
          if (!isGeneratingTitle && content) {
            handleGenerateTitle();
          }
          break;
        case 'l':
          e.preventDefault();
          if (!isGeneratingLabels && content) {
            handleGenerateLabels();
          }
          break;
        case 'm':
          e.preventDefault();
          handleAddNote();
          break;
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [content, isGeneratingTitle, isGeneratingLabels, handleGenerateTitle, handleGenerateLabels, handleAddNote]);

  // Safety check - should never happen but prevents crashes
  if (!activeNote) {
    return (
      <Card className="border-2 border-primary/20">
        <CardContent className="p-8 text-center">
          <p className="text-muted-foreground">Memuat demo...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="border-2 border-primary/20 overflow-hidden">
      <CardContent className="p-0">
        <div className="flex flex-col md:flex-row h-[calc(100vh-200px)] min-h-[400px] max-h-[700px]">
          {/* Sidebar - Note List */}
          <div className={cn(
            "w-full md:w-80 border-r border-border bg-muted/30 overflow-y-auto",
            "absolute md:relative inset-0 z-20 md:z-auto",
            "transition-transform duration-200",
            showSidebar ? "translate-x-0" : "-translate-x-full md:translate-x-0"
          )}>
            {/* Sidebar Header */}
            <div className="sticky top-0 bg-muted/80 backdrop-blur-xs border-b border-border p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold text-sm">Catatan Demo ({notes.length})</h3>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={resetDemo}
                  title="Reset Demo"
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </div>
              <Button
                className="w-full"
                size="sm"
                onClick={handleAddNote}
              >
                <Plus className="h-4 w-4 mr-2" />
                Catatan Baru
              </Button>
              {selectedLabel && (
                <Badge
                  variant="secondary"
                  className="cursor-pointer"
                  onClick={() => setSelectedLabel(null)}
                >
                  Filter: {selectedLabel} ✕
                </Badge>
              )}
            </div>

            {/* Notes List */}
            <div className="divide-y divide-border">
              {filteredNotes.map((note) => (
                <div
                  key={note.id}
                  className={cn(
                    "p-3 cursor-pointer transition-colors hover:bg-accent",
                    note.id === activeNoteId && "bg-accent border-l-4 border-primary"
                  )}
                  onClick={() => handleNoteSelect(note.id)}
                >
                  <div className="flex items-start justify-between mb-2">
                    <h4 className="font-medium text-sm truncate flex-1 flex items-center gap-1">
                      {note.pinned && <Pin className="h-3 w-3 text-primary fill-primary" />}
                      {note.title || 'Catatan Tanpa Judul'}
                    </h4>
                    <div className="flex gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          togglePinned(note.id);
                        }}
                        className="p-1 hover:bg-background rounded"
                        title={note.pinned ? "Lepas Sematan" : "Sematkan"}
                      >
                        {note.pinned ? (
                          <PinOff className="h-3 w-3" />
                        ) : (
                          <Pin className="h-3 w-3" />
                        )}
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeleteNote(note.id);
                        }}
                        className="p-1 hover:bg-background rounded text-destructive"
                        title="Delete"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                    {note.content || 'Belum ada isi'}
                  </p>
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">
                      {formatDate(note.timestamp)}
                    </span>
                    {note.labels.length > 0 && (
                      <div className="flex gap-1 flex-wrap">
                        {note.labels.map((label, i) => (
                          <Badge
                            key={i}
                            variant={selectedLabel === label ? "default" : "secondary"}
                            className="text-xs cursor-pointer"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleLabelClick(label);
                            }}
                          >
                            {label}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Main Editor Area */}
          <div className="flex-1 flex flex-col bg-background">
            {/* Editor Toolbar */}
            <div className="border-b border-border p-3 space-y-3">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowSidebar(!showSidebar)}
                  className="md:hidden"
                >
                  <Menu className="h-4 w-4" />
                </Button>
                <Input
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Judul catatan..."
                  className="flex-1 font-semibold"
                />
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleGenerateTitle}
                  disabled={!content || isGeneratingTitle}
                  title="Generate Title with AI (Ctrl+T)"
                >
                  {isGeneratingTitle ? (
                    <Sparkles className="h-4 w-4 animate-pulse" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                </Button>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-hide">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleGenerateLabels}
                  disabled={!content || isGeneratingLabels}
                  title="Generate Labels with AI (Ctrl+L)"
                >
                  {isGeneratingLabels ? (
                    <>
                      <Tag className="h-4 w-4 mr-2 animate-pulse" />
                      Menggenerate...
                    </>
                  ) : (
                    <>
                      <Tag className="h-4 w-4 mr-2" />
                      Generate Label
                    </>
                  )}
                </Button>

                {activeNote.labels.length > 0 && (
                  <div className="flex gap-1 flex-wrap">
                    {activeNote.labels.map((label, i) => (
                      <Badge key={i} variant="secondary" className="text-xs">
                        {label}
                      </Badge>
                    ))}
                  </div>
                )}

                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => togglePinned(activeNoteId)}
                  className="ml-auto"
                >
                  {activeNote.pinned ? (
                    <>
                      <PinOff className="h-4 w-4 mr-2" />
                      Lepas Sematan
                    </>
                  ) : (
                    <>
                      <Pin className="h-4 w-4 mr-2" />
                      Sematkan
                    </>
                  )}
                </Button>
              </div>
            </div>

            {/* Content Editor */}
            <div className="flex-1 p-4 overflow-y-auto">
              <textarea
                value={content}
                onChange={(e) => handleContentChange(e.target.value)}
                placeholder="Mulai menulis catatan Anda..."
                className="w-full h-full resize-none outline-hidden bg-transparent text-sm leading-relaxed"
                style={{ minHeight: '100%' }}
              />
            </div>

            {/* Footer */}
            <div className="border-t border-border p-3 bg-muted/30">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <div className="flex items-center gap-4">
                  <span>{content.length} karakter</span>
                  <span>{content.split(/\s+/).filter(w => w).length} kata</span>
                  <span>{notes.length} total catatan</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-3 w-3 text-green-500" />
                  <span>Tersimpan otomatis di browser</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default InteractiveDemo;
