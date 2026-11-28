import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import Status from '../Status';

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

const healthResponse = (status: number, body: unknown) =>
  Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );

const healthyFetch = () => vi.fn().mockImplementation(() => healthResponse(200, { ok: true }));

describe('Status Page - Functional, Navigation, and Helmet SEO Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
  });


  const renderStatus = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <Status />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the main title, subtitle, and layout in loading state', () => {
    // Stub fetch to stay pending to test loading/checking UI
    const pendingFetch = vi.fn().mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal('fetch', pendingFetch);

    renderStatus();

    // Check header
    const mainHeading = screen.getByRole('heading', { level: 1, name: /System Status/i });
    expect(mainHeading).toBeInTheDocument();
    expect(screen.getByText(/Health check langsung dari browser kamu ke layanan Satset/i)).toBeInTheDocument();

    // Check loading indicator in Overall Status Card
    expect(screen.getByText('Memeriksa layanan…')).toBeInTheDocument();
    expect(screen.getByText('Memulai pengecekan…')).toBeInTheDocument();

    // Check initial service indicators list
    expect(screen.getByText('Web Application')).toBeInTheDocument();
    expect(screen.getByText('Database & API')).toBeInTheDocument();
    expect(screen.getByText('Cloudflare D1 + Pages Functions')).toBeInTheDocument();
    expect(screen.getAllByText('Checking…')).toHaveLength(2);

    // Verify infrastructure details
    expect(screen.getByRole('heading', { name: /Infrastruktur/i })).toBeInTheDocument();
    expect(screen.getByText('Vite + React + TypeScript + Tailwind CSS')).toBeInTheDocument();
    expect(screen.getByText('Cloudflare D1 (SQLite)')).toBeInTheDocument();
    expect(screen.getByText('Anthropic Claude API')).toBeInTheDocument();

    // Verify Disclaimer and Notes
    expect(screen.getByRole('heading', { name: /Catatan Penting/i })).toBeInTheDocument();
    expect(screen.getByText(/client-side health check/i)).toBeInTheDocument();
  });

  it('says the photo chosen for photo-to-text goes to Anthropic, with its own consent', () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => new Promise(() => {})));

    renderStatus();

    const page = document.body.textContent ?? '';
    expect(page).toMatch(/foto yang Anda pilih dikirim ke penyedia AI \(Anthropic\) untuk dibaca teksnya; Satset tidak menyimpan foto itu\. Persetujuan Anda diminta sekali di setiap perangkat, terpisah dari persetujuan untuk catatan/);
  });

  it('should navigate back when the back button in the header is clicked', async () => {
    // Mock standard successful fetch
    const mockFetch = healthyFetch();
    vi.stubGlobal('fetch', mockFetch);

    renderStatus();

    // Wait for health checks to resolve to prevent un-acted state updates
    await waitFor(() => {
      expect(screen.getByText('Semua Layanan Beroperasi Normal')).toBeInTheDocument();
    });

    // Top-left ArrowLeft back button
    const backButtons = screen.getAllByRole('button');
    const backButton = backButtons[0];
    fireEvent.click(backButton);

    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('should successfully query and report operational services when fetch requests succeed', async () => {
    const mockFetch = healthyFetch();
    vi.stubGlobal('fetch', mockFetch);

    renderStatus();

    // Wait for checks to resolve
    await waitFor(() => {
      expect(screen.getByText('Semua Layanan Beroperasi Normal')).toBeInTheDocument();
    });

    // Only the app's own health endpoint is probed
    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe('/api/health');

    // Check badges
    expect(screen.getAllByText('Operational')).toHaveLength(2);

    // Check details
    expect(screen.getByText(/Merespons dalam \d+ms\./i)).toBeInTheDocument();
    expect(screen.getByText('Halaman berhasil dimuat — frontend berfungsi.')).toBeInTheDocument();
  });

  it('should handle connection errors gracefully and report down status', async () => {
    const mockFetch = vi.fn().mockImplementation(() => Promise.reject(new Error('Connection Failed')));
    vi.stubGlobal('fetch', mockFetch);

    renderStatus();

    await waitFor(() => {
      expect(screen.getByText('1/2 Layanan Operational')).toBeInTheDocument();
    });

    // Web App is operational (frontend), Database & API is down
    expect(screen.getAllByText('Down')).toHaveLength(1);
    expect(screen.getByText('Tidak dapat terhubung ke server Satset.')).toBeInTheDocument();
  });

  it('should handle timeout errors correctly during health check queries', async () => {
    const mockFetch = vi.fn().mockImplementation(() => {
      const abortError = new DOMException('The user aborted a request.', 'AbortError');
      return Promise.reject(abortError);
    });
    vi.stubGlobal('fetch', mockFetch);

    renderStatus();

    await waitFor(() => {
      expect(screen.getByText('1/2 Layanan Operational')).toBeInTheDocument();
    });

    expect(screen.getAllByText('Down')).toHaveLength(1);
    expect(screen.getAllByText('Timeout setelah 10 detik.')).toHaveLength(1);
  });

  it('reports Database & API down when /api/health answers 503 {ok: false}', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => healthResponse(503, { ok: false })));

    renderStatus();

    await waitFor(() => {
      expect(screen.getByText('1/2 Layanan Operational')).toBeInTheDocument();
    });

    expect(screen.getAllByText('Down')).toHaveLength(1);
    expect(screen.getByText('Database tidak merespons (HTTP 503).')).toBeInTheDocument();
  });

  it('reports Database & API down when /api/health answers 200 without ok true', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(() => healthResponse(200, { ok: false })));

    renderStatus();

    await waitFor(() => {
      expect(screen.getByText('1/2 Layanan Operational')).toBeInTheDocument();
    });

    expect(screen.getAllByText('Down')).toHaveLength(1);
    expect(screen.getByText('Database tidak merespons (HTTP 200).')).toBeInTheDocument();
  });

  it('should trigger health checks on click of refresh button', async () => {
    const mockFetch = healthyFetch();
    vi.stubGlobal('fetch', mockFetch);

    renderStatus();

    await waitFor(() => {
      expect(screen.getByText('Semua Layanan Beroperasi Normal')).toBeInTheDocument();
    });

    // Reset mock count to count fresh probe calls
    mockFetch.mockClear();

    // Click refresh button
    const refreshButton = screen.getByRole('button', { name: /Refresh/i });
    expect(refreshButton).toBeInTheDocument();
    fireEvent.click(refreshButton);

    await waitFor(() => {
      expect(mockFetch).toHaveBeenCalledTimes(1); // /api/health probed again
    });
  });

  it('should display the current version card and support link navigation to changelog', async () => {
    const mockFetch = healthyFetch();
    vi.stubGlobal('fetch', mockFetch);

    renderStatus();

    // Wait for health checks to resolve to prevent un-acted state updates
    await waitFor(() => {
      expect(screen.getByText('Semua Layanan Beroperasi Normal')).toBeInTheDocument();
    });

    // Check version labels
    expect(screen.getByText('Versi Saat Ini')).toBeInTheDocument();
    expect(screen.getByText('v2.6.0')).toBeInTheDocument();
    expect(screen.getByText('Dirilis 16 Februari 2026')).toBeInTheDocument();

    // Click Lihat Changelog button inside version card
    const viewChangelogButton = screen.getByRole('button', { name: /Lihat Changelog/i });
    expect(viewChangelogButton).toBeInTheDocument();
    fireEvent.click(viewChangelogButton);

    expect(mockNavigate).toHaveBeenCalledWith('/changelog');
  });

  it('should verify troubleshooting and bottom CTA buttons work accurately', async () => {
    const mockFetch = healthyFetch();
    vi.stubGlobal('fetch', mockFetch);

    renderStatus();

    // Wait for health checks to resolve to prevent un-acted state updates
    await waitFor(() => {
      expect(screen.getByText('Semua Layanan Beroperasi Normal')).toBeInTheDocument();
    });

    // Pusat Bantuan CTA button
    const helpButton = screen.getByRole('button', { name: /Pusat Bantuan/i });
    expect(helpButton).toBeInTheDocument();
    fireEvent.click(helpButton);
    expect(mockNavigate).toHaveBeenCalledWith('/help');

    // Changelog CTA button in bottom section
    const bottomChangelogButton = screen.getByRole('button', { name: /^Changelog$/i });
    expect(bottomChangelogButton).toBeInTheDocument();
    fireEvent.click(bottomChangelogButton);
    expect(mockNavigate).toHaveBeenCalledWith('/changelog');

    // Bottom Kembali ke Beranda button
    const backHomeButton = screen.getByRole('button', { name: /Kembali ke Beranda/i });
    expect(backHomeButton).toBeInTheDocument();
    fireEvent.click(backHomeButton);
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('should inject WebPage JSON-LD schema, canonical, and index robots tags into Helmet', async () => {
    const mockFetch = healthyFetch();
    vi.stubGlobal('fetch', mockFetch);

    renderStatus();

    // Helmet can write one head tag before the others, so every head tag read
    // is awaited, not only the first script (same flake as the Integrations test).
    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();

      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toBeInTheDocument();
      expect(canonicalLink?.getAttribute('href')).toBe('https://satset.belajarcarabelajar.com/status');

      const robotsMeta = document.querySelector('meta[name="robots"]');
      expect(robotsMeta).toBeInTheDocument();
      expect(robotsMeta?.getAttribute('content')).toBe('index, follow');

      const ogTitleMeta = document.querySelector('meta[property="og:title"]');
      expect(ogTitleMeta).toBeInTheDocument();
      expect(ogTitleMeta?.getAttribute('content')).toBe('System Status \u2014 Satset Note-taking');

      const twitterCreatorMeta = document.querySelector('meta[name="twitter:creator"]');
      expect(twitterCreatorMeta).toBeInTheDocument();
      expect(twitterCreatorMeta?.getAttribute('content')).toBe('@belajarcarabelajar');

      const scriptTags = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
      const webPageScript = scriptTags.find(tag => tag.textContent?.includes('"@type":"WebPage"'));

      expect(webPageScript).toBeDefined();
      const schemaData = JSON.parse(webPageScript?.textContent || '{}');
      expect(schemaData['@context']).toBe('https://schema.org');
      expect(schemaData['@type']).toBe('WebPage');
      expect(schemaData.name).toBe('System Status \u2014 Satset Note-taking');
      expect(schemaData.author['@type']).toBe('Person');
      expect(schemaData.author.name).toBe('Iwan Kurniawan');
    });
  });
});
