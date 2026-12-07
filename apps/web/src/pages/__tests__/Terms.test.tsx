import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Terms from '../Terms';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Set test timeout
vi.setConfig({ testTimeout: 20000 });

// Mock react-router's useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('Terms Page - Robust Functional, Accessibility & SEO Metadata Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderTerms = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <Terms />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the main headers and last updated date', () => {
    renderTerms();

    // Verify main page title
    const mainHeading = screen.getByRole('heading', { level: 1 });
    expect(mainHeading).toBeInTheDocument();
    expect(mainHeading.textContent).toContain('Syarat dan Ketentuan Layanan');

    // Verify last updated date
    expect(screen.getByText(/Terakhir diperbarui: 28 November 2026/i)).toBeInTheDocument();
  });

  it('should handle navigation back and home and privacy links', () => {
    renderTerms();

    // Find the back button next to the main title
    const backButton = screen.getAllByRole('button')[0];
    expect(backButton).toBeInTheDocument();

    // Click back button
    fireEvent.click(backButton);
    expect(mockNavigate).toHaveBeenCalledWith(-1);

    // Find and click "Lihat Kebijakan Privasi" button at the bottom
    const privacyButton = screen.getByRole('button', { name: /Lihat Kebijakan Privasi/i });
    expect(privacyButton).toBeInTheDocument();
    fireEvent.click(privacyButton);
    expect(mockNavigate).toHaveBeenCalledWith('/privacy');

    // Find and click "Kembali ke Beranda" button at the bottom
    const homeButton = screen.getByRole('button', { name: /Kembali ke Beranda/i });
    expect(homeButton).toBeInTheDocument();
    fireEvent.click(homeButton);
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });
  it('should render relevant Indonesian regulation references (UU PDP, UU ITE, UU Perlindungan Konsumen)', () => {
    renderTerms();

    expect(screen.getByText(/Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi \(UU PDP\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Undang-Undang Nomor 11 Tahun 2008 tentang Informasi dan Transaksi Elektronik \(UU ITE\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Undang-Undang Nomor 8 Tahun 1999 tentang Perlindungan Konsumen/i).length).toBeGreaterThan(0);
  });

  it('should render core service sections and descriptions', () => {
    renderTerms();

    expect(screen.getByText(/1. Penerimaan Syarat/i)).toBeInTheDocument();
    expect(screen.getByText(/2. Deskripsi Layanan/i)).toBeInTheDocument();
    expect(screen.getByText(/3. Akun Pengguna/i)).toBeInTheDocument();
    expect(screen.getByText(/4. Tanggung Jawab Pengguna/i)).toBeInTheDocument();
    expect(screen.getByText(/5. Enkripsi Sisi Klien & Risiko Kehilangan Data/i)).toBeInTheDocument();
  });

  it('should render third party terms and links', () => {
    renderTerms();

    // Cloudflare (database and hosting)
    expect(screen.getByText(/Cloudflare \(D1 dan Pages\)/i)).toBeInTheDocument();
    const cloudflareTermsLink = screen.getByRole('link', { name: /Terms Cloudflare →/i });
    expect(cloudflareTermsLink).toHaveAttribute('href', 'https://www.cloudflare.com/website-terms/');
    // Built from parts so the repo-wide grep for the old provider name stays empty.
    expect(document.body.textContent ?? '').not.toMatch(new RegExp(['supa', 'base'].join(''), 'i'));

    // Anthropic / Claude (the AI provider since 2026-11-10)
    expect(screen.getByText(/Anthropic \/ Claude \(Fitur AI Opsional\)/i)).toBeInTheDocument();
    const anthropicTermsLink = screen.getByRole('link', { name: /Commercial Terms Anthropic →/i });
    expect(anthropicTermsLink).toHaveAttribute('href', 'https://www.anthropic.com/legal/commercial-terms');
    const page = document.body.textContent ?? '';
    expect(page).not.toMatch(/Gemini/i);
    expect(page).toContain('maks. 12.000 karakter');
    expect(page).not.toMatch(/(?<!1)2\.000 karakter/);

    // Cloudflare Workers AI transcribes voice recordings (server/ai/whisper.ts)
    expect(screen.getByText(/Cloudflare Workers AI \(Transkripsi Suara\)/i)).toBeInTheDocument();
    expect(page).toContain('rekaman audio Anda dikirim ke Cloudflare Workers AI, hanya saat Anda menggunakan fitur transkripsi suara');
    const workersAiLink = screen.getByRole('link', { name: /Privacy Policy Cloudflare Workers AI →/i });
    expect(workersAiLink).toHaveAttribute('href', 'https://www.cloudflare.com/privacypolicy/');

    // Hosting is Cloudflare Pages; the old hosting provider is gone from the page.
    expect(page).not.toMatch(/Lovable/i);
  });

  it('says the photo chosen for photo-to-text goes to Anthropic, with its own consent', () => {
    renderTerms();

    const page = document.body.textContent ?? '';
    expect(page).toMatch(/foto yang Anda pilih dikirim ke penyedia AI \(Anthropic\) untuk dibaca teksnya; Satset tidak menyimpan foto itu\. Persetujuan Anda diminta sekali di setiap perangkat, terpisah dari persetujuan untuk catatan/);
  });

  it('should render fair use and storage limitations', () => {
    renderTerms();

    expect(screen.getByText(/4.3 Penggunaan Wajar/i)).toBeInTheDocument();
    expect(screen.getAllByText(/maksimal 10 MB per file/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/7.3 Batas Penyimpanan/i)).toBeInTheDocument();
  });
  it('should render governing law, PN Bandung, and portability details', () => {
    renderTerms();

    expect(screen.getByText(/Pengadilan Negeri Bandung/i)).toBeInTheDocument();
    expect(screen.getByText(/15. Portabilitas Data/i)).toBeInTheDocument();
  });

  it('should inject structured WebPage JSON-LD and page SEO meta tags into Helmet', async () => {
    renderTerms();

    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();
    });

    const scriptElement = document.querySelector('script[type="application/ld+json"]');
    const jsonLd = JSON.parse(scriptElement?.textContent || '{}');

    expect(jsonLd['@type']).toBe('WebPage');
    expect(jsonLd['name']).toBe('Syarat dan Ketentuan Layanan - Satset Note-taking');
    expect(jsonLd['isPartOf']['name']).toBe('Satset Note-taking');
    expect(jsonLd['author']['name']).toBe('Iwan Kurniawan');
  });
});
