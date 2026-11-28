import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ObsidianSync from '../ObsidianSync';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Set high test timeout for JSDOM on slow VPS
vi.setConfig({ testTimeout: 45000 });

// Mock react-router's useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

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

describe('ObsidianSync Page - Comprehensive Functional, Interactive & SEO Helmet Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Mock scrollIntoView
    Element.prototype.scrollIntoView = vi.fn();
  });

  const renderObsidianSync = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/app/obsidian-sync']}>
          <ObsidianSync />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should render the header layout and all static page content sections (hero, features, workflow, configuration, security, FAQ headers, and bottom CTA)', () => {
    renderObsidianSync();

    // 1. Header Layout
    const mainHeading = screen.getByRole('heading', { level: 1 });
    expect(mainHeading).toBeInTheDocument();
    expect(mainHeading.textContent).toBe('Satset Sync for Obsidian');
    expect(screen.getByText('Panduan lengkap integrasi & instalasi')).toBeInTheDocument();

    // 2. Hero Section
    expect(screen.getByText('Community Plugin — Dalam Proses Review')).toBeInTheDocument();
    expect(screen.getByText(/Catatan Satset Anda,/i)).toBeInTheDocument();
    expect(screen.getByText(/Kini Tersimpan Lokal di Obsidian/i)).toBeInTheDocument();
    expect(screen.getByText(/Sinkronkan seluruh catatan Anda dari Satset ke vault Obsidian secara otomatis/i)).toBeInTheDocument();

    const downloadLinks = screen.getAllByRole('link', { name: /Download Plugin/i });
    expect(downloadLinks.length).toBeGreaterThan(0);
    expect(downloadLinks[0].getAttribute('href')).toBe('https://github.com/belajarcarabelajar/satset-obsidian-sync/releases/latest');

    // 3. Three Core Highlights Cards
    expect(screen.getByRole('heading', { name: 'Teks Biasa di Vault' })).toBeInTheDocument();
    expect(screen.getByText(/Catatan yang disinkronkan ke Obsidian disimpan sebagai teks biasa di vault\. Obsidian Sync belum mendukung enkripsi berbasis passphrase\./i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Enkripsi End-to-End' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sinkronisasi Satu Arah' })).toBeInTheDocument();
    expect(screen.getByText(/Catatan mengalir dari Satset → Obsidian/i)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Akses Offline' })).toBeInTheDocument();
    expect(screen.getByText(/Setelah sync, catatan tersimpan sebagai file Markdown lokal/i)).toBeInTheDocument();

    // 4. Workflow Steps
    expect(screen.getByRole('heading', { name: /Bagaimana Cara Kerjanya\?/i })).toBeInTheDocument();
    expect(screen.getByText('Anda menulis catatan di Satset')).toBeInTheDocument();
    expect(screen.getByText(/Catatan dienkripsi secara otomatis sebelum disimpan ke server/i)).toBeInTheDocument();
    expect(screen.getByText('Plugin Satset Sync mengambil data')).toBeInTheDocument();
    expect(screen.getByText(/Plugin melakukan autentikasi ke Satset menggunakan email/i)).toBeInTheDocument();
    expect(screen.getByText('Disimpan sebagai teks biasa')).toBeInTheDocument();
    expect(screen.getByText(/Catatan yang sudah memakai passphrase enkripsi belum bisa dibuka oleh plugin/i)).toBeInTheDocument();
    expect(screen.getByText('Tersimpan di vault Obsidian Anda')).toBeInTheDocument();
    expect(screen.getByText(/Setiap catatan disimpan sebagai file/i)).toBeInTheDocument();

    // 5. Plugin Configuration Steps
    expect(screen.getByRole('heading', { name: /Konfigurasi Plugin/i })).toBeInTheDocument();
    expect(screen.getByText('Buka Settings Plugin')).toBeInTheDocument();
    expect(screen.getByText('Masukkan Kredensial Satset')).toBeInTheDocument();
    expect(screen.getByText('Jalankan Sinkronisasi')).toBeInTheDocument();
    expect(screen.getByText('Selesai!')).toBeInTheDocument();

    // 6. Security Metrics
    expect(screen.getByRole('heading', { name: /Keamanan & Enkripsi/i })).toBeInTheDocument();
    expect(screen.getByText('AES-256-GCM')).toBeInTheDocument();
    expect(screen.getByText('PBKDF2-SHA256 (600.000 iterasi, dari passphrase enkripsi)')).toBeInTheDocument();
    expect(screen.getByText(/Yang Dienkripsi dan yang Tidak/i)).toBeInTheDocument(); // Using regex to handle shield emoji
    expect(screen.getByText(/File Markdown di vault Obsidian tidak dienkripsi oleh plugin/i)).toBeInTheDocument();
    expect(screen.getByText(/Server hanya menyimpan data terenkripsi/i)).toBeInTheDocument();
    expect(screen.getByText(/Dekripsi hanya terjadi di perangkat Anda/i)).toBeInTheDocument();

    // 7. FAQ Accordion Headers presence
    expect(screen.getByRole('heading', { name: /Pertanyaan Umum \(FAQ\)/i })).toBeInTheDocument();
    expect(screen.getByText('Apa itu Obsidian?')).toBeInTheDocument();
    expect(screen.getByText('Apakah sinkronisasinya dua arah?')).toBeInTheDocument();
    expect(screen.getByText('Apakah password saya aman?')).toBeInTheDocument();
    expect(screen.getByText('Di mana catatan disimpan di Obsidian?')).toBeInTheDocument();
    expect(screen.getByText('Apa yang terjadi dengan catatan Obsidian saya yang sudah ada?')).toBeInTheDocument();

    // 8. Bottom CTA Actions
    expect(screen.getByRole('heading', { name: 'Siap untuk Mencoba?' })).toBeInTheDocument();
    const githubLink = screen.getByRole('link', { name: /Lihat di GitHub/i });
    expect(githubLink).toBeInTheDocument();
    expect(githubLink.getAttribute('href')).toBe('https://github.com/belajarcarabelajar/satset-obsidian-sync');

    const manageKeysButton = screen.getByRole('button', { name: /Kelola API Keys/i });
    expect(manageKeysButton).toBeInTheDocument();
  });

  it('should navigate back when the ArrowLeft back button in the header is clicked', () => {
    renderObsidianSync();

    const buttons = screen.getAllByRole('button');
    const backButton = buttons.find(btn => btn.querySelector('.lucide-arrow-left') || btn.innerHTML.includes('ArrowLeft'));
    
    expect(backButton).toBeDefined();
    if (backButton) {
      fireEvent.click(backButton);
      expect(mockNavigate).toHaveBeenCalledWith(-1);
    }
  });

  it('should trigger scrollIntoView on the installation guide container when Panduan Instalasi hero CTA is clicked', () => {
    renderObsidianSync();

    const scrollSpy = vi.spyOn(Element.prototype, 'scrollIntoView');
    const installGuideButton = screen.getByRole('button', { name: /Panduan Instalasi/i });
    expect(installGuideButton).toBeInTheDocument();

    fireEvent.click(installGuideButton);
    expect(scrollSpy).toHaveBeenCalled();
  });

  it('should display the manual installation steps by default and toggle to community plugin when tab trigger is clicked', () => {
    renderObsidianSync();

    // Manual tab should be open by default
    expect(screen.getByText('Buat Folder Plugin')).toBeInTheDocument();
    expect(screen.getByText('Download File Plugin')).toBeInTheDocument();
    expect(screen.getByText('Aktifkan Plugin')).toBeInTheDocument();

    // Find tab buttons
    const communityTabTrigger = screen.getByRole('tab', { name: /Community Plugin/i });
    expect(communityTabTrigger).toBeInTheDocument();

    // Click on the Community Plugin Tab
    fireEvent.click(communityTabTrigger);

    // Community plugin content should be visible
    expect(screen.getByText('Segera Hadir di Community Plugins')).toBeInTheDocument();
    expect(screen.getByText(/Plugin ini sedang dalam proses review oleh tim Obsidian/i)).toBeInTheDocument();
  });

  it('should inject WebPage JSON-LD schema, canonical url, and social open graph/twitter tags via Helmet', async () => {
    renderObsidianSync();

    // Helmet can write one head tag before the others, so every head tag read
    // is awaited, not only the first script (same flake as the Integrations test).
    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();

      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toBeInTheDocument();
      expect(canonicalLink?.getAttribute('href')).toBe('https://satset.belajarcarabelajar.com/app/obsidian-sync');

      const ogTitle = document.querySelector('meta[property="og:title"]');
      expect(ogTitle).toBeInTheDocument();
      expect(ogTitle?.getAttribute('content')).toBe('Satset Sync for Obsidian - Satset Note-taking');

      const ogLocale = document.querySelector('meta[property="og:locale"]');
      expect(ogLocale).toBeInTheDocument();
      expect(ogLocale?.getAttribute('content')).toBe('id_ID');

      const twitterCreator = document.querySelector('meta[name="twitter:creator"]');
      expect(twitterCreator).toBeInTheDocument();
      expect(twitterCreator?.getAttribute('content')).toBe('@belajarcarabelajar');

      const scriptTags = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
      const webPageScript = scriptTags.find(tag => tag.textContent?.includes('"@type":"WebPage"'));

      expect(webPageScript).toBeDefined();
      const schemaData = JSON.parse(webPageScript?.textContent || '{}');
      expect(schemaData['@context']).toBe('https://schema.org');
      expect(schemaData['@type']).toBe('WebPage');
      expect(schemaData.name).toBe('Satset Sync for Obsidian - Satset Note-taking');
      expect(schemaData.author['@type']).toBe('Person');
      expect(schemaData.author.name).toBe('Iwan Kurniawan');
      expect(schemaData.about['@type']).toBe('SoftwareApplication');
      expect(schemaData.about.name).toBe('Satset Sync for Obsidian');
    });
  });
});
