import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Security from '../Security';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import { securityClaims, SECURITY_LIMIT_TOPICS } from '@/content/securityClaims';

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

describe('Security Page - Robust Functional, Accessibility & SEO Metadata Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderSecurity = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <Security />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the main header and description', () => {
    renderSecurity();

    // Main page title check
    const mainHeading = screen.getByRole('heading', { level: 1 });
    expect(mainHeading).toBeInTheDocument();
    expect(mainHeading.textContent).toContain('Security Deep Dive');

    // Subtitle check
    expect(screen.getByText(/Penjelasan teknis tentang keamanan Satset Note-taking/i)).toBeInTheDocument();
  });

  it('should handle navigation back using the header back button', () => {
    renderSecurity();

    const backButton = screen.getAllByRole('button')[0];
    expect(backButton).toBeInTheDocument();

    // Click back button
    fireEvent.click(backButton);
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('names Anthropic (Claude) as the AI provider in the FAQ', () => {
    renderSecurity();

    const page = document.body.textContent ?? '';
    expect(page).toContain('lalu dikirim ke Anthropic (Claude)');
    expect(page).not.toMatch(/Google AI|Gemini/);
  });

  it('says the photo chosen for photo-to-text goes to Anthropic, with its own consent', () => {
    renderSecurity();

    const page = document.body.textContent ?? '';
    expect(page).toMatch(/foto yang Anda pilih dikirim ke penyedia AI \(Anthropic\) untuk dibaca teksnya; Satset tidak menyimpan foto itu\. Persetujuan Anda diminta sekali di setiap perangkat, terpisah dari persetujuan untuk catatan/);
  });

  it('should render client-side encryption cards and bullet points', () => {
    renderSecurity();

    expect(screen.getByRole('heading', { name: /Enkripsi Client-Side/i })).toBeInTheDocument();
    expect(screen.getAllByText(/AES-GCM 256-bit/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/PBKDF2/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Non-Extractable Keys/i).length).toBeGreaterThan(0);
  });

  it('should render the transparency notice with the passphrase scheme and its four limits', () => {
    const { container } = renderSecurity();

    expect(screen.getByRole('heading', { name: /Transparansi: Yang Dilindungi dan Batasannya/i })).toBeInTheDocument();
    const text = container.textContent ?? '';
    expect(text).toContain(securityClaims.summary);
    for (const topic of SECURITY_LIMIT_TOPICS) {
      expect(text).toContain(securityClaims.limits[topic]);
    }
    expect(text).not.toMatch(/User ID \+ email/i);
    expect(text).not.toMatch(/bukan zero-knowledge E2EE/i);
    // AC-9: Telegram photos reach Anthropic only after the account-wide consent, and are not stored.
    expect(text).toMatch(/Foto yang Anda kirim ke bot Telegram baru dikirim ke penyedia AI \(Anthropic\)/);
    expect(text).toMatch(/OCR foto Telegram di aplikasi web; pengaturan ini berlaku untuk satu akun, bukan per perangkat, dan Satset tidak menyimpan foto itu/);
  });

  it('should render key derivation, encryption, and decryption architectures', () => {
    renderSecurity();

    expect(screen.getByText(/1. Key Derivation/i)).toBeInTheDocument();
    expect(screen.getByText(/2. Encryption Process/i)).toBeInTheDocument();
    expect(screen.getByText(/3. Decryption Process/i)).toBeInTheDocument();
    expect(screen.getByText(/4. Key Versioning/i)).toBeInTheDocument();
  });

  it('should render extra security layer items', () => {
    renderSecurity();

    expect(screen.getByRole('heading', { name: /Lapisan Keamanan Tambahan/i })).toBeInTheDocument();
    expect(screen.getByText(/HTTPS\/TLS 1.3/i)).toBeInTheDocument();
    expect(screen.getByText(/Kebijakan Akses di Server/i)).toBeInTheDocument();
    expect(screen.getAllByText(/tolak secara default/i).length).toBeGreaterThan(0);
  });

  it('should render limitations section (what encryption does not protect)', () => {
    renderSecurity();

    expect(screen.getByRole('heading', { name: /Batasan — Apa yang TIDAK Dilindungi:/i })).toBeInTheDocument();
    expect(screen.getByText(/Determined Insider Attack/i)).toBeInTheDocument();
    expect(screen.getByText(/Local Device Compromise/i)).toBeInTheDocument();
    expect(screen.getByText(/Physical Access Attack/i)).toBeInTheDocument();
    expect(screen.getByText(/Metadata Leakage/i)).toBeInTheDocument();
    expect(screen.getByText(/AI Features Exposure/i)).toBeInTheDocument();
  });

  it('should render all technical specifications metrics', () => {
    renderSecurity();

    expect(screen.getByRole('heading', { name: /Spesifikasi Teknis/i })).toBeInTheDocument();
    expect(screen.getByText(/Encryption Algorithm/i)).toBeInTheDocument();
    expect(screen.getByText(/Key Size/i)).toBeInTheDocument();
    expect(screen.getByText(/Transport Security/i)).toBeInTheDocument();
    expect(screen.getByText(/Key Rotation/i)).toBeInTheDocument();
  });

  it('should render FAQ questions and answers', () => {
    renderSecurity();

    expect(screen.getByRole('heading', { name: /Security FAQ/i })).toBeInTheDocument();
    expect(screen.getByText(/Q: Apakah ini End-to-End Encryption \(E2EE\)\?/i)).toBeInTheDocument();
    expect(screen.getByText(/Q: Apakah kode sumber terbuka\?/i)).toBeInTheDocument();
  });

  it('answers the hosting FAQ with the v3 design: database plus source code cannot open notes', () => {
    renderSecurity();

    const page = document.body.textContent ?? '';
    expect(page).toContain('Q: Apakah data saya aman dari Cloudflare/hosting provider?');
    expect(page).toContain('akses database ditambah kode sumber tidak cukup untuk membuka catatan');
    expect(page).toContain('Tanpa passphrase dan kunci pemulihan, catatan tidak bisa dipulihkan oleh siapa pun');
    expect(page).not.toMatch(/kode derivasi/i);
    expect(page).not.toMatch(/merekonstruksi key/i);
  });

  it('says the DEK rests in IndexedDB on the device, not only in memory', () => {
    renderSecurity();

    const page = document.body.textContent ?? '';
    expect(page).toContain('DEK disimpan di IndexedDB perangkat sebagai CryptoKey yang tidak bisa diekspor');
    expect(page).not.toMatch(/React state/);
    expect(page).not.toMatch(/Key hanya di memori browser/);
    expect(page).not.toMatch(/hilang saat tab\/browser ditutup/);
  });

  it('should handle bottom CTA buttons to navigate to Privacy, Help, and Report Security', () => {
    renderSecurity();

    const privacyButton = screen.getByRole('button', { name: /Privacy Policy/i });
    expect(privacyButton).toBeInTheDocument();
    fireEvent.click(privacyButton);
    expect(mockNavigate).toHaveBeenCalledWith('/privacy');

    const helpButton = screen.getByRole('button', { name: /Help Center/i });
    expect(helpButton).toBeInTheDocument();
    fireEvent.click(helpButton);
    expect(mockNavigate).toHaveBeenCalledWith('/help');

    const reportButton = screen.getByRole('button', { name: /Report Security Issue/i });
    expect(reportButton).toBeInTheDocument();
    fireEvent.click(reportButton);
    expect(mockNavigate).toHaveBeenCalledWith('/report-security');

    const backHomeButton = screen.getByRole('button', { name: /Kembali ke Beranda/i });
    expect(backHomeButton).toBeInTheDocument();
    fireEvent.click(backHomeButton);
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('should inject structured FAQPage JSON-LD and page SEO meta tags into Helmet', async () => {
    renderSecurity();

    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();
    });

    const scriptElement = document.querySelector('script[type="application/ld+json"]');
    const jsonLd = JSON.parse(scriptElement?.textContent || '{}');

    expect(jsonLd['@type']).toBe('FAQPage');
    expect(jsonLd['mainEntity'].length).toBeGreaterThan(0);
    expect(jsonLd['mainEntity'][0]['name']).toContain('Apakah Satset Note-taking menggunakan End-to-End Encryption?');
  });
});
