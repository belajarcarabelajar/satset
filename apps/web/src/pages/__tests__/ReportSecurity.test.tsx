import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ReportSecurity from '../ReportSecurity';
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

describe('ReportSecurity Page - Robust Functional, Accessibility & SEO Metadata Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderReportSecurity = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <ReportSecurity />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the main headers and descriptions', () => {
    renderReportSecurity();

    // Verify main page title
    const mainHeading = screen.getByRole('heading', { level: 1 });
    expect(mainHeading).toBeInTheDocument();
    expect(mainHeading.textContent).toContain('Report Security Vulnerability');

    // Subtitle check
    expect(screen.getByText(/Help us make Satset Note-taking safer for everyone/i)).toBeInTheDocument();
  });

  it('should handle navigation back using the header back button', () => {
    renderReportSecurity();

    const backButton = screen.getAllByRole('button')[0];
    expect(backButton).toBeInTheDocument();

    // Click back button
    fireEvent.click(backButton);
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('should render the responsible disclosure policy card and Safe Harbor details', () => {
    renderReportSecurity();

    expect(screen.getByRole('heading', { name: /Responsible Disclosure Policy/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Safe Harbor \(Perlindungan Hukum\)/i })).toBeInTheDocument();
    expect(screen.getByText(/good faith/i)).toBeInTheDocument();
  });

  it('should render how to report card and report preparation steps', () => {
    renderReportSecurity();

    expect(screen.getByRole('heading', { name: /How to Report/i })).toBeInTheDocument();
    expect(screen.getByText(/Deskripsi Vulnerability:/i)).toBeInTheDocument();
    expect(screen.getByText(/Steps to Reproduce:/i)).toBeInTheDocument();
    expect(screen.getByText(/Impact:/i)).toBeInTheDocument();
    expect(screen.getByText(/Proof of Concept \(PoC\):/i)).toBeInTheDocument();
  });

  it('should render the submit email contact card and mailto button link', () => {
    renderReportSecurity();

    expect(screen.getByText(/Security Team Contact/i)).toBeInTheDocument();
    expect(screen.getAllByText(/iwan@belajarcarabelajar\.com/i).length).toBeGreaterThan(0);

    const submitLink = screen.getByRole('link', { name: /Kirim Laporan/i });
    expect(submitLink).toBeInTheDocument();
    expect(submitLink).toHaveAttribute(
      'href',
      'mailto:iwan@belajarcarabelajar.com?subject=[SECURITY REPORT] Vulnerability in Satset Note-taking'
    );
  });

  it('should render the response timeline checkpoints', () => {
    renderReportSecurity();

    expect(screen.getByRole('heading', { name: /Response Timeline/i })).toBeInTheDocument();
    expect(screen.getByText(/24-48 Jam/i)).toBeInTheDocument();
    expect(screen.getByText(/1 Minggu/i)).toBeInTheDocument();
    expect(screen.getByText(/Selesai/i)).toBeInTheDocument();
  });

  it('should handle bottom CTA back to security deep dive navigation click', () => {
    renderReportSecurity();

    const bottomBackButton = screen.getByRole('button', { name: /Kembali ke Security Deep Dive/i });
    expect(bottomBackButton).toBeInTheDocument();
    fireEvent.click(bottomBackButton);
    expect(mockNavigate).toHaveBeenCalledWith('/security');
  });

  it('should inject correct canonical, noindex robots and meta tags into Helmet', async () => {
    renderReportSecurity();

    // Helmet can write the title before the other head tags, so every tag is
    // awaited, not only the title (same flake as the Integrations test).
    await waitFor(() => {
      expect(document.title).toBe('Report Security Issue - Satset Note-taking');

      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toHaveAttribute('href', 'https://satset.belajarcarabelajar.com/report-security');

      const robotsMeta = document.querySelector('meta[name="robots"]');
      expect(robotsMeta).toHaveAttribute('content', 'noindex, follow');
    });
  });
});
