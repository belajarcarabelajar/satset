import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AudioRecorder from '../AudioRecorder';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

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
vi.mock('@/utils/errorUtils', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/errorUtils')>()),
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

describe('AudioRecorder Component - Robust TDD & Functional Audit Tests', () => {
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
    mockGetUserMedia.mockResolvedValue(mockStream);
    mockInvoke.mockResolvedValue({ data: { text: 'Hello, this is a test recording!' }, error: null });
  });

  it('should render the start voice recording button with correct aria-label and icon', () => {
    render(<AudioRecorder onTranscriptionComplete={mockOnTranscriptionComplete} />);

    const button = screen.getByRole('button', { name: /Start voice recording/i });
    expect(button).toBeInTheDocument();
    expect(button).not.toBeDisabled();
    expect(button).toHaveAttribute('title', 'Start voice recording (Ctrl+/)');
  });

  it('should handle successful recording flow and trigger transcription', async () => {
    render(<AudioRecorder onTranscriptionComplete={mockOnTranscriptionComplete} />);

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
    expect(stopButton).toHaveAttribute('title', 'Stop recording (Ctrl+/)');

    // Step 2: Stop recording
    fireEvent.click(stopButton);

    expect(recorderInstance.stop).toHaveBeenCalled();
    expect(mockStop).toHaveBeenCalled();

    // Check UI transitioned to transcribing loader
    await waitFor(() => {
      const transcribingButton = screen.getByRole('button');
      expect(transcribingButton).toBeDisabled();
      expect(screen.getByLabelText(/Start voice recording/i)).toBeInTheDocument(); // button resets aria-label on transcribing state disablement or shows loader
    });

    // Step 3: Transcription completes successfully
    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('transcribe-audio', expect.any(Object));
      expect(mockOnTranscriptionComplete).toHaveBeenCalledWith(
        'Hello, this is a test recording!',
        undefined
      );
    });
    
    // Expect button to be re-enabled
    const reEnabledButton = screen.getByRole('button', { name: /Start voice recording/i });
    expect(reEnabledButton).not.toBeDisabled();
  });

  it('should handle microphone permission rejection and show destructive toast', async () => {
    mockGetUserMedia.mockRejectedValue(new Error('Permission denied'));

    render(<AudioRecorder onTranscriptionComplete={mockOnTranscriptionComplete} />);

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

    // Check button returns to idle state
    const idleButton = screen.getByRole('button', { name: /Start voice recording/i });
    expect(idleButton).not.toBeDisabled();
  });

  it('should handle transcription failure and display failure toast', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('Transcription API failed') });

    render(<AudioRecorder onTranscriptionComplete={mockOnTranscriptionComplete} />);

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

  it.each([
    ['no_speech', 'No speech was heard in the recording. Try again a little closer to the microphone.'],
    ['ai_unconfigured', 'Voice transcription is not available right now. Please try again later.'],
  ])('explains the %s error from the server in plain words', async (code, description) => {
    // The client shim returns a plain { message } whose message is the JSON error body.
    mockInvoke.mockResolvedValue({ data: null, error: { message: JSON.stringify({ error: 'x', code }) } });

    render(<AudioRecorder onTranscriptionComplete={mockOnTranscriptionComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /Start voice recording/i }));
    await waitFor(() => expect(MockMediaRecorder.instances.length).toBe(1));
    fireEvent.click(screen.getByRole('button', { name: /Stop recording/i }));

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Transcription failed', description, variant: 'destructive' })
      );
    });
  });

  it('should capture cursor position from textarea and pass to onTranscriptionComplete', async () => {
    const mockTextarea = document.createElement('textarea');
    mockTextarea.value = 'Existing content';
    // Set caret position at index 8
    mockTextarea.selectionStart = 8;
    mockTextarea.selectionEnd = 8;
    
    const textareaRef = { current: mockTextarea };

    render(
      <AudioRecorder 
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
        'Hello, this is a test recording!',
        8
      );
    });
  });

  it('should support keyboard shortcut Ctrl+/ to toggle recording state', async () => {
    render(<AudioRecorder onTranscriptionComplete={mockOnTranscriptionComplete} />);

    // Press Ctrl + /
    fireEvent.keyDown(window, { ctrlKey: true, key: '/' });

    await waitFor(() => {
      expect(mockGetUserMedia).toHaveBeenCalled();
      expect(screen.getByRole('button', { name: /Stop recording/i })).toBeInTheDocument();
    });

    // Press Ctrl + / again to stop recording
    fireEvent.keyDown(window, { ctrlKey: true, key: '/' });

    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalled();
      expect(mockOnTranscriptionComplete).toHaveBeenCalled();
    });
  });
  
  it('should support keyboard shortcut Cmd+/ on MacOS to toggle recording state', async () => {
    render(<AudioRecorder onTranscriptionComplete={mockOnTranscriptionComplete} />);

    // Press Cmd + / (metaKey)
    fireEvent.keyDown(window, { metaKey: true, key: '/' });

    await waitFor(() => {
      expect(mockGetUserMedia).toHaveBeenCalled();
      expect(screen.getByRole('button', { name: /Stop recording/i })).toBeInTheDocument();
    });
  });

  it('stops the recording by itself once the five minute cap is reached', async () => {
    vi.useFakeTimers();
    try {
      render(<AudioRecorder onTranscriptionComplete={mockOnTranscriptionComplete} />);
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

  it('never sends the recording to transcription when unmounted mid-recording', async () => {
    const { unmount } = render(<AudioRecorder onTranscriptionComplete={mockOnTranscriptionComplete} />);
    fireEvent.click(screen.getByRole('button', { name: /Start voice recording/i }));
    await waitFor(() => expect(MockMediaRecorder.instances.length).toBe(1));
    const recorder = MockMediaRecorder.instances[0];

    unmount();
    await act(async () => {});

    expect(recorder.stop).toHaveBeenCalled();
    expect(mockStop).toHaveBeenCalled();
    expect(mockInvoke).not.toHaveBeenCalled();
  });
});
