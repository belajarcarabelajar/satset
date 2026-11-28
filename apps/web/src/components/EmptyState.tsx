/**
 * @file EmptyState.tsx
 * @description Full-page empty state shown when the user has no notes yet.
 * Provides quick-start actions: create a text note, record voice, import a file,
 * or import an image via OCR.  Each action is powered by inline file-input or
 * audio-recording logic that mirrors the behaviour of the main note editor.
 *
 * Key exports:
 * - `EmptyState` (default) — landing screen for an empty notes list
 *
 * Related modules:
 * - `AudioRecorder` / `FloatingAudioButton` — shared audio-transcription pattern
 * - `supabase/functions/transcribe-audio` — backend transcription handler
 * - `@/hooks/useNotes` — creates the first note via `onCreateNote`
 */

import { useState, useRef, useEffect } from 'react';
import { Button } from "@/components/ui/button";
import { Link } from "react-router";
import { BookOpen, FileText, Mic, Image as ImageIcon, PenLine, Square, Loader2 } from "lucide-react";
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { getSupabaseFunctionError } from '@/utils/errorUtils';

/** Longest recording sent to the paid transcription function. */
const MAX_RECORDING_MS = 5 * 60 * 1000;

/** Props for {@link EmptyState}. */
interface EmptyStateProps {
  /** Called when the user wants to create a blank text note. */
  onCreateNote: () => void;
  /** Called with the selected `File` when the user picks a file or image to import. */
  onFileSelect?: (file: File) => void;
  /** Called with the transcribed text after a successful voice recording. */
  onVoiceTranscription?: (text: string) => void;
  /** When `true`, displays a drag-and-drop hint below the action grid (desktop only). */
  showDropHint?: boolean;
}

/**
 * Full-page empty state displayed when the user has no notes.
 *
 * Renders a 2×2 (mobile) / 4-column (desktop) grid of quick-start action buttons:
 * text, voice, file import, and image (OCR) import.  Voice recording replicates the
 * logic from `AudioRecorder` inline so the empty state works independently without
 * requiring the full editor to be mounted.
 *
 * @param props - See {@link EmptyStateProps}.
 */
