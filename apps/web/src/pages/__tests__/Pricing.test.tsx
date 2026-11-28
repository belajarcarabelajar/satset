import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

expect.extend(matchers);

// Set high test timeout for heavy VPS loads
vi.setConfig({ testTimeout: 60000 });

// Mock react-router's useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock custom hooks
const mockUser = vi.fn();
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => ({
    user: mockUser(),
  }),
}));

const mockCurrentTier = vi.fn().mockReturnValue('free');
const mockIsActive = vi.fn().mockReturnValue(false);
const mockHasUsedTrial = vi.fn().mockReturnValue(false);
const mockCreateCheckout = vi.fn();
const mockChangePlan = vi.fn();

vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => ({
    currentTier: mockCurrentTier(),
    isActive: mockIsActive(),
    hasUsedTrial: mockHasUsedTrial(),
    createCheckout: mockCreateCheckout,
    changePlan: mockChangePlan,
  }),
  PLAN_PRODUCTS: {
    pro: {
      monthly: 'prod_1IL3uQWDELAPcDReuIESmR',
      yearly: 'prod_2U11ADrUYqvhkIDHnL89US',
    },
    team: {
      monthly: 'prod_55ktYniv6TFR0AVEW84P5t',
      yearly: 'prod_1zVUGTtZR4PF1l7KHMQznT',
    },
  },
}));

const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}));

const mockRate = vi.fn().mockReturnValue(16000);
vi.mock('@/hooks/useCurrencyRate', () => ({
  useCurrencyRate: () => ({
    rate: mockRate(),
    isLoading: false,
    error: null,
  }),
}));

import Pricing from '../Pricing';

