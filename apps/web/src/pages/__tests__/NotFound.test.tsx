import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';
import NotFound from '../NotFound';

expect.extend(matchers);

// Mock location path
const mockPathname = vi.fn().mockReturnValue('/invalid-route-123');
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useLocation: () => ({
      pathname: mockPathname(),
    }),
  };
});

describe('NotFound Page - Functional and Helmet SEO Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderNotFound = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <NotFound />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the 404 page title, description, and link to home', () => {
    renderNotFound();

    // Check main visual headings
    expect(screen.getByRole('heading', { level: 1, name: '404' })).toBeInTheDocument();
    expect(screen.getByText('Oops! Page not found')).toBeInTheDocument();

    // Check navigation link
    const returnLink = screen.getByRole('link', { name: /Return to Home/i });
    expect(returnLink).toBeInTheDocument();
    expect(returnLink.getAttribute('href')).toBe('/');
  });

  it('should correctly configure Helmet SEO tags with noindex and nofollow directives', async () => {
    renderNotFound();

    // Wait a brief tick for react-helmet-async to render tags into jsdom
    await vi.waitFor(() => {
      const titleTag = document.title;
      expect(titleTag).toBe('404 - Halaman Tidak Ditemukan | Satset Note-taking');
    });

    const metaDescription = document.querySelector('meta[name="description"]');
    expect(metaDescription).toBeInTheDocument();
    expect(metaDescription?.getAttribute('content')).toBe(
      'Maaf, halaman yang Anda cari tidak ditemukan. Kembali ke halaman utama Satset Note-taking.'
    );

    const metaRobots = document.querySelector('meta[name="robots"]');
    expect(metaRobots).toBeInTheDocument();
    expect(metaRobots?.getAttribute('content')).toBe('noindex, nofollow');

    // Open Graph SEO checks
    const ogType = document.querySelector('meta[property="og:type"]');
    expect(ogType?.getAttribute('content')).toBe('website');

    const ogTitle = document.querySelector('meta[property="og:title"]');
    expect(ogTitle?.getAttribute('content')).toBe('404 - Halaman Tidak Ditemukan | Satset Note-taking');

    // Twitter checks
    const twitterCreator = document.querySelector('meta[name="twitter:creator"]');
    expect(twitterCreator?.getAttribute('content')).toBe('@belajarcarabelajar');
  });

  it('should log the invalid route path when in development environment', () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    // Stub import.meta.env.DEV to true
    vi.stubEnv('DEV', 'true');

    renderNotFound();

    expect(consoleSpy).toHaveBeenCalledWith(
      '[ERROR]',
      '[NotFound] 404 Error: User attempted to access non-existent route:',
      '/invalid-route-123'
    );

    consoleSpy.mockRestore();
    vi.unstubAllEnvs();
  });
});