const EmptyState = ({ onCreateNote, onFileSelect, onVoiceTranscription, showDropHint = false }: EmptyStateProps) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [processingType, setProcessingType] = useState<'file' | 'image' | null>(null);
  const { toast } = useToast();

  // Cleanup on unmount — stop recording and release microphone
  useEffect(() => {
    return () => {
      if (maxDurationTimerRef.current) clearTimeout(maxDurationTimerRef.current);
      if (mediaRecorderRef.current) {
        // Detach handlers first so stopping here never starts a paid transcription after unmount.
        mediaRecorderRef.current.ondataavailable = null;
        mediaRecorderRef.current.onstop = null;
        audioChunksRef.current = [];
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
        mediaRecorderRef.current.stream?.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const handleFileClick = () => {
    if (onFileSelect) {
      fileInputRef.current?.click();
    } else {
      onCreateNote();
    }
  };

  const handleImageClick = () => {
    if (onFileSelect) {
      imageInputRef.current?.click();
    } else {
      onCreateNote();
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>, type: 'file' | 'image') => {
    const file = e.target.files?.[0];
    if (file && onFileSelect) {
      setProcessingType(type);
      try {
        await onFileSelect(file);
      } finally {
        setProcessingType(null);
      }
    }
    e.target.value = '';
  };

  // --- Voice recording & transcription (mirrors AudioRecorder logic) ---

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream, {
        mimeType: 'audio/webm;codecs=opus'
      });

      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        stream.getTracks().forEach(track => track.stop());
        await transcribeAudio(audioBlob);
      };

      mediaRecorderRef.current = mediaRecorder;
      mediaRecorder.start();
      setIsRecording(true);
      maxDurationTimerRef.current = setTimeout(() => {
        maxDurationTimerRef.current = null;
        if (mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
          setIsRecording(false);
        }
      }, MAX_RECORDING_MS);
    } catch (error) {
      if (import.meta.env.DEV) {

        console.log("[ERROR]", '[EmptyState] Error starting recording:', error);
      }
      toast({
        title: 'Gagal merekam',
        description: error instanceof Error ? error.message : 'Tidak dapat mengakses mikrofon',
        variant: 'destructive',
      });
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      if (maxDurationTimerRef.current) {
        clearTimeout(maxDurationTimerRef.current);
        maxDurationTimerRef.current = null;
      }
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
  };

  const transcribeAudio = async (audioBlob: Blob) => {
    setIsTranscribing(true);

    try {
      const formData = new FormData();
      formData.append('file', audioBlob, 'recording.webm');

      const { data, error } = await supabase.functions.invoke('transcribe-audio', {
        body: formData,
      });

      if (error) throw error;

      if (data?.text && onVoiceTranscription) {
        onVoiceTranscription(data.text);
      } else if (data?.text) {
        // Fallback if no callback: just create a note
        onCreateNote();
      } else {
        throw new Error('Tidak ada teks transkripsi yang diterima');
      }
    } catch (error) {
      if (import.meta.env.DEV) {

        console.log("[ERROR]", '[EmptyState] Error transcribing audio:', error);
      }
      const errorMessage = await getSupabaseFunctionError(error, 'Gagal mentranskripsi audio');

      toast({
        title: 'Transkripsi gagal',
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleVoiceClick = () => {
    if (isTranscribing) return;
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  // Determine voice button styles based on state
  const getVoiceButtonClasses = () => {
    if (isTranscribing) {
      return 'flex flex-col items-center gap-2 p-4 rounded-xl border border-gray-200 dark:border-gray-800 opacity-60 cursor-wait';
    }
    if (isRecording) {
      return 'flex flex-col items-center gap-2 p-4 rounded-xl border-2 border-red-500 dark:border-red-400 bg-red-50 dark:bg-red-950/30 animate-pulse cursor-pointer';
    }
    return 'flex flex-col items-center gap-2 p-4 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-all duration-200 group cursor-pointer';
  };

  return (
    <div className="flex flex-col items-center justify-center h-full flex-1 p-8" role="main">
      <h1 className="text-2xl font-medium mb-2">Satset Note-taking</h1>
      <p className="text-gray-500 dark:text-gray-400 mb-8 text-center max-w-md">
        Mulai catat idemu. Catatan tersimpan otomatis dan aman di cloud.
      </p>

      {/* Input method options */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6 max-w-md w-full">
        <button
          onClick={onCreateNote}
          className="flex flex-col items-center gap-2 p-4 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-all duration-200 group cursor-pointer"
          aria-label="Buat catatan teks baru"
        >
          <PenLine className="h-6 w-6 text-gray-400 group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors" />
          <span className="text-xs text-gray-500 dark:text-gray-400 group-hover:text-gray-700 dark:group-hover:text-gray-200 transition-colors">Teks</span>
        </button>

        <button
          onClick={handleVoiceClick}
          disabled={isTranscribing}
          className={getVoiceButtonClasses()}
          title={isRecording ? 'Klik untuk berhenti merekam' : isTranscribing ? 'Sedang mentranskripsi...' : 'Mulai rekam suara'}
          aria-label={isRecording ? 'Berhenti merekam' : isTranscribing ? 'Sedang mentranskripsi' : 'Mulai rekam suara'}
        >
          {isTranscribing ? (
            <Loader2 className="h-6 w-6 text-gray-400 animate-spin" />
          ) : isRecording ? (
            <Square className="h-6 w-6 text-red-500 fill-red-500" />
          ) : (
            <Mic className="h-6 w-6 text-gray-400 group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors" />
          )}
          <span className={`text-xs ${isRecording
            ? 'text-red-500 dark:text-red-400 font-medium'
            : isTranscribing
              ? 'text-gray-400 dark:text-gray-500'
              : 'text-gray-500 dark:text-gray-400 group-hover:text-gray-700 dark:group-hover:text-gray-200 transition-colors'
            }`}>
            {isRecording ? 'Merekam...' : isTranscribing ? 'Memproses...' : 'Suara'}
          </span>
        </button>

        <button
          onClick={handleFileClick}
          disabled={processingType !== null}
          className="flex flex-col items-center gap-2 p-4 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-all duration-200 group cursor-pointer disabled:opacity-50 disabled:cursor-wait"
          aria-label="Impor dari file dokumen"
        >
          {processingType === 'file' ? (
            <Loader2 className="h-6 w-6 text-gray-400 animate-spin" />
          ) : (
            <FileText className="h-6 w-6 text-gray-400 group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors" />
          )}
          <span className="text-xs text-gray-500 dark:text-gray-400 group-hover:text-gray-700 dark:group-hover:text-gray-200 transition-colors">
            {processingType === 'file' ? 'Memproses...' : 'File'}
          </span>
        </button>

        <button
          onClick={handleImageClick}
          disabled={processingType !== null}
          className="flex flex-col items-center gap-2 p-4 rounded-xl border border-gray-200 dark:border-gray-800 hover:border-blue-500 dark:hover:border-blue-400 hover:bg-gray-50 dark:hover:bg-gray-900/50 transition-all duration-200 group cursor-pointer disabled:opacity-50 disabled:cursor-wait"
          aria-label="Impor teks dari gambar (OCR)"
        >
          {processingType === 'image' ? (
            <Loader2 className="h-6 w-6 text-gray-400 animate-spin" />
          ) : (
            <ImageIcon className="h-6 w-6 text-gray-400 group-hover:text-blue-500 dark:group-hover:text-blue-400 transition-colors" />
          )}
          <span className="text-xs text-gray-500 dark:text-gray-400 group-hover:text-gray-700 dark:group-hover:text-gray-200 transition-colors">
            {processingType === 'image' ? 'Memproses...' : 'Gambar'}
          </span>
        </button>
      </div>

      {/* Drag-and-drop hint — shown on desktop only */}
      {showDropHint && (
        <p className="text-xs text-gray-400 dark:text-gray-600 mb-6 text-center">
          Atau seret file & gambar langsung ke halaman ini
        </p>
      )}

      <div className="flex flex-col sm:flex-row gap-3">
        <Button onClick={onCreateNote} size="lg">
          Buat Catatan Baru
        </Button>
        <Button variant="outline" size="lg" className="gap-2" asChild>
          <Link to="/beginner-guide">
            <BookOpen className="h-5 w-5" />
            Panduan Pemula
          </Link>
        </Button>
      </div>

      {/* Hidden file inputs for click-to-browse (desktop only) */}
      {onFileSelect && (
        <>
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            accept=".txt,.md,.csv,.json,.xml,.html,.pdf,.docx,.xlsx,.pptx,.eml"
            onChange={(e) => handleFileChange(e, 'file')}
            aria-hidden="true"
          />
          <input
            ref={imageInputRef}
            type="file"
            className="hidden"
            accept="image/jpeg,image/png,image/gif,image/webp"
            onChange={(e) => handleFileChange(e, 'image')}
            aria-hidden="true"
          />
        </>
      )}
    </div>
  );
};

export default EmptyState;
