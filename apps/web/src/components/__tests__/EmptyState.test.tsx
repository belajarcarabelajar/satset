import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest';
import EmptyState from '../EmptyState';
import { MemoryRouter } from 'react-router';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

vi.setConfig({ testTimeout: 45000 });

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
    return 'Gagal mentranskripsi audio';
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
        data: { size: 200 },
      });
    }
    if (this.onstop) {
      this.onstop();
    }
  });
}

describe('EmptyState Component - Robust TDD & Functional Audit Tests', () => {
  const mockOnCreateNote = vi.fn();
  const mockOnFileSelect = vi.fn();
  const mockOnVoiceTranscription = vi.fn();
  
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
    mockInvoke.mockResolvedValue({ data: { text: 'Halo, hasil transkripsi EmptyState!' }, error: null });
  });

  const renderComponent = (props = {}) => {
    return render(
      <MemoryRouter>
        <EmptyState
          onCreateNote={mockOnCreateNote}
          onFileSelect={mockOnFileSelect}
          onVoiceTranscription={mockOnVoiceTranscription}
          {...props}
        />
      </MemoryRouter>
    );
  };

  it('should render the default view with headers and correct options', () => {
    renderComponent();

    expect(screen.getByRole('heading', { name: /Satset Note-taking/i })).toBeInTheDocument();
    expect(screen.getByText(/Mulai catat idemu. Catatan tersimpan otomatis dan aman di cloud/i)).toBeInTheDocument();

    // Four main action grid buttons
    expect(screen.getByRole('button', { name: /Buat catatan teks baru/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mulai rekam suara/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Impor dari file dokumen/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Impor teks dari gambar \(OCR\)/i })).toBeInTheDocument();

    // Call-to-action buttons
    expect(screen.getByRole('button', { name: /Buat Catatan Baru/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Panduan Pemula/i })).toBeInTheDocument();
  });

  it('should conditionally render drop hint based on showDropHint prop', () => {
    const { rerender } = render(
      <MemoryRouter>
        <EmptyState onCreateNote={mockOnCreateNote} showDropHint={false} />
      </MemoryRouter>
    );
    expect(screen.queryByText(/Atau seret file & gambar langsung/i)).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <EmptyState onCreateNote={mockOnCreateNote} showDropHint={true} />
      </MemoryRouter>
    );
    expect(screen.getByText(/Atau seret file & gambar langsung ke halaman ini/i)).toBeInTheDocument();
  });

  it('should call onCreateNote when clicking Text button or Create New Note button', () => {
    renderComponent();

    const textBtn = screen.getByRole('button', { name: /Buat catatan teks baru/i });
    fireEvent.click(textBtn);
    expect(mockOnCreateNote).toHaveBeenCalledTimes(1);

    const ctaBtn = screen.getByRole('button', { name: /Buat Catatan Baru/i });
    fireEvent.click(ctaBtn);
    expect(mockOnCreateNote).toHaveBeenCalledTimes(2);
  });

  it('should handle successful inline voice recording and transcription', async () => {
    renderComponent();

    const voiceBtn = screen.getByRole('button', { name: /Mulai rekam suara/i });
    fireEvent.click(voiceBtn);

    await waitFor(() => {
      expect(mockGetUserMedia).toHaveBeenCalledWith({ audio: true });
      expect(MockMediaRecorder.instances.length).toBe(1);
    });

    const recorder = MockMediaRecorder.instances[0];
    expect(recorder.start).toHaveBeenCalled();

    // Check UI transitioned to "Merekam..." state
    const stopBtn = screen.getByRole('button', { name: /Berhenti merekam/i });
    expect(stopBtn).toBeInTheDocument();
    expect(screen.getByText('Merekam...')).toBeInTheDocument();

    // Stop recording
    fireEvent.click(stopBtn);

    expect(recorder.stop).toHaveBeenCalled();
    expect(mockStop).toHaveBeenCalled();

    // Expect processing state
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Sedang mentranskripsi/i })).toBeDisabled();
      expect(screen.getByText('Memproses...')).toBeInTheDocument();
    });

    // Transcription callback trigger verification
    await waitFor(() => {
      expect(mockInvoke).toHaveBeenCalledWith('transcribe-audio', expect.any(Object));
      expect(mockOnVoiceTranscription).toHaveBeenCalledWith('Halo, hasil transkripsi EmptyState!');
    });

    // Button re-enabled and state restored
    const restoredBtn = screen.getByRole('button', { name: /Mulai rekam suara/i });
    expect(restoredBtn).not.toBeDisabled();
    expect(screen.getByText('Suara')).toBeInTheDocument();
  });

  it('should handle inline microphone permission failure gracefully', async () => {
    mockGetUserMedia.mockRejectedValue(new Error('Mic permission denied'));
    renderComponent();

    const voiceBtn = screen.getByRole('button', { name: /Mulai rekam suara/i });
    fireEvent.click(voiceBtn);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Gagal merekam',
          description: 'Mic permission denied',
          variant: 'destructive',
        })
      );
    });

    const restoredBtn = screen.getByRole('button', { name: /Mulai rekam suara/i });
    expect(restoredBtn).not.toBeDisabled();
  });

  it('should handle inline transcription API errors gracefully', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('Transcription API connection error') });
    renderComponent();

    const voiceBtn = screen.getByRole('button', { name: /Mulai rekam suara/i });
    fireEvent.click(voiceBtn);
    await waitFor(() => expect(MockMediaRecorder.instances.length).toBe(1));

    const stopBtn = screen.getByRole('button', { name: /Berhenti merekam/i });
    fireEvent.click(stopBtn);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Transkripsi gagal',
          description: 'Transcription API connection error',
          variant: 'destructive',
        })
      );
    });

    const restoredBtn = screen.getByRole('button', { name: /Mulai rekam suara/i });
    expect(restoredBtn).not.toBeDisabled();
  });

  it('should handle document file selection and upload trigger', async () => {
    renderComponent();

    screen.getByRole('button', { name: /Impor dari file dokumen/i });
    
    // Create a mock document file
    const file = new File(['document content'], 'test.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    // File inputs are hidden. Get them by query selector or search hidden inputs
    const fileInput = document.querySelector('input[accept*=".docx"]') as HTMLInputElement;
    expect(fileInput).toBeInTheDocument();

    // Trigger file change event
    fireEvent.change(fileInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockOnFileSelect).toHaveBeenCalledWith(file);
    });
  });

  it('should handle image file selection for OCR processing trigger', async () => {
    renderComponent();

    screen.getByRole('button', { name: /Impor teks dari gambar/i });
    
    const file = new File(['image binary data'], 'test.png', {
      type: 'image/png',
    });

    const imageInput = document.querySelector('input[accept*="image/"]') as HTMLInputElement;
    expect(imageInput).toBeInTheDocument();

    fireEvent.change(imageInput, { target: { files: [file] } });

    await waitFor(() => {
      expect(mockOnFileSelect).toHaveBeenCalledWith(file);
    });
  });

  it('should stop recording and release tracks on component unmount', async () => {
    const { unmount } = render(
      <MemoryRouter>
        <EmptyState onCreateNote={mockOnCreateNote} onVoiceTranscription={mockOnVoiceTranscription} />
      </MemoryRouter>
    );

    const voiceBtn = screen.getByRole('button', { name: /Mulai rekam suara/i });
    fireEvent.click(voiceBtn);

    await waitFor(() => expect(MockMediaRecorder.instances.length).toBe(1));
    const recorder = MockMediaRecorder.instances[0];

    unmount();
    await act(async () => {});

    expect(recorder.stop).toHaveBeenCalled();
    expect(mockStop).toHaveBeenCalled();
    expect(mockInvoke).not.toHaveBeenCalled();
    expect(mockOnVoiceTranscription).not.toHaveBeenCalled();
  });

  it('stops the recording by itself once the five minute cap is reached', async () => {
    vi.useFakeTimers();
    try {
      renderComponent();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: /Mulai rekam suara/i }));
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
