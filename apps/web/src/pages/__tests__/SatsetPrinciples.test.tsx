import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import SatsetPrinciples from '../SatsetPrinciples';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

describe('SatsetPrinciples Page - Robust Functional & Accessibility Audit Tests', () => {
  const renderPrinciples = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <SatsetPrinciples />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the main page title and hero philosophy header', () => {
    renderPrinciples();

    // Verify main page title in the header
    const mainHeading = screen.getByRole('heading', { level: 1 });
    expect(mainHeading).toBeInTheDocument();
    expect(mainHeading.textContent).toBe('Prinsip Satset Note-taking');

    // Verify hero section philosophy header
    const heroHeading = screen.getByRole('heading', { level: 2 });
    expect(heroHeading).toBeInTheDocument();
    expect(heroHeading.textContent).toContain('Filosofi');
    expect(heroHeading.textContent).toContain('Satset');
  });

  it('should render the five core principles cards with their titles and descriptions', () => {
    renderPrinciples();

    // Verify titles of the five core cards
    const corePrinciples = [
      'Prinsip Velocity',
      'Prinsip Simplicity',
      'Prinsip Intelligence',
      'Prinsip Security',
      'Prinsip Interoperability'
    ];

    corePrinciples.forEach(principle => {
      const heading = screen.getByRole('heading', { level: 3, name: principle });
      expect(heading).toBeInTheDocument();
    });

    // Check specific text content for some principles to confirm rendering
    expect(screen.getByText(/Tangkap ide secepat kilat/i)).toBeInTheDocument();
    expect(screen.getByText(/Kesederhanaan yang memberdayakan/i)).toBeInTheDocument();
    expect(screen.getByText(/AI yang membantu di belakang layar/i)).toBeInTheDocument();
    expect(screen.getByText(/Privasi dengan End-to-End Encryption untuk judul dan isi catatan/i)).toBeInTheDocument();
    expect(screen.queryByText(/Privasi mutlak/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/vault Obsidian|tersinkronisasi/i)).not.toBeInTheDocument();
    expect(screen.getByText(/Ekspor catatan sebagai file Markdown standar/i)).toBeInTheDocument();
    expect(screen.getByText(/lewat API agen/i)).toBeInTheDocument();
  });

  it('should render correct comparison sections for old way vs satset way', () => {
    renderPrinciples();

    // Section title
    expect(screen.getByRole('heading', { level: 3, name: /Satset dalam Praktik/i })).toBeInTheDocument();

    // Column headers
    expect(screen.getByRole('heading', { level: 4, name: /Cara Lama/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 4, name: /Cara Satset/i })).toBeInTheDocument();

    // Specific list items in the comparison lists
    expect(screen.getByText(/3 klik untuk membuat catatan baru/i)).toBeInTheDocument();
    expect(screen.getByText(/AI bantu generate judul otomatis/i)).toBeInTheDocument();
  });

  it('should render all navigation buttons and call-to-action links correctly', () => {
    renderPrinciples();

    // Header back button link to "/"
    const headerBackButton = screen.getByRole('link', { name: /Kembali$/i });
    expect(headerBackButton).toHaveAttribute('href', '/');

    // Call-to-action header
    expect(screen.getByRole('heading', { level: 3, name: /Siap Merasakan Perbedaannya\?/i })).toBeInTheDocument();

    // CTA link to register/auth
    const registerLink = screen.getByRole('link', { name: /Mulai Satset Sekarang/i });
    expect(registerLink).toHaveAttribute('href', '/auth');

    // CTA link back to home
    const homeLink = screen.getByRole('link', { name: /Kembali ke Beranda/i });
    expect(homeLink).toHaveAttribute('href', '/');
  });

  it('should inject structured Article JSON-LD into Helmet', async () => {
    renderPrinciples();

    // Wait for the script tag to be in the DOM
    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();
    });

    const scriptElement = document.querySelector('script[type="application/ld+json"]');
    const jsonLd = JSON.parse(scriptElement?.textContent || '{}');

    expect(jsonLd['@type']).toBe('Article');
    expect(jsonLd['headline']).toBe('Prinsip Satset - Filosofi Produktivitas yang Mengutamakan Kecepatan dan Keamanan');
    expect(jsonLd['author']['name']).toBe('Iwan Kurniawan');
    expect(jsonLd['publisher']['name']).toBe('Satset Note-taking');
    expect(jsonLd['description']).not.toMatch(/obsidian/i);
  });
});
