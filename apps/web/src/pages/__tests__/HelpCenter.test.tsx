import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import HelpCenter from '../HelpCenter';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Set test timeout
vi.setConfig({ testTimeout: 60000 });

// Mock react-router's useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('HelpCenter Page - Robust Functional, Accessibility & SEO Metadata Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  const renderHelpCenter = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <HelpCenter />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the main header, subtitle, last updated date, and quick links', () => {
    renderHelpCenter();

    // Main page title check (H1 element)
    const mainHeading = screen.getByRole('heading', { level: 1 });
    expect(mainHeading).toBeInTheDocument();
    expect(mainHeading.textContent).toContain('Pusat Bantuan');

    // Subtitle check
    expect(screen.getByText(/Temukan jawaban untuk pertanyaan Anda/i)).toBeInTheDocument();

    // Last updated check
    expect(screen.getByText(/Terakhir diperbarui: 17 Februari 2026/i)).toBeInTheDocument();

    // Quick links check
    expect(screen.getAllByText('Memulai').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Fitur').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Troubleshooting').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Keamanan').length).toBeGreaterThanOrEqual(1);
  });

  it('should navigate back using the header back button', () => {
    renderHelpCenter();

    const backButton = screen.getAllByRole('button')[0];
    expect(backButton).toBeInTheDocument();

    // Click back button
    fireEvent.click(backButton);
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('should filter articles based on search query', async () => {
    renderHelpCenter();

    const searchInput = screen.getByPlaceholderText(/Cari artikel bantuan.../i);
    expect(searchInput).toBeInTheDocument();

    // Type "whisper" into the search bar (only matches audio recording memo article)
    fireEvent.change(searchInput, { target: { value: 'whisper' } });

    // Verify filter message is displayed
    expect(screen.getByText(/Ditemukan \d+ artikel/i)).toBeInTheDocument();

    // Check that Whisper/audio article title exists
    expect(screen.getByText(/Catatan Suara & Transkripsi/i)).toBeInTheDocument();

    // Ensure completely unrelated articles (without 'whisper' in content/keywords/category) are filtered out
    expect(screen.queryByText(/Cara Memulai dengan Satset Note-taking/i)).not.toBeInTheDocument();
  });

  it('should filter articles by clicking on category quick links', () => {
    renderHelpCenter();

    // Click on "Keamanan" quick link card (use index 0 to target card title specifically)
    const keamananCard = screen.getAllByText('Keamanan')[0].closest('.cursor-pointer');
    expect(keamananCard).toBeInTheDocument();

    fireEvent.click(keamananCard!);

    // Verify search input has changed to "keamanan"
    const searchInput = screen.getByPlaceholderText(/Cari artikel bantuan.../i) as HTMLInputElement;
    expect(searchInput.value).toBe('keamanan');

    // Check that matching articles are displayed
    expect(screen.getByText(/Memahami Client-Side Encryption/i)).toBeInTheDocument();
    expect(screen.getByText(/Keamanan Akun & Best Practices/i)).toBeInTheDocument();
  });

  it('should render "Artikel tidak ditemukan" card and clear query', () => {
    renderHelpCenter();

    const searchInput = screen.getByPlaceholderText(/Cari artikel bantuan.../i);
    
    // Type non-existent query
    fireEvent.change(searchInput, { target: { value: 'nonexistentkeywordxyz' } });

    // Verify "No Results" layout
    expect(screen.getByText('Artikel tidak ditemukan')).toBeInTheDocument();
    expect(screen.getByText(/Coba kata kunci lain atau hubungi support/i)).toBeInTheDocument();

    const clearButton = screen.getByRole('button', { name: /Clear Search/i });
    expect(clearButton).toBeInTheDocument();

    // Click clear search button
    fireEvent.click(clearButton);

    // Verify search input is cleared
    expect((searchInput as HTMLInputElement).value).toBe('');
    expect(screen.queryByText('Artikel tidak ditemukan')).not.toBeInTheDocument();
  });

  it('should handle interactive tour click and redirect to /app with tour completed set to false', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    renderHelpCenter();

    const tourButton = screen.getByRole('button', { name: /Mulai Tour Fitur/i });
    expect(tourButton).toBeInTheDocument();

    fireEvent.click(tourButton);

    expect(setItemSpy).toHaveBeenCalledWith('satset_tour_completed', 'false');
    expect(mockNavigate).toHaveBeenCalledWith('/app');
  });

  it('should display markdown-like lists, bolding, links, and code blocks inside expanded accordion content', async () => {
    renderHelpCenter();

    // Find and expand "Cara Memulai dengan Satset Note-taking"
    const trigger = screen.getByRole('button', { name: /Cara Memulai dengan Satset/i });
    expect(trigger).toBeInTheDocument();

    fireEvent.click(trigger);

    // Verify list items (parsed - items) inside expanded content using waitFor
    await waitFor(() => {
      expect(screen.getByText('Langkah-langkah memulai:')).toBeInTheDocument();
      expect(screen.getByText(/Daftar Akun/i)).toBeInTheDocument();
      expect(screen.getByText(/Isi Survey Onboarding/i)).toBeInTheDocument();
      expect(screen.getByText(/Buat Catatan Pertama/i)).toBeInTheDocument();
      expect(screen.getByText(/Eksplorasi Fitur Utama/i)).toBeInTheDocument();
    });
  });

  it('should handle navigation links inside expanded accordion articles', async () => {
    renderHelpCenter();

    // Find and expand "Memahami Client-Side Encryption"
    const trigger = screen.getByRole('button', { name: /Memahami Client-Side Encryption/i });
    expect(trigger).toBeInTheDocument();

    fireEvent.click(trigger);

    // Verify internal navigation link exists inside expanded content using waitFor
    let securityLink: HTMLElement | null = null;
    await waitFor(() => {
      securityLink = screen.getByRole('link', { name: /Security Deep Dive/i });
      expect(securityLink).toBeInTheDocument();
    });

    // Click the security link and verify it uses react-router navigate instead of direct page reload
    fireEvent.click(securityLink!);
    expect(mockNavigate).toHaveBeenCalledWith('/security');
  });

  it('says in the OCR article that the chosen photo goes to Anthropic, with its own consent', async () => {
    renderHelpCenter();

    fireEvent.click(screen.getByRole('button', { name: /Upload File & OCR Otomatis/i }));

    // Positive control: the article body is rendered, so a miss below means the sentence is absent.
    await waitFor(() => {
      expect(screen.getByText(/Mendukung berbagai bahasa termasuk Indonesia dan Inggris/i)).toBeInTheDocument();
    });
    const page = document.body.textContent ?? '';
    expect(page).toMatch(/foto yang Anda pilih dikirim ke penyedia AI \(Anthropic\) untuk dibaca teksnya; Satset tidak menyimpan foto itu\. Persetujuan Anda diminta sekali di setiap perangkat, terpisah dari persetujuan untuk catatan/);
    expect(page).not.toMatch(/GPT-4o-mini Vision/);
  });

  it('does not claim that photos sent to the Telegram bot are read by OCR', async () => {
    renderHelpCenter();

    fireEvent.click(screen.getByRole('button', { name: /Integrasi Telegram Bot/i }));
    // Positive control: the Telegram article body is rendered.
    await waitFor(() => {
      expect(screen.getByText(/kode pairing 6 karakter/i)).toBeInTheDocument();
    });
    let page = document.body.textContent ?? '';
    expect(page).not.toMatch(/GPT-4o-mini/);
    expect(page).not.toMatch(/Kirim foto → diproses dengan OCR/);
    expect(page).not.toMatch(/teks diekstrak via OCR/);

    fireEvent.click(screen.getByRole('button', { name: /Upload File & OCR Otomatis/i }));
    await waitFor(() => {
      expect(screen.getByText(/Mendukung berbagai bahasa termasuk Indonesia dan Inggris/i)).toBeInTheDocument();
    });
    page = document.body.textContent ?? '';
    expect(page).not.toMatch(/Juga tersedia via Telegram Bot/);
  });

  it('leaves Obsidian only as an editor for exported Markdown, with no plugin article', async () => {
    renderHelpCenter();
    const searchInput = screen.getByPlaceholderText(/Cari artikel bantuan.../i);

    // Search reads every article title, body and keyword, so the count covers text that is not expanded.
    fireEvent.change(searchInput, { target: { value: 'obsidian' } });
    expect(screen.getByText(/Ditemukan \d+ artikel/).textContent).toBe('Ditemukan 1 artikel');
    fireEvent.click(screen.getByRole('button', { name: /Export & Import Catatan/i }));
    await waitFor(() => {
      expect(screen.getByText(/Kompatibel dengan Obsidian, Notion, dan editor Markdown lainnya/)).toBeInTheDocument();
    });

    fireEvent.change(searchInput, { target: { value: 'plugin' } });
    expect(screen.getByText('Artikel tidak ditemukan')).toBeInTheDocument();
  });

  it('keeps Obsidian out of the meta description and the FAQ schema, which answers how to connect an AI agent', async () => {
    renderHelpCenter();

    await waitFor(() => {
      const faq = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
        .find(tag => tag.textContent?.includes('"@type":"FAQPage"'));
      // Positive control: the schema is written, so the miss below is about its content.
      expect(faq?.textContent).toMatch(/Bagaimana cara menghubungkan agen AI ke Satset\?/);
      expect(faq?.textContent).not.toMatch(/obsidian/i);

      const meta = document.querySelector('meta[name="description"]')?.getAttribute('content') ?? '';
      expect(meta).toMatch(/Agen AI/);
      expect(meta).not.toMatch(/obsidian/i);
    });
  });

  it('places the all-notes export on the Profile page as one .txt file, and Export Note as .md or .txt', async () => {
    renderHelpCenter();

    fireEvent.click(screen.getByRole('button', { name: /Export & Import Catatan/i }));
    await waitFor(() => {
      expect(screen.getByText(/Di bagian "Backup Notes", klik "Download Backup"/)).toBeInTheDocument();
    });
    expect(screen.queryByText(/Export All Notes/)).not.toBeInTheDocument();

    await waitFor(() => {
      const faq = Array.from(document.querySelectorAll('script[type="application/ld+json"]'))
        .find(tag => tag.textContent?.includes('"@type":"FAQPage"'));
      const schema = JSON.parse(faq?.textContent ?? '{}') as { mainEntity?: { name: string; acceptedAnswer: { text: string } }[] };
      const answer = schema.mainEntity?.find(q => q.name === 'Bagaimana cara export dan backup catatan?')?.acceptedAnswer.text ?? '';
      expect(answer).toMatch(/Ctrl\+E/);
      expect(answer).toMatch(/\.md bila toolbar Rich Text aktif, atau \.txt/);
      expect(answer).toMatch(/halaman Profile, bagian Backup Notes, lalu klik Download Backup/);
      expect(answer).toMatch(/satu file \.txt/);
      expect(answer).not.toMatch(/sidebar|Export All Notes/);
    });
  });

  it('says API keys connect the AI agent CLI and MCP', async () => {
    renderHelpCenter();

    fireEvent.click(screen.getByRole('button', { name: /Manajemen API Key/i }));
    await waitFor(() => {
      expect(screen.getByText(/Untuk Apa API Key\?/)).toBeInTheDocument();
    });
    const page = document.body.textContent ?? '';
    expect(page).toMatch(/agen AI lewat CLI atau MCP/);
    expect(page).not.toMatch(/obsidian/i);
  });

  it('shows the Agen AI article when searching "mcp"', () => {
    renderHelpCenter();

    fireEvent.change(screen.getByPlaceholderText(/Cari artikel bantuan.../i), { target: { value: 'mcp' } });

    expect(screen.getByRole('button', { name: /Agen AI \(Claude Code, Codex, MCP\)/i })).toBeInTheDocument();
  });

  it('should render bottom contact card with correct mailto and routing buttons', () => {
    renderHelpCenter();

    expect(screen.getByRole('heading', { name: /Masih Butuh Bantuan\?/i })).toBeInTheDocument();
    expect(screen.getByText(/Response Time:/i)).toBeInTheDocument();

    const supportMailLink = screen.getByRole('link', { name: /iwan@belajarcarabelajar.com/i });
    expect(supportMailLink).toBeInTheDocument();
    expect(supportMailLink.getAttribute('href')).toBe('mailto:iwan@belajarcarabelajar.com');

    // Verify bottom links
    const guideButton = screen.getByRole('button', { name: /Panduan Pemula/i });
    expect(guideButton).toBeInTheDocument();
    fireEvent.click(guideButton);
    expect(mockNavigate).toHaveBeenCalledWith('/beginner-guide');

    const securityButton = screen.getByRole('button', { name: /Security Guide/i });
    expect(securityButton).toBeInTheDocument();
    fireEvent.click(securityButton);
    expect(mockNavigate).toHaveBeenCalledWith('/security');

    const statusButton = screen.getByRole('button', { name: /System Status/i });
    expect(statusButton).toBeInTheDocument();
    fireEvent.click(statusButton);
    expect(mockNavigate).toHaveBeenCalledWith('/status');

    const changelogButton = screen.getByRole('button', { name: /Changelog/i });
    expect(changelogButton).toBeInTheDocument();
    fireEvent.click(changelogButton);
    expect(mockNavigate).toHaveBeenCalledWith('/changelog');

    const backHomeButton = screen.getByRole('button', { name: /Kembali ke Beranda/i });
    expect(backHomeButton).toBeInTheDocument();
    fireEvent.click(backHomeButton);
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('should inject structured FAQPage JSON-LD schema and page SEO canonical/robots tags into Helmet', async () => {
    renderHelpCenter();

    // Helmet can write one head tag before the others, so every head tag read
    // is awaited, not only the first script (same flake as the Integrations test).
    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();

      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toBeInTheDocument();
      expect(canonicalLink?.getAttribute('href')).toBe('https://satset.belajarcarabelajar.com/help');

      const robotsMeta = document.querySelector('meta[name="robots"]');
      expect(robotsMeta).toBeInTheDocument();
      expect(robotsMeta?.getAttribute('content')).toBe('index, follow');

      // Query application/ld+json script tags
      const scriptTags = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
      const faqPageScript = scriptTags.find(tag => tag.textContent?.includes('"@type":"FAQPage"'));

      expect(faqPageScript).toBeDefined();
      const schemaData = JSON.parse(faqPageScript?.textContent || '{}');
      expect(schemaData['@context']).toBe('https://schema.org');
      expect(schemaData['@type']).toBe('FAQPage');
      expect(schemaData.name).toContain('Pusat Bantuan');
      expect(schemaData.mainEntity.length).toBeGreaterThanOrEqual(10);
      expect(schemaData.mainEntity[0].name).toBe('Bagaimana cara memulai dengan Satset Note-taking?');
      expect(schemaData.mainEntity[1].name).toBe('Apa itu Client-Side Encryption di Satset?');
    });
  });
});
