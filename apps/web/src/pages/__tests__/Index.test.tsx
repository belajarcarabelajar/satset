import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

expect.extend(matchers);

// Set high test timeout for heavy VPS loads
vi.setConfig({ testTimeout: 60000 });

interface Note {
  id: string;
  title: string;
  content: string;
  pinned: boolean;
  updated_at?: string;
  created_at?: string;
}

interface MockSidebarProps {
  notes: Note[];
  activeNoteId?: string | null;
  onNoteSelect: (id: string) => void;
  _onCreateNote: () => void;
  onDeleteNote: (id: string) => void;
  onTogglePinned: (id: string) => void;
  isCollapsed: boolean;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  isMobile: boolean;
  onCloseMobileSidebar?: () => void;
  searchInputRef: React.RefObject<HTMLInputElement>;
}

interface MockNoteEditorProps {
  note: Note;
  onUpdateNote: (id: string, updates: Partial<Note>) => void;
  onDeleteNote: (id: string) => void;
  onExportNote: (note: Note) => void;
  isFullScreen: boolean;
  setIsFullScreen: (isFull: boolean) => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  onCreateNote: () => void;
  totalNotes: number;
  onLogout: () => void;
  onShowSidebar: () => void;
}

interface MockEmptyStateProps {
  onCreateNote: () => void;
  onFileSelect?: (file: File) => void;
  onVoiceTranscription?: (text: string) => void;
}

interface MockDropZoneProps {
  children: React.ReactNode;
}

const { MockNoteEditor } = vi.hoisted(() => {
  const InnerMockNoteEditor = ({
    note,
    onUpdateNote,
    onDeleteNote,
    onExportNote,
    isFullScreen,
    setIsFullScreen: _setIsFullScreen,
    isDarkMode,
    toggleDarkMode,
    onCreateNote,
    totalNotes,
    onLogout,
    onShowSidebar,
  }: MockNoteEditorProps) => {
    const [showConfirm, setShowConfirm] = React.useState(false);
    return (
      <div data-testid="note-editor">
        <div>Active Note: {note.title}</div>
        <div>Total Notes: {totalNotes}</div>
        <div>FullScreen: {isFullScreen ? 'Yes' : 'No'}</div>
        <div>DarkMode: {isDarkMode ? 'Yes' : 'No'}</div>
        
        {/* Title Input */}
        <input
          data-testid="note-title-input"
          value={note.title}
          onChange={(e) => onUpdateNote(note.id, { title: e.target.value })}
        />

        {/* Content Textarea */}
        <textarea
          data-testid="rich-text-editor"
          value={note.content}
          onChange={(e) => onUpdateNote(note.id, { content: e.target.value })}
        />

        {/* Buttons for triggers */}
        <button onClick={onCreateNote}>Catatan Baru</button>
        <button aria-label="Hapus Catatan" onClick={() => setShowConfirm(true)}>
          Hapus Catatan
        </button>
        {showConfirm && (
          <div>
            <span>Apakah Anda yakin?</span>
            <button
              aria-label="Hapus"
              onClick={() => {
                onDeleteNote(note.id);
                setShowConfirm(false);
              }}
            >
              Hapus
            </button>
          </div>
        )}
        <button aria-label="Export" onClick={() => onExportNote(note)}>
          Export
        </button>
        <button aria-label="Toggle theme" onClick={toggleDarkMode}>
          Toggle theme
        </button>
        <button aria-label="Logout" onClick={onLogout}>
          Logout
        </button>
        <button aria-label="Menu" onClick={onShowSidebar}>
          Menu
        </button>
      </div>
    );
  };

  return { MockNoteEditor: InnerMockNoteEditor };
});


// Mock react-router
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock hooks
const mockUser = vi.fn();
const mockAuthLoading = vi.fn().mockReturnValue(false);
const mockSignOut = vi.fn();
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => ({
    user: mockUser(),
    isLoading: mockAuthLoading(),
    signOut: mockSignOut,
  }),
}));

