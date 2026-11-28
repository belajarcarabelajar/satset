import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import About from '../About';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Mock react-router's useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('About Page - Robust Functional & Accessibility Audit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderAbout = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <About />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the creator main headings and subtitle', () => {
    renderAbout();

    // Verify main page title
    const mainHeading = screen.getByRole('heading', { level: 1 });
    expect(mainHeading).toBeInTheDocument();
    expect(mainHeading.textContent).toBe('About the Creator');

    // Verify creator name card
    const nameHeading = screen.getByRole('heading', { level: 3, name: /I W A N K U R N I A W A N/i });
    expect(nameHeading).toBeInTheDocument();

    // Verify subtitle/job title
    expect(screen.getByText('CONTENT CREATOR & AI DIGITAL MARKETER')).toBeInTheDocument();
  });

  it('should handle navigation back to the landing page when clicking back button', () => {
    renderAbout();

    // Find the back button (the one with the arrow-left icon, first button)
    const backButton = screen.getAllByRole('button')[0];
    expect(backButton).toBeInTheDocument();

    // Trigger click event
    fireEvent.click(backButton);

    // Verify navigate was called with root path
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('should render accurate creator contact links', () => {
    renderAbout();

    // Map pin text
    expect(screen.getByText('Bandung, Jawa Barat')).toBeInTheDocument();

    // Phone link
    const phoneLink = screen.getByRole('link', { name: /\+62 821-2926-7114/i });
    expect(phoneLink).toHaveAttribute('href', 'tel:+6282129267114');

    // Email link
    const emailLink = screen.getByRole('link', { name: /iwan@belajarcarabelajar.com/i });
    expect(emailLink).toHaveAttribute('href', 'mailto:iwan@belajarcarabelajar.com');

    // Website link
    const websiteLink = screen.getByRole('link', { name: /^belajarcarabelajar\.com$/i });
    expect(websiteLink).toHaveAttribute('href', 'https://belajarcarabelajar.com');
  });

  it('should render correct social profile links', () => {
    renderAbout();

    // Portfolio link
    const portfolioLink = screen.getByRole('link', { name: /Portfolio/i });
    expect(portfolioLink).toHaveAttribute('href', 'https://bit.ly/iwan-portfolio');

    // Instagram link
    const instagramLink = screen.getByRole('link', { name: /^@belajarcarabelajar$/i });
    expect(instagramLink).toHaveAttribute('href', 'https://www.instagram.com/belajarcarabelajar/');

    // LinkedIn link
    const linkedInLink = screen.getByRole('link', { name: /LinkedIn/i });
    expect(linkedInLink).toHaveAttribute('href', 'https://www.linkedin.com/in/iwan-kurniawan21/');
  });

  it('should render professional experience section', () => {
    renderAbout();

    expect(screen.getByRole('heading', { name: /Professional Experience/i })).toBeInTheDocument();
    
    // Check specific experience content
    expect(screen.getByText('Content Creator and Digital Marketer')).toBeInTheDocument();
    
    // There are multiple "@belajarcarabelajar" (one in contact/social links, one in experiences)
    const companyTags = screen.getAllByText('@belajarcarabelajar');
    expect(companyTags.length).toBeGreaterThanOrEqual(2);
    companyTags.forEach(tag => expect(tag).toBeInTheDocument());

    expect(screen.getByText('Blog & SEO Writer for Educational Content')).toBeInTheDocument();
  });

  it('should render education and scholarships section', () => {
    renderAbout();

    expect(screen.getByRole('heading', { name: /Education & Scholarship/i })).toBeInTheDocument();
    expect(screen.getByText(/Universitas Indonesia - GPA: 3.91/i)).toBeInTheDocument();
    expect(screen.getByText(/JABAR Future Leader Scholarship/i)).toBeInTheDocument();
  });

  it('should render honors and awards section', () => {
    renderAbout();

    expect(screen.getByRole('heading', { name: /Honors & Awards/i })).toBeInTheDocument();
    expect(screen.getByText('1st Place on Global Leaderboard – Learn Earth: Adaptive Learning')).toBeInTheDocument();
    expect(screen.getByText('Youth Pioneer in Education')).toBeInTheDocument();
  });

  it('should render certifications section', () => {
    renderAbout();

    expect(screen.getByRole('heading', { name: /Certifications/i })).toBeInTheDocument();
    expect(screen.getByText('Gemini Certified Educator by Google (valid through September 2028)')).toBeInTheDocument();
  });

  it('should render organization & projects section', () => {
    renderAbout();

    expect(screen.getByRole('heading', { name: /Organization & Projects/i })).toBeInTheDocument();
    expect(screen.getByText('BCB Study Community')).toBeInTheDocument();
    expect(screen.getByText('BCB School of Freedom')).toBeInTheDocument();
  });

  it('should render dynamic call to action section with home redirection link', () => {
    renderAbout();

    expect(screen.getByRole('heading', { level: 3, name: /Experience Satset Note-taking/i })).toBeInTheDocument();
    
    // Find the try satset button link
    const tryButton = screen.getByRole('button', { name: /Try Satset Note-taking/i });
    expect(tryButton).toBeInTheDocument();

    const tryLink = tryButton.closest('a');
    expect(tryLink).not.toBeNull();
    expect(tryLink).toHaveAttribute('href', '/');
  });

  it('should inject structured Person JSON-LD and page meta tags into Helmet', async () => {
    renderAbout();

    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();
    });

    const scriptElement = document.querySelector('script[type="application/ld+json"]');
    const jsonLd = JSON.parse(scriptElement?.textContent || '{}');

    expect(jsonLd['@type']).toBe('Person');
    expect(jsonLd['name']).toBe('Iwan Kurniawan');
    expect(jsonLd['jobTitle']).toBe('Content Creator & AI Digital Marketer');
    expect(jsonLd['alumniOf']['name']).toBe('Universitas Indonesia');
  });
});
