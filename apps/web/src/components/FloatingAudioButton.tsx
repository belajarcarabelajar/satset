/**
 * @file FloatingAudioButton.tsx
 * @description Mobile-only floating action button that provides the same voice
 * recording and transcription workflow as `AudioRecorder`, but rendered as a
 * fixed circular button in the bottom-right corner of the screen.
 *
 * The component returns `null` on desktop (non-mobile) viewports.
 *
 * Key exports:
 * - `FloatingAudioButton` (default) — FAB rendered only when `useIsMobile()` is true
 *
 * Related modules:
 * - `AudioRecorder` — toolbar variant of the same recording functionality
 * - `supabase/functions/transcribe-audio` — backend transcription handler
 * - `@/hooks/use-mobile` — viewport-width mobile detection hook
 */

import { useState, useRef, useEffect } from 'react';
import { Mic, Square, Loader2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { supabase } from '@/integrations/supabase/client';
import { useIsMobile } from '@/hooks/use-mobile';
import { getSupabaseFunctionError } from '@/utils/errorUtils';

/** Longest recording sent to the paid transcription function. */
const MAX_RECORDING_MS = 5 * 60 * 1000;

/** Props for {@link FloatingAudioButton}. */
interface FloatingAudioButtonProps {
  /** Called with the transcribed text and the textarea cursor position when
   *  transcription completes successfully. */
  onTranscriptionComplete: (text: string, cursorPosition?: number) => void;
  /** Optional ref to the active textarea, used to capture the cursor position
   *  before recording begins. */
  textareaRef?: React.RefObject<HTMLTextAreaElement>;
}

/**
 * Mobile-only floating action button for voice recording and transcription.
 *
 * Positioned fixed at `bottom-12 right-6` and only rendered on mobile viewports
 * (checked via `useIsMobile()`).  Recording, state management, and upload logic
 * are identical to {@link AudioRecorder}.
 *
 * Visual states:
 * - **Idle** — blue circle with microphone icon
 * - **Recording** — red circle with stop icon
 * - **Transcribing** — dimmed circle with spinner
 *
 * @param props - See {@link FloatingAudioButtonProps}.
 */
const FloatingAudioButton = ({ onTranscriptionComplete, textareaRef }: FloatingAudioButtonProps) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cursorPositionRef = useRef<number | null>(null);
  const { toast } = useToast();
  const isMobile = useIsMobile();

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

  // Only show on mobile
  if (!isMobile) {
    return null;
  }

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
         
        console.log("[ERROR]",'[FloatingAudioButton] Error starting recording:', error);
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
         
        console.log("[ERROR]",'[FloatingAudioButton] Error transcribing audio:', error);
      }
      const errorMessage = await getSupabaseFunctionError(error, 'Could not transcribe audio');

      toast({
        title: 'Transcription failed',
        description: errorMessage,
        variant: 'destructive',
      });
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleClick = () => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  };

  return (
    <button
      onClick={handleClick}
      disabled={isTranscribing}
      className={`
        fixed bottom-12 right-6 z-50
        w-16 h-16 rounded-full shadow-lg
        flex items-center justify-center
        transition-all duration-200
        touch-manipulation
        ${isRecording
          ? 'bg-red-500 hover:bg-red-600 active:bg-red-700'
          : 'bg-blue-500 hover:bg-blue-600 active:bg-blue-700'
        }
        ${isTranscribing ? 'opacity-50 cursor-not-allowed' : 'opacity-100'}
        disabled:opacity-50 disabled:cursor-not-allowed
      `}
      style={{
        WebkitTapHighlightColor: 'transparent',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)'
      }}
      aria-label={isRecording ? 'Stop recording' : 'Start voice recording'}
    >
      {isTranscribing ? (
        <Loader2 className="w-8 h-8 text-white animate-spin" />
      ) : isRecording ? (
        <Square className="w-7 h-7 text-white fill-white" />
      ) : (
        <Mic className="w-8 h-8 text-white" />
      )}
    </button>
  );
};

export default FloatingAudioButton;
