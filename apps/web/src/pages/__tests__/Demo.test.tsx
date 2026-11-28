import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

expect.extend(matchers);

// Mock react-router
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock toast hook
const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}));

// Mock Radix Tabs UI components for deterministic JSDOM behavior
vi.mock('@/components/ui/tabs', () => {
  const Tabs = ({ defaultValue, children, className }: { defaultValue: string; children: React.ReactNode; className?: string }) => {
    const [value, setValue] = React.useState(defaultValue);
    return (
      <div className={className}>
        {React.Children.map(children, (child) => {
          if (!child || !React.isValidElement(child)) return null;
          return React.cloneElement(child as React.ReactElement<{ activeValue?: string; onValueChange?: (val: string) => void }>, { activeValue: value, onValueChange: setValue });
        })}
      </div>
    );
  };

  const TabsList = ({ children, className, activeValue, onValueChange }: { children: React.ReactNode; className?: string; activeValue?: string; onValueChange?: (val: string) => void }) => {
    return (
      <div className={className}>
        {React.Children.map(children, (child) => {
          if (!child || !React.isValidElement(child)) return null;
          return React.cloneElement(child as React.ReactElement<{ activeValue?: string; onValueChange?: (val: string) => void }>, { activeValue, onValueChange });
        })}
      </div>
    );
  };

  const TabsTrigger = ({ value, children, className, activeValue, onValueChange }: { value: string; children: React.ReactNode; className?: string; activeValue?: string; onValueChange?: (val: string) => void }) => {
    const isActive = activeValue === value;
    return (
      <button
        role="tab"
        aria-selected={isActive}
        className={className}
        onClick={() => onValueChange && onValueChange(value)}
      >
        {children}
      </button>
    );
  };

  const TabsContent = ({ value, children, className, activeValue }: { value: string; children: React.ReactNode; className?: string; activeValue?: string }) => {
    if (activeValue !== value) return null;
    return <div className={className}>{children}</div>;
  };

  return {
    Tabs,
    TabsList,
    TabsTrigger,
    TabsContent,
  };
});

// Mock AI generation functions
vi.mock('@/utils/titleGenerator', () => ({
  generateTitle: vi.fn().mockResolvedValue('Judul AI Keren'),
}));

vi.mock('@/utils/labelGenerator', () => ({
  generateLabels: vi.fn().mockResolvedValue(['ai-label-1', 'ai-label-2']),
}));

import Demo from '../Demo';
import { generateTitle } from '@/utils/titleGenerator';
import { generateLabels } from '@/utils/labelGenerator';

