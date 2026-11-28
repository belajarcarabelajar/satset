import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Shortcuts from '../Shortcuts';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Set high test timeout for heavy VPS CPU loads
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

describe('Keyboard Shortcuts Page - Comprehensive Functional, Interactivity, Export & SEO Helmet Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Mock window/Blob APIs for export download triggers
    global.URL.createObjectURL = vi.fn(() => 'blob:https://satset.belajarcarabelajar.com/shortcuts-id');
    global.URL.revokeObjectURL = vi.fn();
  });

  const renderShortcuts = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/app/shortcuts']}>
          <Shortcuts />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should render the header layout, scope legends, search panel, shortcut lists, mobile desktop warnings, and pro tips correctly', () => {
    renderShortcuts();

    // 1. Header Layout Check
    const mainHeading = screen.getByRole('heading', { level: 1 });
    expect(mainHeading).toBeInTheDocument();
    expect(mainHeading.textContent).toContain('Keyboard Shortcuts');
    expect(screen.getByText('Shortcut yang tersedia di Satset Note-taking')).toBeInTheDocument();

    // 2. Mobile Desktop Warning Check
    expect(screen.getByText('Didesain untuk Desktop')).toBeInTheDocument();
    expect(screen.getByText(/Keyboard shortcuts ini membutuhkan keyboard fisik/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lihat Panduan Pemula/i })).toBeInTheDocument();

    // 3. Scope Legend Check
    expect(screen.getByText(/Setiap shortcut memiliki/i)).toBeInTheDocument();
    expect(screen.getByText('Aktif saat Note Editor terbuka')).toBeInTheDocument();
    expect(screen.getByText('Hanya di Rich Text (WYSIWYG) mode')).toBeInTheDocument();

    // 4. Search Input Field Check
    const searchInput = screen.getByPlaceholderText('Cari shortcut berdasarkan action, key, atau scope...');
    expect(searchInput).toBeInTheDocument();

    // 5. Check categories & key actions are rendered (e.g. Note Actions, AI Features, View & Layout)
    expect(screen.getByText('Note Actions')).toBeInTheDocument();
    expect(screen.getByText('AI Features')).toBeInTheDocument();
    expect(screen.getByText('Labels')).toBeInTheDocument();
    expect(screen.getByText('View & Layout')).toBeInTheDocument();
    expect(screen.getByText('Rich Text Formatting')).toBeInTheDocument();

    // Verify some specific shortcuts are rendered by default
    expect(screen.getByText('Create New Note')).toBeInTheDocument();
    expect(screen.getByText('Generate Title')).toBeInTheDocument();
    expect(screen.getByText('Toggle Fullscreen Editor')).toBeInTheDocument();
    expect(screen.getByText('Bold')).toBeInTheDocument();

    // 6. Pro Tips Checklist
    expect(screen.getByText('Pro Tips')).toBeInTheDocument();
    expect(screen.getByText(/Satset menggunakan/i)).toBeInTheDocument();
    expect(screen.getByText(/auto-save/i)).toBeInTheDocument();
    expect(screen.getByText(/fokus tanpa gangguan/i)).toBeInTheDocument();

    // 7. CTA Buttons
    expect(screen.getByRole('button', { name: /Export Cheatsheet/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Kembali ke Beranda/i })).toBeInTheDocument();
  });

  it('should filter the shortcuts checklist interactively when user types query into the search field', async () => {
    renderShortcuts();

    const searchInput = screen.getByPlaceholderText('Cari shortcut berdasarkan action, key, atau scope...');

    // Scenario A: Search by action name "Bold"
    fireEvent.change(searchInput, { target: { value: 'Bold' } });
    expect(screen.getByText('Bold')).toBeInTheDocument();
    expect(screen.queryByText('Create New Note')).not.toBeInTheDocument();
    expect(screen.queryByText('Generate Title')).not.toBeInTheDocument();

    // Scenario B: Search by category/scope "Rich Text Only"
    fireEvent.change(searchInput, { target: { value: 'Rich Text Only' } });
    expect(screen.getByText('Bold')).toBeInTheDocument();
    expect(screen.getByText('Italic')).toBeInTheDocument();
    expect(screen.getByText('Underline')).toBeInTheDocument();
    expect(screen.queryByText('Create New Note')).not.toBeInTheDocument();

    // Scenario C: Search by keys combination "Shift"
    fireEvent.change(searchInput, { target: { value: 'Shift' } });
    expect(screen.getByText('Toggle Manual Label Input')).toBeInTheDocument();
    expect(screen.getByText('Toggle Rich Text Mode')).toBeInTheDocument();
    expect(screen.queryByText('Bold')).not.toBeInTheDocument();

    // Scenario D: Search by completely unmatched queries returning an empty state
    fireEvent.change(searchInput, { target: { value: 'SuperCalifragiListic' } });
    expect(screen.getByText(/Tidak ada shortcut yang cocok dengan pencarian/i)).toBeInTheDocument();
    expect(screen.getByText(/"SuperCalifragiListic"/i)).toBeInTheDocument();
  });

  it('should support dynamic cheatsheet text compiling and trigger local document file downloading', async () => {
    renderShortcuts();

    // Spy on document element creation to verify download anchor simulation
    const spyAnchorClick = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const exportBtn = screen.getByRole('button', { name: /Export Cheatsheet/i });
    expect(exportBtn).toBeInTheDocument();
    fireEvent.click(exportBtn);

    // Verify object URL creation flow is triggered
    expect(global.URL.createObjectURL).toHaveBeenCalled();
    expect(spyAnchorClick).toHaveBeenCalled();
    expect(global.URL.revokeObjectURL).toHaveBeenCalled();
  });

  it('should redirect back or back home correctly when routing buttons are clicked', () => {
    renderShortcuts();

    // Top back button
    const backBtn = screen.getAllByRole('button').find(btn => btn.querySelector('.lucide-arrow-left'));
    expect(backBtn).toBeDefined();
    if (backBtn) {
      fireEvent.click(backBtn);
      expect(mockNavigate).toHaveBeenCalledWith(-1);
    }

    // Bottom block button "Kembali ke Beranda"
    const homeBtn = screen.getByRole('button', { name: /Kembali ke Beranda/i });
    expect(homeBtn).toBeInTheDocument();
    fireEvent.click(homeBtn);
    expect(mockNavigate).toHaveBeenLastCalledWith('/app');

    // Mobile guide text button "Lihat Panduan Pemula"
    const guideBtn = screen.getByRole('button', { name: /Lihat Panduan Pemula/i });
    expect(guideBtn).toBeInTheDocument();
    fireEvent.click(guideBtn);
    expect(mockNavigate).toHaveBeenLastCalledWith('/beginner-guide');
  });

  it('should inject correct Helmet SEO metadata, Open Graph, Twitter, and JSON-LD structured schemas', async () => {
    renderShortcuts();

    // Helmet can write one head tag before the others, so every head tag read
    // is awaited, not only the canonical link (same flake as the Integrations test).
    await waitFor(() => {
      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toBeInTheDocument();
      expect(canonicalLink?.getAttribute('href')).toBe('https://satset.belajarcarabelajar.com/shortcuts');

      expect(document.title).toBe('Keyboard Shortcuts - Satset Note-taking');

      const ogTitle = document.querySelector('meta[property="og:title"]');
      expect(ogTitle).toBeInTheDocument();
      expect(ogTitle?.getAttribute('content')).toBe('Keyboard Shortcuts - Satset Note-taking');

      const twitterCreator = document.querySelector('meta[name="twitter:creator"]');
      expect(twitterCreator).toBeInTheDocument();
      expect(twitterCreator?.getAttribute('content')).toBe('@belajarcarabelajar');

      const robotsMeta = document.querySelector('meta[name="robots"]');
      expect(robotsMeta).toBeInTheDocument();
      expect(robotsMeta?.getAttribute('content')).toBe('index, follow');

      const structuredData = document.querySelector('script[type="application/ld+json"]');
      expect(structuredData).toBeInTheDocument();
      if (structuredData) {
        const content = structuredData.textContent || '';
        expect(JSON.parse(content)['@context']).toBe('https://schema.org');
        expect(JSON.parse(content)['@type']).toBe('WebPage');
        expect(JSON.parse(content)['name']).toBe('Keyboard Shortcuts - Satset Note-taking');
      }
    });
  });
});
