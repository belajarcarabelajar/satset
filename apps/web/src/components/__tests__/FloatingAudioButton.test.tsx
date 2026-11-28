import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import FloatingAudioButton from '../FloatingAudioButton';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Mock mobile detection hook
const mockUseIsMobile = vi.fn();
vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => mockUseIsMobile(),
}));

// Mock toast hook
const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}));

// Mock Supabase client
const mockInvoke = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => mockInvoke(...args),
    },
  },
}));

// Mock error utilities
vi.mock('@/utils/errorUtils', () => ({
  getSupabaseFunctionError: vi.fn().mockImplementation((error) => {
    if (error && error.message) return error.message;
    return 'Could not transcribe audio';
  }),
}));

// Setup MediaRecorder and mediaDevices Mocking
class MockMediaRecorder {
  static instances: MockMediaRecorder[] = [];
  stream: unknown;
  options: unknown;
  state: 'inactive' | 'recording' = 'inactive';
  ondataavailable: ((event: { data: { size: number } }) => void) | null = null;
  onstop: (() => void) | null = null;

  constructor(stream: unknown, options: unknown) {
    this.stream = stream;
    this.options = options;
    MockMediaRecorder.instances.push(this);
  }

  start = vi.fn().mockImplementation(() => {
    this.state = 'recording';
  });

  stop = vi.fn().mockImplementation(() => {
    this.state = 'inactive';
    if (this.ondataavailable) {
      this.ondataavailable({
        data: { size: 100 }, // chunk of audio data
      });
    }
    if (this.onstop) {
      this.onstop();
    }
  });
}