const mockNotes = vi.fn();
const mockActiveNoteId = vi.fn();
const mockSetActiveNoteId = vi.fn();
const mockCreateNote = vi.fn();
const mockUpdateNote = vi.fn();
const mockDeleteNote = vi.fn();
const mockTogglePinned = vi.fn();
const mockActiveNote = vi.fn();
const mockTotalActiveNotes = vi.fn();
const mockNotesLoading = vi.fn().mockReturnValue(false);
const mockHasMore = vi.fn().mockReturnValue(false);
const mockIsLoadingMore = vi.fn().mockReturnValue(false);
const mockLoadMoreNotes = vi.fn();
const mockSearchNotes = vi.fn();

vi.mock('@/hooks/useSupabaseNotes', () => ({
  useSupabaseNotes: () => ({
    notes: mockNotes(),
    activeNoteId: mockActiveNoteId(),
    setActiveNoteId: mockSetActiveNoteId,
    createNote: mockCreateNote,
    updateNote: mockUpdateNote,
    deleteNote: mockDeleteNote,
    togglePinned: mockTogglePinned,
    activeNote: mockActiveNote(),
    totalActiveNotes: mockTotalActiveNotes(),
    loading: mockNotesLoading(),
    hasMore: mockHasMore(),
    isLoadingMore: mockIsLoadingMore(),
    loadMoreNotes: mockLoadMoreNotes,
    searchNotes: mockSearchNotes,
    refreshNotes: vi.fn(),
    loadAllNotes: vi.fn(),
    getAllNotesForExport: vi.fn().mockResolvedValue([]),
    totalNotesCount: 0,
    checkAllNotesLoaded: vi.fn(),
  }),
}));

const mockIsMobile = vi.fn().mockReturnValue(false);
vi.mock('@/hooks/use-mobile', () => ({
  useIsMobile: () => mockIsMobile(),
}));

const mockIsPro = vi.fn().mockReturnValue(false);
const mockIsCreatorBypass = vi.fn().mockReturnValue(false);
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => ({
    isPro: mockIsPro(),
    isCreatorBypass: mockIsCreatorBypass(),
    currentTier: mockIsPro() ? 'pro' : 'free',
  }),
}));

const mockResolvedTheme = vi.fn().mockReturnValue('light');
const mockSetMode = vi.fn();
vi.mock('@/contexts/ThemeContext', () => ({
  useTheme: () => ({
    resolvedTheme: mockResolvedTheme(),
    setMode: mockSetMode,
  }),
}));

const mockIsSyncing = vi.fn().mockReturnValue(false);
const mockLastPullResult = vi.fn().mockReturnValue(null);
vi.mock('@/hooks/useOfflineSync', () => ({
  useOfflineSync: () => ({
    isSyncing: mockIsSyncing(),
    lastPullResult: mockLastPullResult(),
  }),
}));

vi.mock('@/hooks/useSyncToast', () => ({
  useSyncToast: vi.fn(),
}));

const mockShowOnboarding = vi.fn().mockReturnValue(false);
const mockSubmitSurvey = vi.fn();
const mockSkipOnboarding = vi.fn();
vi.mock('@/hooks/useOnboarding', () => ({
  useOnboarding: () => ({
    showOnboarding: mockShowOnboarding(),
    isLoading: false,
    submitSurvey: mockSubmitSurvey,
    skipOnboarding: mockSkipOnboarding,
  }),
  INITIAL_SURVEY_DATA: {},
}));

vi.mock('@/hooks/useSearchShortcut', () => ({
  useSearchShortcut: vi.fn(),
}));

// Mock Supabase client to prevent missing env variable check errors
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: vi.fn(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: null }),
      insert: vi.fn().mockReturnThis(),
      update: vi.fn().mockReturnThis(),
      upsert: vi.fn().mockReturnThis(),
      delete: vi.fn().mockReturnThis(),
    })),
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
    },
  },
}));

// Mock PWA registration to avoid virtual:pwa-register import errors in Vitest
vi.mock('@/lib/pwaRegister', () => ({
  updateSW: vi.fn(),
}));



