import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import TitleGeneratorButton from '@/components/TitleGeneratorButton';
import LabelGeneratorButton from '@/components/LabelGeneratorButton';
import ToolbarActions from '@/components/note-editor/ToolbarActions';
import TabletToolbarDropdown from '@/components/note-editor/TabletToolbarDropdown';
import MobileToolbarDropdown from '@/components/note-editor/MobileToolbarDropdown';
import Profile from '@/pages/Profile';
import { E2eeContext, type E2eeStatus, type E2eeValue } from '@/hooks/useE2ee';
import * as subscriptionHook from '@/hooks/useSubscription';
import * as authHook from '@/hooks/useSupabaseAuth';
import * as notesHook from '@/hooks/useSupabaseNotes';

expect.extend(matchers);
vi.setConfig({ testTimeout: 60000 });

// The wording is fixed by the approved spec (Persetujuan AI), so it is written out
// here instead of being read from the components under test.
const AI_LABEL = 'dikirim ke penyedia AI';

// Radix menus only mount their items after pointer events jsdom does not model, so the
// menu is rendered always open; ARIA props are forwarded so descriptions stay testable.
type MenuProps = { children?: React.ReactNode; onClick?: () => void; disabled?: boolean; className?: string };
vi.mock('@/components/ui/dropdown-menu', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  DropdownMenu: ({ children }: MenuProps) => <div>{children}</div>,
  DropdownMenuTrigger: ({ children }: MenuProps) => <>{children}</>,
  DropdownMenuContent: ({ children }: MenuProps) => <div role="menu">{children}</div>,
  DropdownMenuItem: ({ children, onClick: _onClick, disabled: _disabled, className: _className, ...aria }: MenuProps) => (
    <div role="menuitem" {...aria}>
      {children}
    </div>
  ),
  DropdownMenuSeparator: () => <hr />,
}));
vi.mock('@/lib/fileImport', () => ({ processFile: vi.fn() }));
vi.mock('@/utils/imageOCR', () => ({ validateImageFile: vi.fn(), extractTextFromImage: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock('@/hooks/useSubscription', () => ({ useSubscription: vi.fn() }));
vi.mock('@/hooks/useSupabaseAuth', () => ({ useSupabaseAuth: vi.fn() }));
vi.mock('@/hooks/useSupabaseNotes', () => ({ useSupabaseNotes: vi.fn() }));
vi.mock('@/lib/offlineCleanup', () => ({ clearAllLocalUserData: vi.fn(), prepareLogout: vi.fn() }));
vi.mock('@/contexts/ThemeContext', () => ({
  useTheme: () => ({ theme: 'light', setTheme: vi.fn() }),
  ThemeProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('react-router', async () => ({
  ...(await vi.importActual('react-router')),
  useNavigate: () => vi.fn(),
}));

const profileRow = { display_name: 'Budi', phone_number: '', avatar_url: '' };
vi.mock('@/integrations/supabase/client', () => {
  const single = () => Promise.resolve({ data: profileRow, error: null });
  const ok = () => Promise.resolve({ data: null, error: null });
  return {
    supabase: {
      from: () => ({
        select: () => ({ eq: () => ({ single, maybeSingle: single }) }),
        upsert: ok,
        update: () => ({ eq: ok }),
      }),
      auth: {
        updateUser: ok,
        signInWithPassword: ok,
        signOut: () => Promise.resolve({ error: null }),
        getSession: () => Promise.resolve({ data: { session: { user: { id: 'user-123' } } }, error: null }),
        resetPasswordForEmail: ok,
      },
      storage: { from: () => ({ upload: ok, getPublicUrl: () => ({ data: { publicUrl: '' } }) }) },
      functions: { invoke: ok },
    },
  };
});

window.IntersectionObserver = vi.fn().mockImplementation(() => ({
  observe: () => null,
  unobserve: () => null,
  disconnect: () => null,
})) as unknown as typeof IntersectionObserver;

const note = { id: 'note-1', title: 'Catatan', content: 'Isi', timestamp: Date.now(), pinned: false };

const renderToolbar = () =>
  render(
    <ToolbarActions
      note={note}
      isGeneratingLabels={false}
      handleLabelGeneration={vi.fn()}
      onExportNote={vi.fn()}
      onDeleteNote={vi.fn()}
      isFullScreen={false}
      setIsFullScreen={vi.fn()}
      isDarkMode={false}
      toggleDarkMode={vi.fn()}
      onCreateNote={vi.fn()}
      isGeneratingTitle={false}
      handleTitleGeneration={vi.fn()}
      isGeneratingSummary={false}
      handleSummaryGeneration={vi.fn()}
      isGeneratingWriting={false}
      handleWritingAssistantGeneration={vi.fn()}
      onImportFile={vi.fn()}
      onAudioTranscription={vi.fn()}
      onImageText={vi.fn()}
      isTablet={false}
    />,
  );

// Owner decision 2026-11-10: the caption stays as the AI controls' accessible description
// but is visually hidden (sr-only), so the toolbar does not grow a text row.
const expectHiddenCaptions = () => {
  for (const caption of screen.getAllByText(AI_LABEL)) expect(caption).toHaveClass('sr-only');
};

describe('label AI permanen', () => {
  it('tombol buat judul menampilkan label dan memakainya sebagai deskripsi', () => {
    render(<TitleGeneratorButton isGeneratingTitle={false} onTitleGeneration={vi.fn()} />);
    expect(screen.getByText(AI_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate title' })).toHaveAccessibleDescription(AI_LABEL);
    expectHiddenCaptions();
  });

  it('tombol buat label menampilkan label dan memakainya sebagai deskripsi', () => {
    render(<LabelGeneratorButton isGeneratingLabels={false} onLabelGeneration={vi.fn()} />);
    expect(screen.getByText(AI_LABEL)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate labels' })).toHaveAccessibleDescription(AI_LABEL);
    expectHiddenCaptions();
  });

  it('semua tombol AI di toolbar berlabel, tombol lain tidak', () => {
    renderToolbar();
    expect(screen.getAllByText(AI_LABEL).length).toBeGreaterThan(0);
    expectHiddenCaptions();
    for (const name of ['Generate title', 'Generate labels', 'AI Summarizer', 'AI Writing Assistant']) {
      expect(screen.getByRole('button', { name })).toHaveAccessibleDescription(AI_LABEL);
    }
    for (const name of ['Create new note', 'Delete note', 'Export note']) {
      expect(screen.getByRole('button', { name })).not.toHaveAccessibleDescription(AI_LABEL);
    }
  });

  const dropdownProps = {
    note,
    isDarkMode: false,
    toggleDarkMode: vi.fn(),
    isGeneratingSummary: false,
    handleSummaryGeneration: vi.fn(),
    isGeneratingWriting: false,
    handleWritingAssistantGeneration: vi.fn(),
    onExportNote: vi.fn(),
    onImportFile: vi.fn(),
    onDeleteNote: vi.fn(),
    onImageText: vi.fn(),
    onCreateNote: vi.fn(),
    isTeam: false,
    onShareNote: vi.fn(),
    hasTextSelection: false,
  };

  const expectAiMenuLabelled = () => {
    expect(screen.getAllByText(AI_LABEL)).toHaveLength(2);
    expectHiddenCaptions();
    for (const name of ['AI Summarizer', 'AI Writing Assistant']) {
      expect(screen.getByRole('menuitem', { name })).toHaveAccessibleDescription(AI_LABEL);
    }
    for (const name of ['Import File', 'Export Note', 'Delete Note']) {
      expect(screen.getByRole('menuitem', { name })).not.toHaveAccessibleDescription(AI_LABEL);
    }
  };

  it('menu AI di dropdown tablet berlabel, menu lain tidak', () => {
    render(<TabletToolbarDropdown {...dropdownProps} />);
    expectAiMenuLabelled();
  });

  it('menu AI di dropdown mobile berlabel, menu lain tidak', () => {
    render(<MobileToolbarDropdown {...dropdownProps} />);
    expectAiMenuLabelled();
  });
});

const rejectAll = () => Promise.reject(new Error('tidak dipakai di tes ini'));

const e2eeValue = (status: E2eeStatus): E2eeValue => ({
  status,
  dek: null,
  keyId: status === 'ready' ? 'key-1' : null,
  loadError: null,
  migration: null,
  setup: rejectAll,
  unlock: rejectAll,
  recover: rejectAll,
  changePassphrase: vi.fn(rejectAll),
  retry: () => {},
});

const renderProfile = (status?: E2eeStatus) => {
  const page = (
    <HelmetProvider>
      <MemoryRouter>
        <Profile />
      </MemoryRouter>
    </HelmetProvider>
  );
  return render(status ? <E2eeContext.Provider value={e2eeValue(status)}>{page}</E2eeContext.Provider> : page);
};

const CHANGE_BUTTON = { name: 'Ganti passphrase enkripsi' };

describe('ganti passphrase di Profil', () => {
  beforeEach(() => {
    vi.mocked(subscriptionHook.useSubscription).mockReturnValue({
      isPro: false,
      isTeam: false,
      isCreatorBypass: false,
      currentTier: 'free',
    } as unknown as ReturnType<typeof subscriptionHook.useSubscription>);
    vi.mocked(authHook.useSupabaseAuth).mockReturnValue({
      user: { id: 'user-123', email: 'user@example.com', user_metadata: {} },
      isLoading: false,
      session: { user: { id: 'user-123' } },
    } as unknown as ReturnType<typeof authHook.useSupabaseAuth>);
    vi.mocked(notesHook.useSupabaseNotes).mockReturnValue({
      notes: [],
      getAllNotesForExport: vi.fn().mockResolvedValue([]),
    } as unknown as ReturnType<typeof notesHook.useSupabaseNotes>);
  });

  it('tombol tampil saat kunci siap dan membuka dialog ganti passphrase', async () => {
    renderProfile('ready');
    const button = await screen.findByRole('button', CHANGE_BUTTON);
    expect(screen.queryByLabelText('Passphrase lama')).not.toBeInTheDocument();
    fireEvent.click(button);
    expect(await screen.findByLabelText('Passphrase lama')).toBeInTheDocument();
    expect(screen.getByLabelText('Passphrase baru')).toBeInTheDocument();
  });

  it('tombol tidak tampil di luar gate', async () => {
    renderProfile();
    await screen.findByText('Password Settings');
    expect(screen.queryByRole('button', CHANGE_BUTTON)).not.toBeInTheDocument();
  });

  it('tombol tidak tampil saat kunci terkunci', async () => {
    renderProfile('locked');
    await screen.findByText('Password Settings');
    expect(screen.queryByRole('button', CHANGE_BUTTON)).not.toBeInTheDocument();
  });
});