describe('FloatingAudioButton Component - Robust TDD & Functional Audit Tests', () => {
  const mockOnTranscriptionComplete = vi.fn();
  const mockStop = vi.fn();
  const mockGetTracks = vi.fn(() => [{ stop: mockStop }]);
  const mockStream = { getTracks: mockGetTracks };
  const mockGetUserMedia = vi.fn();

  let originalMediaRecorder: typeof MediaRecorder;
  let originalMediaDevices: typeof navigator.mediaDevices;

  beforeAll(() => {
    originalMediaRecorder = global.MediaRecorder;
    global.MediaRecorder = MockMediaRecorder as unknown as typeof MediaRecorder;

    originalMediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: (...args: unknown[]) => mockGetUserMedia(...args),
      },
      writable: true,
      configurable: true,
    });

    // Silence error logs inside tests
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterAll(() => {
    global.MediaRecorder = originalMediaRecorder;
    Object.defineProperty(navigator, 'mediaDevices', {
      value: originalMediaDevices,
      writable: true,
      configurable: true,
    });
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    MockMediaRecorder.instances = [];
    mockUseIsMobile.mockReturnValue(true); // default to mobile view in tests
    mockGetUserMedia.mockResolvedValue(mockStream);
    mockInvoke.mockResolvedValue({ data: { text: 'Hello, this is transcribed text!' }, error: null });
  });

  it('should return null when rendered on non-mobile viewport', () => {
    mockUseIsMobile.mockReturnValue(false);
    const { container } = render(
      <FloatingAudioButton onTranscriptionComplete={mockOnTranscriptionComplete} />
    );
    expect(container.firstChild).toBeNull();
  });

  it('should render correct icon and aria-label in idle state when on mobile viewport', () => {
    render(<FloatingAudioButton onTranscriptionComplete={mockOnTranscriptionComplete} />);

    const button = screen.getByRole('button', { name: /Start voice recording/i });
    expect(button).toBeInTheDocument();
    expect(button).not.toBeDisabled();
  });

  it('should handle successful recording flow and trigger transcription', async () => {
    render(<FloatingAudioButton onTranscriptionComplete={mockOnTranscriptionComplete} />);

    const button = screen.getByRole('button', { name: /Start voice recording/i });
    
    // Step 1: Start recording
    fireEvent.click(button);

    await waitFor(() => {
      expect(mockGetUserMedia).toHaveBeenCalledWith({ audio: true });
      expect(MockMediaRecorder.instances.length).toBe(1);
    });

    const recorderInstance = MockMediaRecorder.instances[0];
    expect(recorderInstance.start).toHaveBeenCalled();

    // Check UI has updated to show "Stop recording" state
    const stopButton = screen.getByRole('button', { name: /Stop recording/i });
    expect(stopButton).toBeInTheDocument();

    // Step 2: Stop recording
    fireEvent.click(stopButton);

    expect(recorderInstance.stop).toHaveBeenCalled();
    expect(mockStop).toHaveBeenCalled();

    // Check UI transitioned to transcribing state (disabled button)
    await waitFor(() => {
      const transcribingButton = screen.getByRole('button');
      expect(transcribingButton).toBeDisabled();
    });

    // Step 3: Transcription completes successfully
    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('transcribe-audio', expect.any(Object));
      expect(mockOnTranscriptionComplete).toHaveBeenCalledWith(
        'Hello, this is transcribed text!',
        undefined
      );
    });

    // Expect button to be re-enabled after transcription finished
    const reEnabledButton = screen.getByRole('button', { name: /Start voice recording/i });
    expect(reEnabledButton).not.toBeDisabled();
  });

  it('should handle microphone permission rejection and show destructive toast', async () => {
    mockGetUserMedia.mockRejectedValue(new Error('Permission denied'));

    render(<FloatingAudioButton onTranscriptionComplete={mockOnTranscriptionComplete} />);

    const button = screen.getByRole('button', { name: /Start voice recording/i });
    fireEvent.click(button);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Recording failed',
          description: 'Permission denied',
          variant: 'destructive',
        })
      );
    });

    // Check button returns to idle state and is not disabled
    const idleButton = screen.getByRole('button', { name: /Start voice recording/i });
    expect(idleButton).not.toBeDisabled();
  });

  it('should handle transcription failure and display failure toast', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('Transcription API failed') });

    render(<FloatingAudioButton onTranscriptionComplete={mockOnTranscriptionComplete} />);

    const button = screen.getByRole('button', { name: /Start voice recording/i });
    
    // Start recording
    fireEvent.click(button);
    await waitFor(() => expect(MockMediaRecorder.instances.length).toBe(1));

    // Stop recording to fire transcription
    const stopButton = screen.getByRole('button', { name: /Stop recording/i });
    fireEvent.click(stopButton);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Transcription failed',
          description: 'Transcription API failed',
          variant: 'destructive',
        })
      );
    });

    // Check button returns to idle state and not disabled
    const idleButton = screen.getByRole('button', { name: /Start voice recording/i });
    expect(idleButton).not.toBeDisabled();
  });

  it('should capture cursor position from textarea and pass to onTranscriptionComplete', async () => {
    const mockTextarea = document.createElement('textarea');
    mockTextarea.value = 'Existing mobile content';
    // Set caret position at index 9
    mockTextarea.selectionStart = 9;
    mockTextarea.selectionEnd = 9;
    
    const textareaRef = { current: mockTextarea };

    render(
      <FloatingAudioButton 
        onTranscriptionComplete={mockOnTranscriptionComplete} 
        textareaRef={textareaRef} 
      />
    );

    const button = screen.getByRole('button', { name: /Start voice recording/i });
    
    // Start recording
    fireEvent.click(button);
    await waitFor(() => expect(MockMediaRecorder.instances.length).toBe(1));

    // Stop recording
    const stopButton = screen.getByRole('button', { name: /Stop recording/i });
    fireEvent.click(stopButton);

    await waitFor(() => {
      expect(mockOnTranscriptionComplete).toHaveBeenCalledWith(
        'Hello, this is transcribed text!',
        9
      );
    });
  });

  it('should stop recording and release tracks on component unmount', async () => {
    const { unmount } = render(
      <FloatingAudioButton onTranscriptionComplete={mockOnTranscriptionComplete} />
    );

    const button = screen.getByRole('button', { name: /Start voice recording/i });
    fireEvent.click(button);

    await waitFor(() => expect(MockMediaRecorder.instances.length).toBe(1));
    const recorderInstance = MockMediaRecorder.instances[0];

    // Unmount while recording is active
    unmount();
    await act(async () => {});

    expect(recorderInstance.stop).toHaveBeenCalled();
    expect(mockStop).toHaveBeenCalled();
    expect(mockInvoke).not.toHaveBeenCalled();
  });

  it('stops the recording by itself once the five minute cap is reached', async () => {
    vi.useFakeTimers();
    try {
      render(<FloatingAudioButton onTranscriptionComplete={mockOnTranscriptionComplete} />);
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Start voice recording/i }));
      });
      expect(MockMediaRecorder.instances.length).toBe(1);
      const recorder = MockMediaRecorder.instances[0];

      await act(async () => {
        vi.advanceTimersByTime(5 * 60 * 1000 - 1);
      });
      expect(recorder.stop).not.toHaveBeenCalled();

      await act(async () => {
        vi.advanceTimersByTime(1);
      });
      expect(recorder.stop).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