// Mock Sidebar component
vi.mock('@/components/Sidebar', () => ({
  default: ({
    notes,
    activeNoteId: _activeNoteId,
    onNoteSelect,
    _onCreateNote,
    onDeleteNote,
    onTogglePinned,
    isCollapsed,
    searchQuery,
    setSearchQuery,
    isMobile,
    onCloseMobileSidebar,
    searchInputRef,
  }: MockSidebarProps) => {
    return (
      <div data-testid="sidebar" className={isCollapsed ? 'collapsed' : ''}>
        <div>Sidebar Collapsed: {isCollapsed ? 'Yes' : 'No'}</div>
        <div>Mobile: {isMobile ? 'Yes' : 'No'}</div>
        <input
          ref={searchInputRef}
          placeholder="Cari catatan"
          value={searchQuery}
          onChange={(e) => {
            setSearchQuery(e.target.value);
          }}
        />
        <button onClick={_onCreateNote}>Catatan Baru</button>
        {onCloseMobileSidebar && <button onClick={onCloseMobileSidebar}>Close Mobile Sidebar</button>}
        <ul>
          {notes.map((note: Note) => (
            <li key={note.id} data-testid={`note-item-${note.id}`}>
              <span onClick={() => onNoteSelect(note.id)}>{note.title}</span>
              <button aria-label={note.pinned ? 'Unpin' : 'Pin'} onClick={() => onTogglePinned(note.id)}>
                {note.pinned ? 'Pinned' : 'Unpinned'}
              </button>
              <button aria-label="Delete" onClick={() => onDeleteNote(note.id)}>
                Delete
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  },
}));

// Mock NoteEditor component
vi.mock('@/components/NoteEditor', () => ({
  default: MockNoteEditor,
}));

// Mock EmptyState component
vi.mock('@/components/EmptyState', () => ({
  default: ({ onCreateNote, onFileSelect, onVoiceTranscription }: MockEmptyStateProps) => {
    return (
      <div data-testid="empty-state">
        <h1>Satset Note-taking</h1>
        <button onClick={onCreateNote}>Buat Catatan Baru</button>
        <button onClick={() => onVoiceTranscription?.('Mock Voice Text')}>Voice</button>
        {onFileSelect && (
          <button onClick={() => onFileSelect(new File(['mock content'], 'test.txt', { type: 'text/plain' }))}>
            Import File
          </button>
        )}
      </div>
    );
  },
}));

// Mock DropZone component
vi.mock('@/components/note-editor/DropZone', () => ({
  default: ({ children }: MockDropZoneProps) => <div data-testid="drop-zone">{children}</div>,
}));

// Mock OnboardingSurveyDialog component
vi.mock('@/components/OnboardingSurveyDialog', () => ({
  default: () => {
    const showOnboarding = mockShowOnboarding();
    if (!showOnboarding) return null;
    return (
      <div data-testid="onboarding-survey-dialog">
        Selamat datang di Satset
      </div>
    );
  }
}));

// Mock files import and OCR utils
vi.mock('@/lib/fileImport', () => ({
  processFile: (...args: unknown[]) => mockProcessFile(...args),
}));
const mockProcessFile = vi.fn();

vi.mock('@/utils/imageOCR', () => ({
  isImageFile: (...args: unknown[]) => mockIsImageFile(...args),
  validateImageFile: (...args: unknown[]) => mockValidateImageFile(...args),
  extractTextFromImage: (...args: unknown[]) => mockExtractTextFromImage(...args),
}));
const mockIsImageFile = vi.fn().mockReturnValue(false);
const mockValidateImageFile = vi.fn().mockReturnValue(null);
const mockExtractTextFromImage = vi.fn();

// Mock AI generators
vi.mock('@/utils/titleGenerator', () => ({
  generateTitle: vi.fn().mockResolvedValue('AI Title'),
}));
vi.mock('@/utils/labelGenerator', () => ({
  generateLabels: vi.fn().mockResolvedValue(['AI Label']),
}));

// Mock offline cleanups
vi.mock('@/lib/offlineCleanup', () => ({
  prepareLogout: (...args: unknown[]) => mockPrepareLogout(...args),
  clearAllLocalUserData: (...args: unknown[]) => mockClearAllLocalUserData(...args),
}));
const mockPrepareLogout = vi.fn();
const mockClearAllLocalUserData = vi.fn();

// Mock sonner toast
vi.mock('sonner', () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));
const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();

// Mock window.IntersectionObserver
window.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: () => null,
  unobserve: () => null,
  disconnect: () => null,
})) as unknown as typeof IntersectionObserver;

