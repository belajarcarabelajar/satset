import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Billing from '../Billing';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Set high test timeout for heavy VPS CPU loads
vi.setConfig({ testTimeout: 60000 });

// Mock sub-dependencies to isolate the Billing page component
const mockUser = {
  id: 'user-789',
  email: 'subscriber@satset.com',
};

// Mock authentication hook
const mockUseSupabaseAuth = vi.fn();
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => mockUseSupabaseAuth(),
}));

// Mock subscription state hook
const mockUseSubscription = vi.fn();
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: (opts?: unknown) => mockUseSubscription(opts),
}));

// Mock currency conversion rate hook
vi.mock('@/hooks/useCurrencyRate', () => ({
  useCurrencyRate: () => ({ rate: 15500 }),
}));

// Mock the SubscriptionManager component to keep tests focused and robust
vi.mock('../../components/pricing/SubscriptionManager', () => ({
  SubscriptionManager: ({ billingCycle, currency, exchangeRate }: { billingCycle: string; currency: string; exchangeRate: number }) => (
    <div data-testid="subscription-manager">
      Mocked SubscriptionManager: {billingCycle} - {currency} (rate: {exchangeRate})
    </div>
  ),
}));

describe('Billing Page - Comprehensive Functional, Access Gate, Subscription & SEO Helmet Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Default authenticated & unsubscribed state
    mockUseSupabaseAuth.mockReturnValue({ user: mockUser });
    mockUseSubscription.mockReturnValue({ subscription: null, isCreatorBypass: false });
  });

  const renderBilling = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/app/billing']}>
          <Billing />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should render Sign in Required message and block billing features for unauthenticated users', () => {
    // Simulate unauthenticated user
    mockUseSupabaseAuth.mockReturnValue({ user: null });

    renderBilling();

    // Verify presence of Shield icon text and descriptive warnings
    expect(screen.getByText('Sign in Required')).toBeInTheDocument();
    expect(screen.getByText('Please sign in to manage your subscription and billing.')).toBeInTheDocument();

    // Check CTA links to auth and pricing
    const signInBtn = screen.getByRole('button', { name: /Sign In/i });
    expect(signInBtn).toBeInTheDocument();
    const viewPlansBtn = screen.getByRole('button', { name: /View Plans/i });
    expect(viewPlansBtn).toBeInTheDocument();

    // Make sure subscription actions are not loaded
    expect(screen.queryByTestId('subscription-manager')).not.toBeInTheDocument();
    expect(screen.queryByText("You're on the Free Plan")).not.toBeInTheDocument();
  });

  it('should display the Free Plan tier prompt and comparative upgrade choices for authenticated free users', () => {
    renderBilling();

    // Verify main header and breadcrumbs
    expect(screen.getByRole('heading', { level: 2, name: /Billing & Subscription/i })).toBeInTheDocument();
    expect(screen.getAllByText('App')[0]).toBeInTheDocument();

    // Verify Free Plan upgrade promotion card renders
    expect(screen.getByText("You're on the Free Plan")).toBeInTheDocument();
    expect(screen.getByText(/Upgrade to/i)).toBeInTheDocument();
    expect(screen.getByText('Pro')).toBeInTheDocument();
    expect(screen.getByText('Team')).toBeInTheDocument();

    // Assert link / upgrade CTA exists
    const upgradeBtn = screen.getByRole('button', { name: /View Plans & Upgrade/i });
    expect(upgradeBtn).toBeInTheDocument();

    // SubscriptionManager must remain hidden
    expect(screen.queryByTestId('subscription-manager')).not.toBeInTheDocument();
  });

  it('should render the robust SubscriptionManager dashboard when authenticated subscriber has an active plan', () => {
    // Simulate active subscription
    const mockSubscription = {
      id: 'sub-active-456',
      status: 'active',
      plan_id: 'pro-monthly',
    };
    mockUseSubscription.mockReturnValue({ subscription: mockSubscription, isCreatorBypass: false });

    renderBilling();

    // SubscriptionManager dashboard should render
    const subManager = screen.getByTestId('subscription-manager');
    expect(subManager).toBeInTheDocument();
    expect(subManager.textContent).toContain('Mocked SubscriptionManager: monthly - USD (rate: 15500)');

    // Upgrade promotion card should not render
    expect(screen.queryByText("You're on the Free Plan")).not.toBeInTheDocument();
  });

  it('should render the robust SubscriptionManager dashboard when user has creator bypass privileges', () => {
    // Simulate active creator bypass
    mockUseSubscription.mockReturnValue({ subscription: null, isCreatorBypass: true });

    renderBilling();

    // SubscriptionManager dashboard should render
    const subManager = screen.getByTestId('subscription-manager');
    expect(subManager).toBeInTheDocument();
    expect(subManager.textContent).toContain('Mocked SubscriptionManager: monthly - USD (rate: 15500)');

    // Upgrade promotion card should not render
    expect(screen.queryByText("You're on the Free Plan")).not.toBeInTheDocument();
  });

  it('should render comparative Quick Links cards and footer navigation options', () => {
    renderBilling();

    // Compare Plans Card
    expect(screen.getByText('Compare Plans')).toBeInTheDocument();
    expect(screen.getByText('See all features and pricing tiers')).toBeInTheDocument();

    // Help Center Card
    expect(screen.getByText('Help Center')).toBeInTheDocument();
    expect(screen.getByText('Billing FAQs and support')).toBeInTheDocument();

    // Account Settings Card
    expect(screen.getByText('Account Settings')).toBeInTheDocument();
    expect(screen.getByText('Profile, security, and preferences')).toBeInTheDocument();

    // Footer copyright information
    expect(screen.getByText(/© \d{4} Satset Note-taking\./i)).toBeInTheDocument();
  });

  it('should inject correct Helmet SEO metadata and robots constraints to prevent billing indexation', async () => {
    renderBilling();

    // Helmet can write the title before the other head tags, so every tag is
    // awaited, not only the title (same flake as the Integrations test).
    await waitFor(() => {
      expect(document.title).toBe('Billing & Subscription — Satset Note-taking');

      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toBeInTheDocument();
      expect(canonicalLink?.getAttribute('href')).toBe('https://satset.belajarcarabelajar.com/app/billing');

      const robotsMeta = document.querySelector('meta[name="robots"]');
      expect(robotsMeta).toBeInTheDocument();
      expect(robotsMeta?.getAttribute('content')).toBe('noindex, nofollow');
    });
  });
});
