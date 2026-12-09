import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Privacy from '../Privacy';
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

describe('Privacy Page - Robust Functional, Accessibility & SEO Metadata Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderPrivacy = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <Privacy />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the main headers and update date', () => {
    renderPrivacy();

    // Verify main page title
    const mainHeading = screen.getByRole('heading', { level: 1 });
    expect(mainHeading).toBeInTheDocument();
    expect(mainHeading.textContent).toContain('Kebijakan Privasi');

    // Verify last updated date
    expect(screen.getByText(/Terakhir diperbarui: 28 November 2026/i)).toBeInTheDocument();
  });

  it('should handle navigation back when clicking the back buttons', () => {
    renderPrivacy();

    // Find the ghost back button in the header
    const backButtons = screen.getAllByRole('button');
    const ghostBackButton = backButtons[0];
    expect(ghostBackButton).toBeInTheDocument();

    // Trigger click on header back button
    fireEvent.click(ghostBackButton);
    expect(mockNavigate).toHaveBeenLastCalledWith(-1);

    // Find outline back button at the bottom of the page
    const outlineBackButton = screen.getByRole('button', { name: /kembali/i });
    expect(outlineBackButton).toBeInTheDocument();

    // Trigger click on bottom back button
    fireEvent.click(outlineBackButton);
    expect(mockNavigate).toHaveBeenLastCalledWith(-1);
  });

  it('should render Indonesian legal basis references (UU PDP)', () => {
    renderPrivacy();

    // UU PDP No 27/2022
    expect(screen.getByText(/Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi \(UU PDP\)/i)).toBeInTheDocument();

    // GDPR
    expect(screen.getByText(/General Data Protection Regulation \(GDPR\)/i)).toBeInTheDocument();
  });

  it('should render detailed client-side encryption specifications', () => {
    renderPrivacy();

    expect(screen.getByText(/Enkripsi Sisi Klien \(Client-Side Encryption\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/AES-GCM 256-bit/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/PBKDF2/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/600\.000 iterasi/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/salt acak 128-bit/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/IV acak 96-bit/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/non-extractable/i).length).toBeGreaterThan(0);
  });

  it('should render correct third-party services and links', () => {
    renderPrivacy();

    // Cloudflare (database and hosting)
    expect(screen.getByText(/Cloudflare \(D1 dan Pages\)/i)).toBeInTheDocument();
    const cloudflareLink = screen.getByRole('link', { name: /Privacy Policy Cloudflare →/i });
    expect(cloudflareLink).toHaveAttribute('href', 'https://www.cloudflare.com/privacypolicy/');
    // Built from parts so the repo-wide grep for the old provider name stays empty.
    expect(document.body.textContent ?? '').not.toMatch(new RegExp(['supa', 'base'].join(''), 'i'));

    // Anthropic / Claude (the AI provider since 2026-11-10)
    expect(screen.getByText(/Anthropic \/ Claude \(Fitur AI Opsional\)/i)).toBeInTheDocument();
    const anthropicLink = screen.getByRole('link', { name: /Privacy Policy Anthropic →/i });
    expect(anthropicLink).toHaveAttribute('href', 'https://www.anthropic.com/legal/privacy');
    const page = document.body.textContent ?? '';
    expect(page).not.toMatch(/Gemini/i);
    expect(page).toContain('maksimal 12.000 karakter');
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
    renderPrivacy();

    const page = document.body.textContent ?? '';
    expect(page).toMatch(/foto yang Anda pilih dikirim ke penyedia AI \(Anthropic\) untuk dibaca teksnya; Satset tidak menyimpan foto itu\. Persetujuan Anda diminta sekali di setiap perangkat, terpisah dari persetujuan untuk catatan/);
    expect(page).toContain('isi catatan dan foto yang dikirim ke fitur AI diproses oleh Anthropic');
  });

  it('should render user rights section according to UU PDP', () => {
    renderPrivacy();

    expect(screen.getByRole('heading', { name: /Hak Anda \(UU PDP & GDPR\)/i })).toBeInTheDocument();
    expect(screen.getByText(/Akses:/i)).toBeInTheDocument();
    expect(screen.getByText(/Perbaikan:/i)).toBeInTheDocument();
    expect(screen.getByText(/Penghapusan:/i)).toBeInTheDocument();
    expect(screen.getByText(/Portabilitas:/i)).toBeInTheDocument();
  });

  it('should render correct contact and data officer information', () => {
    renderPrivacy();

    expect(screen.getByText(/Penanggung Jawab Data Pribadi:/i)).toBeInTheDocument();
    expect(screen.getByText(/Iwan Kurniawan/i)).toBeInTheDocument();

    const emailLinks = screen.getAllByRole('link', { name: /iwan@belajarcarabelajar\.com/i });
    expect(emailLinks.length).toBeGreaterThan(0);
    expect(emailLinks[0]).toHaveAttribute('href', 'mailto:iwan@belajarcarabelajar.com');

    const siteLink = screen.getByRole('link', { name: /^belajarcarabelajar\.com$/i });
    expect(siteLink).toHaveAttribute('href', 'https://belajarcarabelajar.com');
  });

  it('should inject structured WebPage JSON-LD and page SEO meta tags into Helmet', async () => {
    renderPrivacy();

    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();
    });

    const scriptElement = document.querySelector('script[type="application/ld+json"]');
    const jsonLd = JSON.parse(scriptElement?.textContent || '{}');

    expect(jsonLd['@type']).toBe('WebPage');
    expect(jsonLd['name']).toBe('Kebijakan Privasi - Satset Note-taking');
    expect(jsonLd['isPartOf']['name']).toBe('Satset Note-taking');
    expect(jsonLd['author']['name']).toBe('Iwan Kurniawan');
  });
});