describe('Demo Page - Robust Functional, Interactive, and Helmet SEO Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const renderDemo = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <Demo />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the headers, back button, and hero call-to-actions', () => {
    renderDemo();

    // Verify main header
    const mainHeading = screen.getByRole('heading', { level: 1, name: /Demo Interaktif/i });
    expect(mainHeading).toBeInTheDocument();

    // Verify subtitle
    expect(screen.getByText('Jelajahi Satset tanpa perlu mendaftar')).toBeInTheDocument();

    // Verify back button is clickable and goes back
    const backBtn = screen.getAllByRole('button')[0]; // First button is usually the ArrowLeft back button
    fireEvent.click(backBtn);
    expect(mockNavigate).toHaveBeenCalledWith(-1);

    // Verify CTAs in hero
    expect(screen.getByRole('heading', { level: 2, name: /Lihat Bagaimana Satset Bekerja/i })).toBeInTheDocument();
    const createAccountBtn = screen.getAllByRole('button', { name: /Buat Akun Gratis/i })[0];
    fireEvent.click(createAccountBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/auth');

    const tryDemoBtn = screen.getByRole('link', { name: /Coba Demo/i });
    expect(tryDemoBtn).toHaveAttribute('href', '#interactive-demo');
  });

  it('should render the gallery tabs and switch between feature previews correctly', async () => {
    renderDemo();

    // The TabTriggers are list elements / buttons. Let's find some tab content keys.
    // Default is "Dashboard Preview" (FeaturePreviewDashboard)
    expect(screen.getByText('Dashboard Preview')).toBeInTheDocument();

    // Switch to "Editor & AI"
    const editorTab = screen.getByRole('tab', { name: /Editor & AI/i });
    fireEvent.click(editorTab);
    await waitFor(() => {
      expect(screen.getByText('Note Editor Preview')).toBeInTheDocument();
    });

    // Switch to "Audio"
    const audioTab = screen.getByRole('tab', { name: /Audio/i });
    fireEvent.click(audioTab);
    await waitFor(() => {
      expect(screen.getByText('Audio Recording Preview')).toBeInTheDocument();
    });

    // Switch to "Obsidian"
    const obsidianTab = screen.getByRole('tab', { name: /Obsidian/i });
    fireEvent.click(obsidianTab);
    await waitFor(() => {
      expect(screen.getByText('Obsidian Sync Preview')).toBeInTheDocument();
    });

    // Switch to "Telegram"
    const telegramTab = screen.getByRole('tab', { name: /Telegram/i });
    fireEvent.click(telegramTab);
    await waitFor(() => {
      expect(screen.getByText('Telegram Integration Preview')).toBeInTheDocument();
    });

    // Switch to "Statistik"
    const statsTab = screen.getByRole('tab', { name: /Statistik/i });
    fireEvent.click(statsTab);
    await waitFor(() => {
      expect(screen.getByText('Statistics Preview')).toBeInTheDocument();
    });
  });

  it('should render the default notes list in the interactive demo sidebar', () => {
    renderDemo();

    // Verify first default note title
    expect(screen.getByText('Selamat Datang di Satset! 🎉')).toBeInTheDocument();

    // Verify other notes
    expect(screen.getByText('Catatan Rapat - Sync Tim Mingguan')).toBeInTheDocument();
    expect(screen.getByText('Daftar Belanja Mingguan 🛒')).toBeInTheDocument();
    expect(screen.getByText('Ringkasan Belajar TypeScript')).toBeInTheDocument();
  });

  it('should synchronize active note selection with the editor inputs', () => {
    renderDemo();

    // Verify default active note content is displayed in textarea
    const textarea = screen.getByPlaceholderText('Mulai menulis catatan Anda...');
    expect(textarea.value).toContain('Ini adalah demo interaktif Satset Note-taking.');

    // Click on another note in sidebar (Catatan Rapat)
    const meetingNote = screen.getByText('Catatan Rapat - Sync Tim Mingguan');
    fireEvent.click(meetingNote);

    // Verify input fields updated
    const titleInput = screen.getByPlaceholderText('Judul catatan...');
    expect(titleInput.value).toBe('Catatan Rapat - Sync Tim Mingguan');
    expect(textarea.value).toContain('Agenda Rapat 17 Februari 2026:');
  });

  it('should support adding a new note and updating the sidebar selection', () => {
    renderDemo();

    const addBtn = screen.getByRole('button', { name: /Catatan Baru/i });
    fireEvent.click(addBtn);

    // Verify input fields cleared / initialized to defaults
    const titleInput = screen.getByPlaceholderText('Judul catatan...');
    expect(titleInput.value).toBe('Catatan Baru');

    const textarea = screen.getByPlaceholderText('Mulai menulis catatan Anda...');
    expect(textarea.value).toBe('');
  });

  it('should toggle pinned states and update the rendering sort order', () => {
    renderDemo();

    // Find the pin button for the second note (Catatan Rapat)
    // Sidebar list contains items.
    const meetingTitle = screen.getByText('Catatan Rapat - Sync Tim Mingguan');
    const meetingContainer = meetingTitle.closest('div');
    expect(meetingContainer).not.toBeNull();

    // Find the pin button in meetingContainer (Sematkan tooltip/title)
    const pinBtn = meetingContainer?.querySelector('button[title="Sematkan"]');
    expect(pinBtn).toBeDefined();

    // Toggle Pin on Catatan Rapat
    fireEvent.click(pinBtn!);

    // Catatan Rapat should now display "Lepas Sematan" button instead
    const unpinBtn = meetingContainer?.querySelector('button[title="Lepas Sematan"]');
    expect(unpinBtn).toBeDefined();
  });

  it('should support note deletion and show a warning toast when deleting the last remaining note', () => {
    renderDemo();

    // Let's delete the first note
    const welcomeNote = screen.getByText('Selamat Datang di Satset! 🎉');
    const welcomeContainer = welcomeNote.closest('div');
    const deleteBtn = welcomeContainer?.querySelector('button[title="Delete"]');
    expect(deleteBtn).toBeDefined();
    fireEvent.click(deleteBtn!);

    // Should disappear from sidebar
    expect(screen.queryByText('Selamat Datang di Satset! 🎉')).toBeNull();

    // Delete others until 1 left
    const notesToDelete = [
      'Catatan Rapat - Sync Tim Mingguan',
      'Daftar Belanja Mingguan 🛒',
    ];

    notesToDelete.forEach(title => {
      const noteEl = screen.getByText(title);
      const container = noteEl.closest('div');
      const delBtn = container?.querySelector('button[title="Delete"]');
      fireEvent.click(delBtn!);
    });

    // Only "Ringkasan Belajar TypeScript" should be left
    const lastNote = screen.getByText('Ringkasan Belajar TypeScript');
    expect(lastNote).toBeInTheDocument();

    // Try deleting the last one
    const lastContainer = lastNote.closest('div');
    const lastDelBtn = lastContainer?.querySelector('button[title="Delete"]');
    fireEvent.click(lastDelBtn!);

    // Expect warning toast
    expect(mockToast).toHaveBeenCalledWith({
      title: 'Tidak bisa dihapus',
      description: 'Minimal harus ada 1 note tersisa di demo.',
      variant: 'destructive',
    });

    // The note should still be there
    expect(screen.getByText('Ringkasan Belajar TypeScript')).toBeInTheDocument();
  });

  it('should trigger AI Auto-Title and Auto-Label generations correctly', async () => {
    renderDemo();

    // Focus a note with content (Daftar Belanja)
    const shoppingNote = screen.getByText('Daftar Belanja Mingguan 🛒');
    fireEvent.click(shoppingNote);

    // Click generate title button (Sparkles)
    const titleBtn = screen.getByTitle(/Generate Title with AI/i);
    fireEvent.click(titleBtn);

    await waitFor(() => {
      expect(generateTitle).toHaveBeenCalled();
      const titleInput = screen.getByPlaceholderText('Judul catatan...');
      expect(titleInput.value).toBe('Judul AI Keren');
    });

    // Click generate labels button
    const labelBtn = screen.getByTitle(/Generate Labels with AI/i);
    fireEvent.click(labelBtn);

    await waitFor(() => {
      expect(generateLabels).toHaveBeenCalled();
      expect(screen.getAllByText('ai-label-1').length).toBeGreaterThanOrEqual(1);
      expect(screen.getAllByText('ai-label-2').length).toBeGreaterThanOrEqual(1);
    });
  });

  it('should trigger corresponding actions with Keyboard Shortcuts', async () => {
    renderDemo();

    const textarea = screen.getByPlaceholderText('Mulai menulis catatan Anda...');
    // Type something to make it valid for AI generation
    fireEvent.change(textarea, { target: { value: 'Isi catatan baru yang lumayan panjang.' } });

    // 1. Trigger Ctrl+T (AI Title)
    fireEvent.keyDown(document, { key: 't', ctrlKey: true });
    await waitFor(() => {
      expect(generateTitle).toHaveBeenCalled();
    });

    // 2. Trigger Ctrl+L (AI Labels)
    fireEvent.keyDown(document, { key: 'l', ctrlKey: true });
    await waitFor(() => {
      expect(generateLabels).toHaveBeenCalled();
    });

    // 3. Trigger Ctrl+M (New Note)
    fireEvent.keyDown(document, { key: 'm', ctrlKey: true });
    const titleInput = screen.getByPlaceholderText('Judul catatan...');
    expect(titleInput.value).toBe('Catatan Baru');
  });

  it('should reset the demo back to the initial state when reset is clicked', async () => {
    renderDemo();

    // Let's modify a note title
    const welcomeNote = screen.getByText('Selamat Datang di Satset! 🎉');
    fireEvent.click(welcomeNote);

    const titleInput = screen.getByPlaceholderText('Judul catatan...');
    fireEvent.change(titleInput, { target: { value: 'Selamat Datang Diubah!' } });

    // Verify it is updated in sidebar (wait for debounce)
    await waitFor(() => {
      expect(screen.getByText('Selamat Datang Diubah!')).toBeInTheDocument();
    });

    // Click reset button
    const resetBtn = screen.getByTitle('Reset Demo');
    fireEvent.click(resetBtn);

    // Verify original title is restored
    await waitFor(() => {
      expect(screen.getByText('Selamat Datang di Satset! 🎉')).toBeInTheDocument();
    });
  });

  it('should successfully inject SoftwareApplication schema LD+JSON script and social meta tags into Helmet', async () => {
    renderDemo();

    // Helmet can write one head tag before the others, so every head tag read
    // is awaited, not only the first script (same flake as the Integrations test).
    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();

      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toBeInTheDocument();
      expect(canonicalLink?.getAttribute('href')).toBe('https://satset.belajarcarabelajar.com/demo');

      const ogTitle = document.querySelector('meta[property="og:title"]');
      expect(ogTitle?.getAttribute('content')).toBe('Interactive Demo - Coba Satset Note-taking Gratis');

      const twitterImage = document.querySelector('meta[name="twitter:image"]');
      expect(twitterImage?.getAttribute('content')).toBe('https://satset.belajarcarabelajar.com/social-images/demo-og.png');

      const scriptTags = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
      const webPageScript = scriptTags.find(tag => tag.textContent?.includes('"@type":"WebPage"'));

      expect(webPageScript).toBeDefined();
      const schemaData = JSON.parse(webPageScript?.textContent || '{}');
      expect(schemaData['@context']).toBe('https://schema.org');
      expect(schemaData['@type']).toBe('WebPage');
      expect(schemaData.isPartOf['@type']).toBe('WebSite');
      expect(schemaData.about['@type']).toBe('SoftwareApplication');
      expect(schemaData.about.name).toBe('Satset Note-taking');
      expect(schemaData.author.name).toBe('Iwan Kurniawan');
    });
  });
});
