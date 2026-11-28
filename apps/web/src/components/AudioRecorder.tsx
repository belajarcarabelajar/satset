/**
 * @file AudioRecorder.tsx
 * @description Inline audio-recording button that captures microphone input, uploads
 * the resulting WebM blob to the `transcribe-audio` Supabase Edge Function, and
 * delivers the transcription text to the parent via a callback.
 *
 * Key exports:
 * - `AudioRecorder` (default) — icon button used inside the note-editor toolbar
 *
 * Related modules:
 * - `FloatingAudioButton` — mobile-only floating variant of the same functionality
 * - `supabase/functions/transcribe-audio` — backend transcription handler
 * - `@/utils/errorUtils` — normalises Supabase function error messages
 */

import { useState, useRef, useEffect } from 'react';
import { Mic, Square, Loader2 } from 'lucide-react';
import { Button } from './ui/button';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { functionErrorCode, getSupabaseFunctionError } from '@/utils/errorUtils';

/** Longest recording sent to the paid transcription function. */
const MAX_RECORDING_MS = 5 * 60 * 1000;

/** Plain-words toasts for the transcribe-audio error codes a user can act on. */
const TRANSCRIBE_ERROR_TEXT: Record<string, string> = {
  no_speech: 'No speech was heard in the recording. Try again a little closer to the microphone.',
  ai_unconfigured: 'Voice transcription is not available right now. Please try again later.',
};

/** Props for {@link AudioRecorder}. */
interface AudioRecorderProps {
  /** Callback invoked with the transcribed text and the textarea cursor position
   *  that was active when recording started (so text can be inserted at the caret). */
  onTranscriptionComplete: (text: string, cursorPosition?: number) => void;
  /** Optional ref to the active textarea; used to capture the cursor position
   *  before recording begins so the transcription is inserted at the right place. */
  textareaRef?: React.RefObject<HTMLTextAreaElement>;
}

/**
 * Inline microphone button for the note-editor toolbar.
 *
 * Renders a single icon button that toggles between idle / recording / transcribing
 * states.  Recording uses the MediaRecorder API (audio/webm+opus).  When stopped,
 * the audio blob is sent to the `transcribe-audio` Edge Function and the resulting
 * text is delivered via `onTranscriptionComplete`.
 *
 * The keyboard shortcut **Ctrl + /** (or **Cmd + /** on macOS) toggles recording
 * while the component is mounted.
 *
 * @param props - See {@link AudioRecorderProps}.
 */
const AudioRecorder = ({ onTranscriptionComplete, textareaRef }: AudioRecorderProps) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cursorPositionRef = useRef<number | null>(null);
  const { toast } = useToast();


  useEffect(() => {
    // Cleanup on unmount - stop recording and release media streams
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
        // Stop all media stream tracks to release microphone
        mediaRecorderRef.current.stream?.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const startRecording = async () => {
    try {
      // Save cursor position BEFORE recording starts
      if (textareaRef?.current) {
        cursorPositionRef.current = textareaRef.current.selectionStart;
      }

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

        // Transcribe the audio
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
         
        console.log("[ERROR]", '[AudioRecorder] Error starting recording:', error);
      }
      // Only show toast for errors
      toast({
        title: 'Recording failed',
        description: error instanceof Error ? error.message : 'Could not access microphone',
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
      // Create form data
      const formData = new FormData();
      formData.append('file', audioBlob, 'recording.webm');

      // Call Supabase Edge Function
      const { data, error } = await supabase.functions.invoke('transcribe-audio', {
        body: formData,
      });

      if (error) {
        throw error;
      }

      if (data && data.text) {
        // Pass transcribed text and saved cursor position
        onTranscriptionComplete(data.text, cursorPositionRef.current ?? undefined);
        cursorPositionRef.current = null; // Reset after use
      } else {
        throw new Error('No transcription text received');
      }
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", '[AudioRecorder] Error transcribing audio:', error);
      }
      const errorMessage =
        TRANSCRIBE_ERROR_TEXT[functionErrorCode(error) ?? ''] ??
        (await getSupabaseFunctionError(error, 'Could not transcribe audio'));

      toast({
        title: 'Transcription failed',
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsTranscribing(false);
    }
  };

  // Keyboard shortcut: CTRL + / to toggle recording
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Check for CTRL + / (or CMD + / on Mac)
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();

        // Don't allow toggle while transcribing
        if (isTranscribing) return;

        // Toggle recording
        if (isRecording) {
          stopRecording();
        } else {
          startRecording();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isRecording, isTranscribing]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleClick = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  return (
    <Button
      data-tour="audio-recorder"
      onClick={handleClick}
      disabled={isTranscribing}
      variant="ghost"
      size="icon"
      className="p-2 hover:bg-gray-200 dark:hover:bg-gray-700 rounded min-w-[44px] min-h-[44px] touch-manipulation"
      title={isRecording ? 'Stop recording (Ctrl+/)' : 'Start voice recording (Ctrl+/)'}
      aria-label={isRecording ? 'Stop recording' : 'Start voice recording'}
      style={{ WebkitTapHighlightColor: 'transparent' }}
    >
      {isTranscribing ? (
        <Loader2 className="h-6 w-6 animate-spin" />
      ) : isRecording ? (
        <Square className="h-6 w-6 text-red-500 fill-red-500" />
      ) : (
        <Mic className="h-6 w-6" />
      )}
    </Button>
  );
};

export default AudioRecorder;
