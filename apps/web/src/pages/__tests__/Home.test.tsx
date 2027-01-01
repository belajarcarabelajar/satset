import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import Home from '../Home';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Mock dynamic page imports to prevent module resolution or network failures during test execution
vi.mock('@/pages/Auth', () => ({
  default: () => <div>Mocked Auth Page</div>
}));

vi.mock('@/pages/Index', () => ({
  default: () => <div>Mocked Index Page</div>
}));

describe('Home Page - Robust Functional & Accessibility Audit Tests', () => {
  const renderHome = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <Home />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the hero header and blazingly fast tagline', () => {
    renderHome();
    
    // Check that the hero title is rendered correctly
    const heroTitle = screen.getByRole('heading', { level: 2 });
    expect(heroTitle).toBeInTheDocument();
    expect(heroTitle.textContent).toContain('Capture Ideas');
    expect(heroTitle.textContent).toContain('Blazingly Fast');
  });

  it('should render the main navigation branding and links', () => {
    renderHome();

    // Check main brand/title
    const brandName = screen.getByRole('heading', { level: 1 });
    expect(brandName).toBeInTheDocument();
    expect(brandName.textContent).toContain('Satset Note-taking');

    // Verify presence of Sign In and Get Started links
    const signInButton = screen.getByRole('button', { name: /Sign In/i });
    expect(signInButton).toBeInTheDocument();

    const getStartedButton = screen.getByRole('button', { name: /Get Started/i });
    expect(getStartedButton).toBeInTheDocument();
  });

  it('should render all marketing feature cards', () => {
    renderHome();

    // Ensure core feature cards are rendered by checking card headings
    const expectedFeatures = [
      'End-to-End Encryption',
      'Cari Instan',
      'Auto Backup & Sync',
      'Pin & Archive',
      'Smart Labels',
      'Fleksibel di Mana Saja',
      'Respons Super-cepat',
      'AI Powered',
      'Import/Export'
    ];

    expectedFeatures.forEach(feature => {
      const cardTitle = screen.getByRole('heading', { name: feature });
      expect(cardTitle).toBeInTheDocument();
    });
  });

  it('should render correct navigation destination attributes on links', () => {
    renderHome();

    // Verify Sign In link path
    const signInLink = screen.getByRole('button', { name: /Sign In/i }).closest('a');
    expect(signInLink).not.toBeNull();
    expect(signInLink).toHaveAttribute('href', '/auth');

    // Verify Get Started link path
    const getStartedLink = screen.getByRole('button', { name: /Get Started/i }).closest('a');
    expect(getStartedLink).not.toBeNull();
    expect(getStartedLink).toHaveAttribute('href', '/app');

    // Verify Panduan Pemula link path
    const guideLink = screen.getByRole('button', { name: /Panduan Pemula/i }).closest('a');
    expect(guideLink).not.toBeNull();
    expect(guideLink).toHaveAttribute('href', '/beginner-guide');
  });

  it('should trigger hover imports without throwing errors', () => {
    renderHome();

    // Get started button links have dynamic imports on mouse enter
    const signInLink = screen.getByRole('button', { name: /Sign In/i }).closest('a');
    expect(signInLink).not.toBeNull();

    // Simulate mouse entering
    expect(() => {
      if (signInLink) {
        fireEvent.mouseEnter(signInLink);
      }
    }).not.toThrow();

    const getStartedLink = screen.getByRole('button', { name: /Get Started/i }).closest('a');
    expect(getStartedLink).not.toBeNull();

    expect(() => {
      if (getStartedLink) {
        fireEvent.mouseEnter(getStartedLink);
      }
    }).not.toThrow();
  });

  it('should inject structured JSON-LD data and meta tags in the Helmet provider', async () => {
    renderHome();

    // Wait for react-helmet-async's asynchronous head mutation to settle
    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();
    });

    const scriptElement = document.querySelector('script[type="application/ld+json"]');
    expect(scriptElement?.textContent).toContain('SoftwareApplication');
    expect(scriptElement?.textContent).toContain('Satset Note-taking');
    expect(scriptElement?.textContent).toContain('ProductivityApplication');
  });

  describe('footer copyright', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('shows the current year', () => {
      vi.useFakeTimers({ toFake: ['Date'], now: new Date(2028, 5, 15) });
      renderHome();
      expect(screen.getByText('© 2028 Satset Note-taking. All rights reserved.')).toBeInTheDocument();
    });
  });

  it('keeps the closing band pricing button transparent so its white label shows on the blue band', () => {
    renderHome();

    const pricingButton = screen.getByRole('button', { name: /Lihat Paket & Harga/i });
    const classes = pricingButton.className.split(/\s+/);

    // The outline variant paints bg-background (white in light mode) under text-white.
    expect(classes).toContain('text-white');
    expect(classes).not.toContain('bg-background');
    expect(classes).toContain('bg-transparent');
    // On hover the outline variant would switch the label to the dark accent foreground.
    expect(classes).not.toContain('hover:text-accent-foreground');
  });
});