describe('Pricing Page - Robust Functional, Navigation, and Helmet SEO Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUser.mockReturnValue(null); // default unauthenticated
    mockCurrentTier.mockReturnValue('free');
    mockIsActive.mockReturnValue(false);
    mockHasUsedTrial.mockReturnValue(false);
    mockRate.mockReturnValue(16000);
  });

  const renderPricing = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <Pricing />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the pricing header, breadcrumbs, and early-bird urgency banner', () => {
    renderPricing();

    // Verify header title
    const mainHeading = screen.getByRole('heading', { level: 2, name: /Simple Pricing, Powerful Features/i });
    expect(mainHeading).toBeInTheDocument();

    // Verify breadcrumb
    expect(screen.getAllByText('Home').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Pricing').length).toBeGreaterThanOrEqual(1);

    // Verify Early Adopter Pricing banner
    expect(screen.getByText(/Early Adopter Pricing/i)).toBeInTheDocument();
    expect(screen.getByText(/Lock in these rates before our public launch/i)).toBeInTheDocument();
  });

  it('should render the default plan comparison cards on a monthly cycle in USD', () => {
    renderPricing();

    // Verify 3 plan names are visible
    expect(screen.getByRole('heading', { level: 3, name: /^Free$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /^Pro$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /^Team$/i })).toBeInTheDocument();

    // Verify initial monthly prices
    expect(screen.getByText('$0')).toBeInTheDocument();
    expect(screen.getByText('$8')).toBeInTheDocument();
    expect(screen.getByText('$10')).toBeInTheDocument();

    // Monthly suffix checks
    const monthSuffixes = screen.getAllByText(/\/mo/i);
    expect(monthSuffixes.length).toBeGreaterThanOrEqual(2);
  });

  it('should toggle prices to annual cycle and show appropriate discount indicators when billing toggle is changed', () => {
    renderPricing();

    // Find the toggle (PricingToggle uses buttons or inputs, let's locate "Annual" button)
    const annualButton = screen.getAllByRole('button').find(el => el.textContent?.includes('Annual'));
    expect(annualButton).toBeDefined();

    // Trigger click on Annual
    fireEvent.click(annualButton!);

    // Verify annual prices (Pro: $6/mo, Team: $8/mo)
    expect(screen.getByText('$6')).toBeInTheDocument();
    expect(screen.getByText('$8')).toBeInTheDocument();

    // Verify save tags / discount labels
    expect(screen.getByText(/Save ~20%/i)).toBeInTheDocument();
  });

  it('should calculate and format dynamic IDR values using exchange rate when currency selector is changed', () => {
    renderPricing();

    // Find dynamic currency IDR selector button
    const idrButton = screen.getAllByRole('button').find(el => el.textContent?.includes('IDR'));
    expect(idrButton).toBeDefined();

    // Click IDR
    fireEvent.click(idrButton!);

    // Dynamic checks with psychological pricing:
    // Pro: $8 * 16000 = 128,000 -> rounded up to 130,000 - 1000 = 129,000
    // Team: $10 * 16000 = 160,000 -> rounded to 160,000 - 1000 = 159,000
    expect(screen.getByText(/Rp\s*129.000/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Rp\s*159.000/i).length).toBeGreaterThanOrEqual(1);
  });

  it('should render ComparisonTable, CompetitorComparison, and FAQSection subcomponents properly', () => {
    renderPricing();

    // Check Comparison Table heading
    expect(screen.getByRole('heading', { level: 3, name: /Compare Features/i })).toBeInTheDocument();

    // Check Competitor Comparison heading
    expect(screen.getByRole('heading', { level: 3, name: /Why Satset\?/i })).toBeInTheDocument();
    expect(screen.getByText('See why learners choose Satset over the alternatives.')).toBeInTheDocument();

    // Check FAQ Section heading
    expect(screen.getByRole('heading', { level: 3, name: /Frequently Asked Questions/i })).toBeInTheDocument();
  });

  it('should redirect anonymous users to auth sign-in page when trying to subscribe', () => {
    mockUser.mockReturnValue(null); // Unauthenticated
    renderPricing();

    // Verify Pro card CTA button redirects to auth
    const trialButton = screen.getByRole('button', { name: /Start 14-Day Free Trial/i });
    expect(trialButton).toBeInTheDocument();

    const link = trialButton.closest('a');
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/auth');
  });

  it('should trigger checkout session creation for logged-in free user when subscribing to a tier', async () => {
    mockUser.mockReturnValue({ id: 'user-123', email: 'free-user@example.com' });
    mockCurrentTier.mockReturnValue('free');
    mockIsActive.mockReturnValue(false);

    renderPricing();

    const trialButton = screen.getByRole('button', { name: /Start 14-Day Free Trial/i });
    fireEvent.click(trialButton); // Pro tier

    await waitFor(() => {
      expect(mockCreateCheckout).toHaveBeenCalledWith({
        productId: 'prod_1IL3uQWDELAPcDReuIESmR', // Monthly Pro ID
        units: undefined,
      });
    });
  });

  it('should render active subscriber card and manage billing redirection actions for active subscribers', () => {
    mockUser.mockReturnValue({ id: 'user-123', email: 'pro-user@example.com' });
    mockCurrentTier.mockReturnValue('pro');
    mockIsActive.mockReturnValue(true);

    renderPricing();

    // Verify Active subscriber banner reads "You're on the Pro plan"
    const bannerText = screen.getByText(/You're on the/i);
    expect(bannerText).toBeInTheDocument();
    expect(bannerText.textContent).toContain('pro');

    // Verify Manage Billing CTA exists
    const manageBillingBtn = screen.getByRole('button', { name: /Manage Billing/i });
    expect(manageBillingBtn).toBeInTheDocument();
  });

  it('should trigger plan change mutations directly when active subscriber clicks to upgrade tier', async () => {
    mockUser.mockReturnValue({ id: 'user-123', email: 'pro-user@example.com' });
    mockCurrentTier.mockReturnValue('pro');
    mockIsActive.mockReturnValue(true);

    renderPricing();

    // An active subscriber trying to upgrade to Team tier
    const upgradeTeamButton = screen.getByRole('button', { name: /Upgrade to Team/i });
    expect(upgradeTeamButton).toBeInTheDocument();

    fireEvent.click(upgradeTeamButton);

    await waitFor(() => {
      expect(mockChangePlan).toHaveBeenCalledWith({
        productId: 'prod_55ktYniv6TFR0AVEW84P5t', // Monthly Team ID
        units: 1,
      });
      expect(mockToast).toHaveBeenCalledWith({
        title: 'Plan Changed Successfully!',
        description: "You're now on TEAM.",
      });
    });
  });

  it('should successfully inject SoftwareApplication schema LD+JSON script and social meta tags into Helmet', async () => {
    renderPricing();

    // Helmet can write one head tag before the others, so every head tag read
    // is awaited, not only the first script (same flake as the Integrations test).
    await waitFor(() => {
      const scriptElement = document.querySelector('script[type="application/ld+json"]');
      expect(scriptElement).not.toBeNull();

      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toBeInTheDocument();
      expect(canonicalLink?.getAttribute('href')).toBe('https://satset.belajarcarabelajar.com/pricing');

      const ogTitle = document.querySelector('meta[property="og:title"]');
      expect(ogTitle?.getAttribute('content')).toBe('Pricing & Plans \u2014 Satset Note-taking');

      const ogImage = document.querySelector('meta[property="og:image"]');
      expect(ogImage?.getAttribute('content')).toBe('https://satset.belajarcarabelajar.com/og-pricing.png');

      const scriptTags = Array.from(document.querySelectorAll('script[type="application/ld+json"]'));
      const softwareAppScript = scriptTags.find(tag => tag.textContent?.includes('"@type":"SoftwareApplication"'));

      expect(softwareAppScript).toBeDefined();
      const schemaData = JSON.parse(softwareAppScript?.textContent || '{}');
      expect(schemaData['@context']).toBe('https://schema.org');
      expect(schemaData['@type']).toBe('SoftwareApplication');
      expect(schemaData.name).toBe('Satset Note-taking');
      expect(schemaData.offers.length).toBeGreaterThanOrEqual(3);
    });
  });

  it('keeps the closing band Contact Sales button transparent so its white label shows on the blue band', () => {
    renderPricing();

    // The Team plan card has its own Contact Sales button; the closing band one has the white border.
    const contactButton = screen
      .getAllByRole('button', { name: /Contact Sales/i })
      .find((button) => button.className.split(/\s+/).includes('border-white'));
    expect(contactButton).toBeDefined();
    const classes = contactButton!.className.split(/\s+/);

    // The outline variant paints bg-background (white in light mode) under text-white.
    expect(classes).toContain('text-white');
    expect(classes).not.toContain('bg-background');
    expect(classes).toContain('bg-transparent');
    // On hover the outline variant would switch the label to the dark accent foreground.
    expect(classes).not.toContain('hover:text-accent-foreground');
  });
});