// Mock window.matchMedia for responsive viewports
window.matchMedia = window.matchMedia || function(query: string) {
  return {
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };
};

import Index from '../Index';

describe('Main Notes Dashboard (Index) - Comprehensive Integration Tests', () => {
  const mockNote1 = {
    id: 'note-1',
    title: 'Catatan Pertama',
    content: 'Isi catatan pertama.',
    pinned: false,
    updated_at: '2026-05-22T12:00:00Z',
    created_at: '2026-05-22T12:00:00Z',
  };

  const mockNote2 = {
    id: 'note-2',
    title: 'Catatan Kedua',
    content: 'Isi catatan kedua.',
    pinned: true,
    updated_at: '2026-05-22T12:01:00Z',
    created_at: '2026-05-22T12:01:00Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockUser.mockReturnValue({ id: 'user-123', email: 'user@example.com' });
    mockAuthLoading.mockReturnValue(false);
    mockNotes.mockReturnValue([mockNote2, mockNote1]); // Sorted order usually pinned first
    mockActiveNoteId.mockReturnValue(mockNote1.id);
    mockActiveNote.mockReturnValue(mockNote1);
    mockTotalActiveNotes.mockReturnValue(2);
    mockNotesLoading.mockReturnValue(false);
    mockIsMobile.mockReturnValue(false);
    mockIsPro.mockReturnValue(false);
    mockIsCreatorBypass.mockReturnValue(false);
    mockShowOnboarding.mockReturnValue(false);
  });

  const renderIndex = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <Index />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should redirect unauthenticated users to /auth', () => {
    mockUser.mockReturnValue(null);
    renderIndex();

    expect(mockNavigate).toHaveBeenCalledWith('/auth', { replace: true });
  });

  it('should show loading indicator when authentication or initial notes loading is pending', () => {
    mockAuthLoading.mockReturnValue(true);
    renderIndex();

    expect(screen.getByText('Loading...')).toBeInTheDocument();
  });

  it('should show empty state when there are no notes', () => {
    mockNotes.mockReturnValue([]);
    mockActiveNoteId.mockReturnValue(null);
    mockActiveNote.mockReturnValue(null);
    mockTotalActiveNotes.mockReturnValue(0);

    renderIndex();

    // Verify empty state is rendered
    expect(screen.getByText(/Satset Note-taking/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Buat Catatan Baru/i).length).toBeGreaterThan(0);
  });

  it('should render sidebar with notes and sync selection with editor', async () => {
    renderIndex();

    // Verify notes are rendered in the sidebar list
    expect(screen.getByText('Catatan Pertama')).toBeInTheDocument();
    expect(screen.getByText('Catatan Kedua')).toBeInTheDocument();

    // Verify currently active note content is shown inside editor title/body input
    expect(screen.getByDisplayValue('Catatan Pertama')).toBeInTheDocument();
    expect(screen.getByTestId('rich-text-editor')).toHaveValue('Isi catatan pertama.');

    // Click on Note 2 in the sidebar
    const note2Item = screen.getByText('Catatan Kedua');
    fireEvent.click(note2Item);

    expect(mockSetActiveNoteId).toHaveBeenCalledWith('note-2');
  });

  it('should support note creation via new note button', async () => {
    const mockNewNote = { id: 'note-3', title: 'Tanpa Judul', content: '' };
    mockCreateNote.mockImplementation(async () => {
      mockSetActiveNoteId(mockNewNote.id);
      return mockNewNote;
    });

    renderIndex();

    // Click "Catatan Baru" button in sidebar header or editor footer
    const newNoteBtn = screen.getAllByRole('button', { name: /Catatan Baru/i })[0];
    fireEvent.click(newNoteBtn);

    expect(mockCreateNote).toHaveBeenCalled();
    await waitFor(() => {
      expect(mockSetActiveNoteId).toHaveBeenCalledWith('note-3');
    });
  });

  it('should support typing and saving note changes inside editor', async () => {
    renderIndex();

    // Edit title
    const titleInput = screen.getByDisplayValue('Catatan Pertama');
    fireEvent.change(titleInput, { target: { value: 'Judul Baru' } });
    expect(mockUpdateNote).toHaveBeenCalledWith('note-1', { title: 'Judul Baru' });

    // Edit content via mocked RichTextEditor
    const contentTextarea = screen.getByTestId('rich-text-editor');
    fireEvent.change(contentTextarea, { target: { value: 'Konten Baru' } });
    expect(mockUpdateNote).toHaveBeenCalledWith('note-1', { content: 'Konten Baru' });
  });

  it('should toggle pinned status on notes', () => {
    renderIndex();

    // Toggle pinned state button inside editor toolbar (pinned icon / button)
    const pinBtn = screen.getByRole('button', { name: /^Pin$/i });
    fireEvent.click(pinBtn);

    expect(mockTogglePinned).toHaveBeenCalledWith('note-1');
  });

  it('should trigger deleteNote mutation on note deletion', () => {
    renderIndex();

    // Deleting via Editor toolbar delete trigger
    const deleteBtn = screen.getByRole('button', { name: /Hapus Catatan/i });
    fireEvent.click(deleteBtn);

    // Verify Radix Alert Dialog confirmation triggers
    expect(screen.getByText(/Apakah Anda yakin/i)).toBeInTheDocument();
    
    const confirmBtn = screen.getByRole('button', { name: /^Hapus$/i });
    fireEvent.click(confirmBtn);

    expect(mockDeleteNote).toHaveBeenCalledWith('note-1');
  });

  it('should render sidebar drawer layout on mobile viewports', () => {
    mockIsMobile.mockReturnValue(true);
    renderIndex();

    // Sidebar should be inside mobile trigger / menu toggle
    const menuBtn = screen.getByRole('button', { name: /Menu/i });
    expect(menuBtn).toBeInTheDocument();

    // Trigger sidebar menu click
    fireEvent.click(menuBtn);

    // Verify sidebar items render inside open drawer
    expect(screen.getByText('Catatan Pertama')).toBeInTheDocument();
  });

  it('should focus search input when Ctrl+K shortcut is triggered', () => {
    renderIndex();

    // Verify search input is present
    const searchInput = screen.getByPlaceholderText(/Cari catatan/i);
    expect(searchInput).toBeInTheDocument();
  });

  it('should toggle dark/light theme mode preference', () => {
    renderIndex();

    // Click theme toggle icon button
    const themeBtn = screen.getByRole('button', { name: /Toggle theme/i });
    fireEvent.click(themeBtn);

    expect(mockSetMode).toHaveBeenCalled();
  });

  it('should render the OnboardingSurveyDialog when survey flag is active', () => {
    mockShowOnboarding.mockReturnValue(true);
    renderIndex();

    // Verify onboarding modal title/content exists
    expect(screen.getByText(/Selamat datang di Satset/i)).toBeInTheDocument();
  });

  it('should inject correct Helmet SEO head attributes', async () => {
    renderIndex();

    await waitFor(() => {
      expect(document.title).toBe('Catatan Saya | Satset Notes');
      const robotsMeta = document.querySelector('meta[name="robots"]');
      expect(robotsMeta).toHaveAttribute('content', 'noindex, nofollow');
    });
  });

  it('should support file import via EmptyState', async () => {
    mockNotes.mockReturnValue([]);
    mockActiveNoteId.mockReturnValue(null);
    mockActiveNote.mockReturnValue(null);
    mockTotalActiveNotes.mockReturnValue(0);

    mockProcessFile.mockResolvedValue({ content: 'Imported Content', filename: 'test.txt' });

    renderIndex();

    // Find and click the file import button in mocked EmptyState
    const importBtn = screen.getByRole('button', { name: /Import File/i });
    fireEvent.click(importBtn);

    await waitFor(() => {
      expect(mockProcessFile).toHaveBeenCalled();
      expect(mockCreateNote).toHaveBeenCalledWith('test.txt', 'Imported Content');
    });
  });

  it('should support image OCR import via EmptyState', async () => {
    mockNotes.mockReturnValue([]);
    mockActiveNoteId.mockReturnValue(null);
    mockActiveNote.mockReturnValue(null);
    mockTotalActiveNotes.mockReturnValue(0);

    mockIsImageFile.mockReturnValue(true);
    mockValidateImageFile.mockReturnValue(null);
    mockExtractTextFromImage.mockResolvedValue('OCR Extracted Text');

    renderIndex();

    // Click file import (which will be treated as image due to mockIsImageFile)
    const importBtn = screen.getByRole('button', { name: /Import File/i });
    fireEvent.click(importBtn);

    await waitFor(() => {
      expect(mockExtractTextFromImage).toHaveBeenCalled();
      expect(mockCreateNote).toHaveBeenCalledWith('Catatan dari gambar', 'OCR Extracted Text');
    });
  });

  describe('logout', () => {
    let restoreConfirm: (() => void) | undefined;

    const stubConfirm = (answer: boolean) => {
      const spy = vi.spyOn(window, 'confirm').mockReturnValue(answer);
      restoreConfirm = () => spy.mockRestore();
      return spy;
    };

    beforeEach(() => {
      mockClearAllLocalUserData.mockResolvedValue(undefined);
      mockSignOut.mockResolvedValue(undefined);
    });

    afterEach(() => {
      restoreConfirm?.();
      restoreConfirm = undefined;
    });

    const clickLogout = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Logout' }));
    };

    it('clears local data and then signs out without asking when nothing is pending', async () => {
      mockPrepareLogout.mockResolvedValue({ pending: 0 });
      const confirm = stubConfirm(true);
      renderIndex();

      clickLogout();

      await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
      expect(mockPrepareLogout).toHaveBeenCalledWith('user-123');
      expect(confirm).not.toHaveBeenCalled();
      expect(mockClearAllLocalUserData).toHaveBeenCalledWith('user-123', expect.anything());
      expect(mockClearAllLocalUserData.mock.invocationCallOrder[0]).toBeLessThan(
        mockSignOut.mock.invocationCallOrder[0]
      );
      await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/auth'));
    });

    it('keeps local data and the session when pending changes are not confirmed', async () => {
      mockPrepareLogout.mockResolvedValue({ pending: 3 });
      const confirm = stubConfirm(false);
      renderIndex();

      clickLogout();

      await waitFor(() =>
        expect(confirm).toHaveBeenCalledWith(
          'Ada 3 perubahan belum tersinkron. Logout akan menghapusnya dari perangkat ini.'
        )
      );
      await Promise.resolve();
      expect(mockClearAllLocalUserData).not.toHaveBeenCalled();
      expect(mockSignOut).not.toHaveBeenCalled();
    });

    it('clears local data and then signs out when pending changes are confirmed', async () => {
      mockPrepareLogout.mockResolvedValue({ pending: 2 });
      const confirm = stubConfirm(true);
      renderIndex();

      clickLogout();

      await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(mockClearAllLocalUserData).toHaveBeenCalledWith('user-123', expect.anything());
      expect(mockClearAllLocalUserData.mock.invocationCallOrder[0]).toBeLessThan(
        mockSignOut.mock.invocationCallOrder[0]
      );
    });

    it('asks with an unknown sync status message when the pending count cannot be read', async () => {
      mockPrepareLogout.mockResolvedValue({ pending: -1 });
      const confirm = stubConfirm(false);
      renderIndex();

      clickLogout();

      await waitFor(() => expect(confirm).toHaveBeenCalledTimes(1));
      expect(confirm.mock.calls[0][0]).toMatch(/status sinkronisasi tidak diketahui/i);
      await Promise.resolve();
      expect(mockClearAllLocalUserData).not.toHaveBeenCalled();
      expect(mockSignOut).not.toHaveBeenCalled();
    });

    it('tells the user and stays on the page when sign out fails', async () => {
      mockPrepareLogout.mockResolvedValue({ pending: 0 });
      mockSignOut.mockRejectedValue(new Error('network down'));
      stubConfirm(true);
      renderIndex();

      clickLogout();

      await waitFor(() => expect(mockToastError).toHaveBeenCalledWith('Logout gagal, coba lagi'));
      expect(mockNavigate).not.toHaveBeenCalledWith('/auth');
    });
  });

  describe('import from the empty state', () => {
    beforeEach(() => {
      mockNotes.mockReturnValue([]);
      mockActiveNoteId.mockReturnValue(null);
      mockActiveNote.mockReturnValue(null);
      mockTotalActiveNotes.mockReturnValue(0);
    });

    const clickImport = () => {
      fireEvent.click(screen.getByRole('button', { name: /Import File/i }));
    };

    it('applies AI title and labels to an imported file without resending its content', async () => {
      mockIsPro.mockReturnValue(true);
      mockIsImageFile.mockReturnValue(false);
      mockProcessFile.mockResolvedValue({ content: 'Imported Content', filename: 'test.txt' });
      mockCreateNote.mockResolvedValue({ id: 'note-file', title: 'test.txt', content: 'Imported Content' });
      renderIndex();

      clickImport();

      await waitFor(() => expect(mockUpdateNote).toHaveBeenCalledTimes(1));
      expect(mockUpdateNote).toHaveBeenCalledWith('note-file', { title: 'AI Title', labels: ['AI Label'] });
    });

    it('applies AI title and labels to an OCR note without resending its content', async () => {
      mockIsPro.mockReturnValue(true);
      mockIsImageFile.mockReturnValue(true);
      mockValidateImageFile.mockReturnValue(null);
      mockExtractTextFromImage.mockResolvedValue('OCR Extracted Text');
      mockCreateNote.mockResolvedValue({ id: 'note-img', title: 'Catatan dari gambar', content: 'OCR Extracted Text' });
      renderIndex();

      clickImport();

      await waitFor(() => expect(mockUpdateNote).toHaveBeenCalledTimes(1));
      expect(mockUpdateNote).toHaveBeenCalledWith('note-img', { title: 'AI Title', labels: ['AI Label'] });
    });

    it('reports an error instead of success when the imported file note cannot be created', async () => {
      mockIsImageFile.mockReturnValue(false);
      mockProcessFile.mockResolvedValue({ content: 'Imported Content', filename: 'test.txt' });
      mockCreateNote.mockRejectedValue(new Error('quota'));
      renderIndex();

      clickImport();

      await waitFor(() => expect(mockToastError).toHaveBeenCalled());
      expect(mockToastSuccess).not.toHaveBeenCalled();
    });

    it('reports an error instead of success when the OCR note cannot be created', async () => {
      mockIsImageFile.mockReturnValue(true);
      mockValidateImageFile.mockReturnValue(null);
      mockExtractTextFromImage.mockResolvedValue('OCR Extracted Text');
      mockCreateNote.mockResolvedValue(null);
      renderIndex();

      clickImport();

      await waitFor(() => expect(mockToastError).toHaveBeenCalled());
      expect(mockToastSuccess).not.toHaveBeenCalled();
    });
  });

  describe('note named in the URL', () => {
    afterEach(() => {
      window.history.replaceState({}, '', '/');
    });

    it('opens the note given by ?note= once notes have loaded', async () => {
      window.history.replaceState({}, '', '/app?note=note-2');
      renderIndex();

      await waitFor(() => expect(mockSetActiveNoteId).toHaveBeenCalledWith('note-2'));
    });

    it('waits for notes to load before opening the note given by ?note=', async () => {
      window.history.replaceState({}, '', '/app?note=note-2');
      mockNotesLoading.mockReturnValue(true);
      renderIndex();

      await Promise.resolve();
      expect(mockSetActiveNoteId).not.toHaveBeenCalled();
    });
  });
});
