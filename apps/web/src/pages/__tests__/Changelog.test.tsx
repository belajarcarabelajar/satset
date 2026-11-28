import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Changelog from '../Changelog';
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

describe('Changelog Page - Functional, Navigation, and Helmet SEO Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderChangelog = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <Changelog />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the main title, subtitle, and primary sections', () => {
    renderChangelog();

    // Main header check (H1 element)
    const mainHeading = screen.getByRole('heading', { level: 1 });
    expect(mainHeading).toBeInTheDocument();
    expect(mainHeading.textContent).toContain('Changelog');

    // Subtitle check
    expect(screen.getByText(/Track our progress and see what's new/i)).toBeInTheDocument();

    // Version History header
    expect(screen.getByRole('heading', { name: /Version History/i })).toBeInTheDocument();

    // Roadmap / What's Coming Next section
    expect(screen.getByRole('heading', { name: /What's Coming Next/i })).toBeInTheDocument();

    // Version Types Legend section
    expect(screen.getByRole('heading', { name: /Version Types/i })).toBeInTheDocument();

    // Stay Updated CTA card header
    expect(screen.getByRole('heading', { name: /Stay Updated/i })).toBeInTheDocument();
  });

  it('should navigate back when the back button at the top header is clicked', () => {
    renderChangelog();

    // The back button is a ghost button with an ArrowLeft icon in the header
    const buttons = screen.getAllByRole('button');
    // The top back button is the first button in the document hierarchy
    const backButton = buttons[0];
    expect(backButton).toBeInTheDocument();

    fireEvent.click(backButton);
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('should render the latest version highlight card and its contents', () => {
    renderChangelog();

    // Check latest release tag is present
    expect(screen.getByText('Latest Release')).toBeInTheDocument();

    // Card should render the version number (e.g. "Version 2.11.0" or similar)
    const latestHeading = screen.getByRole('heading', { name: /Version \d+\.\d+\.\d+/i });
    expect(latestHeading).toBeInTheDocument();

    // Check description of latest version card
    expect(screen.getByText('The latest and greatest from Satset Note-taking')).toBeInTheDocument();
  });

  it('should render the roadmap items correctly in the roadmap preview card', () => {
    renderChangelog();

    expect(screen.getByText('Advanced Search')).toBeInTheDocument();
    expect(screen.getByText('Collaboration Features')).toBeInTheDocument();
    expect(screen.getByText('Rich Media Support')).toBeInTheDocument();
    expect(screen.getByText('Templates System')).toBeInTheDocument();
    expect(screen.getByText('Browser Extensions')).toBeInTheDocument();

    // Roadmap suggestion email link
    const suggestEmailLink = screen.getByRole('link', { name: /iwan@belajarcarabelajar\.com/i });
    expect(suggestEmailLink).toBeInTheDocument();
    expect(suggestEmailLink.getAttribute('href')).toBe('mailto:iwan@belajarcarabelajar.com');
  });

  it('should render the legend badges in the version types card', () => {
    renderChangelog();

    expect(screen.getByText('Major')).toBeInTheDocument();
    expect(screen.getByText('Minor')).toBeInTheDocument();
    expect(screen.getByText('Patch')).toBeInTheDocument();
    expect(screen.getByText('Breaking changes')).toBeInTheDocument();
    expect(screen.getByText('New features')).toBeInTheDocument();
    expect(screen.getByText('Bug fixes')).toBeInTheDocument();
  });

  it('should render action buttons correctly in the Stay Updated card and trigger navigation', () => {
    renderChangelog();

    const statusButton = screen.getByRole('button', { name: /System Status/i });
    expect(statusButton).toBeInTheDocument();
    fireEvent.click(statusButton);
    expect(mockNavigate).toHaveBeenCalledWith('/status');

    const helpButton = screen.getByRole('button', { name: /Help Center/i });
    expect(helpButton).toBeInTheDocument();
    fireEvent.click(helpButton);
    expect(mockNavigate).toHaveBeenCalledWith('/help');

    const tryButton = screen.getByRole('button', { name: /Try Satset Now/i });
    expect(tryButton).toBeInTheDocument();
    fireEvent.click(tryButton);
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('should trigger navigation back to home when bottom Kembali ke Beranda button is clicked', () => {
    renderChangelog();

    const backHomeButton = screen.getByRole('button', { name: /Kembali ke Beranda/i });
    expect(backHomeButton).toBeInTheDocument();
    fireEvent.click(backHomeButton);
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('should inject WebPage JSON-LD schema, canonical, and index robots tags into Helmet', async () => {
    renderChangelog();

    // Helmet can write one head tag before the others, so every head tag read
    // is awaited, not only the first script (same flake as the Integrations test).
    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();

      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toBeInTheDocument();
      expect(canonicalLink?.getAttribute('href')).toBe('https://satset.belajarcarabelajar.com/changelog');

      const robotsMeta = document.querySelector('meta[name="robots"]');
      expect(robotsMeta).toBeInTheDocument();
      expect(robotsMeta?.getAttribute('content')).toBe('index, follow');

      const scriptTags = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
      const webPageScript = scriptTags.find(tag => tag.textContent?.includes('"@type":"WebPage"'));

      expect(webPageScript).toBeDefined();
      const schemaData = JSON.parse(webPageScript?.textContent || '{}');
      expect(schemaData['@context']).toBe('https://schema.org');
      expect(schemaData['@type']).toBe('WebPage');
      expect(schemaData.name).toContain('Changelog');
      expect(schemaData.author['@type']).toBe('Person');
      expect(schemaData.author.name).toBe('Iwan Kurniawan');
    });
  });
});
