import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { PricingCard } from '../PricingCard';
import React from 'react';
import { MemoryRouter } from 'react-router';
import * as matchers from '@testing-library/jest-dom/matchers';
import { Crown } from 'lucide-react';
import type { PricingTier } from '../PricingData';

expect.extend(matchers);

describe('PricingCard Component Tests', () => {
  const mockProTier: PricingTier = {
    name: 'Pro',
    description: 'Perfect for power users',
    price: { monthly: 8, annual: 80 },
    icon: Crown,
    features: ['Feature 1', 'Feature 2'],
    cta: 'Subscribe to Pro',
    ctaLink: '/signup?plan=pro',
    ctaVariant: 'default',
    popular: true,
    trial: { days: 14, requireCard: false },
    priceId: 'price_123',
    iconColor: 'text-blue-500'
  };

  const mockTeamTier: PricingTier = {
    name: 'Team',
    description: 'Perfect for small teams',
    price: { monthly: 15, annual: 150 },
    icon: Crown,
    features: ['Team Feature 1'],
    cta: 'Subscribe to Team',
    ctaLink: '/signup?plan=team',
    ctaVariant: 'default',
    popular: false,
    trial: null,
    priceId: 'price_456',
    iconColor: 'text-purple-500'
  };

  const defaultProps = {
    tier: mockProTier,
    billingCycle: 'monthly' as const,
    currency: 'USD' as const,
  };

  const renderWithRouter = (ui: React.ReactElement) => {
    return render(<MemoryRouter>{ui}</MemoryRouter>);
  };

  it('renders tier details, price, features and guest CTA properly', () => {
    renderWithRouter(<PricingCard {...defaultProps} />);
    expect(screen.getByText('Pro')).toBeInTheDocument();
    expect(screen.getByText('Perfect for power users')).toBeInTheDocument();
    expect(screen.getByText('Feature 1')).toBeInTheDocument();
    expect(screen.getByText('Feature 2')).toBeInTheDocument();
    expect(screen.getByText('$8')).toBeInTheDocument();
    
    // Trial is enabled by default for monthly guest if hasUsedTrial is false
    expect(screen.getAllByText(/Start 14-Day Free Trial/i).length).toBeGreaterThan(0);
    expect(screen.getByText('Most Popular')).toBeInTheDocument(); // Because popular: true
  });

  it('formats IDR correctly applying psychological pricing', () => {
    renderWithRouter(<PricingCard {...defaultProps} currency="IDR" exchangeRate={16000} />);
    // 8 * 16000 = 128,000 -> Round to nearest 10k (130k) - 1k = 129,000
    expect(screen.getByText('Rp 129.000')).toBeInTheDocument();
  });

  it('displays Current Plan state', () => {
    renderWithRouter(
      <PricingCard
        {...defaultProps}
        isLoggedIn={true}
        isSubscriptionActive={true}
        currentTier="pro"
      />
    );
    expect(screen.getAllByText('Your Plan').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /Current Plan/i })).toBeDisabled();
  });

  it('calls onSubscribe when clicking subscribe as a logged-in user', () => {
    const onSubscribeMock = vi.fn();
    renderWithRouter(
      <PricingCard
        {...defaultProps}
        isLoggedIn={true}
        onSubscribe={onSubscribeMock}
      />
    );
    const btn = screen.getByRole('button', { name: /Start 14-Day Free Trial/i });
    fireEvent.click(btn);
    expect(onSubscribeMock).toHaveBeenCalledWith('pro', undefined);
  });

  it('displays units input for Team plan and calculates correct total', () => {
    const onSubscribeMock = vi.fn();
    renderWithRouter(
      <PricingCard
        tier={mockTeamTier}
        billingCycle="monthly"
        currency="USD"
        isLoggedIn={true}
        onSubscribe={onSubscribeMock}
      />
    );
    
    expect(screen.getByText('Number of Members')).toBeInTheDocument();
    expect(screen.getByText('Total: $15 /month')).toBeInTheDocument();

    const input = screen.getByRole('spinbutton');
    fireEvent.change(input, { target: { value: '3' } });
    
    expect(screen.getByText('Total: $45 /month')).toBeInTheDocument();

    const btn = screen.getByRole('button', { name: /Subscribe to Team/i });
    fireEvent.click(btn);
    // Called with units = 3
    expect(onSubscribeMock).toHaveBeenCalledWith('team', 3);
  });

  it('displays Upgrade button and calls onChangePlan', () => {
    const onChangePlanMock = vi.fn();
    renderWithRouter(
      <PricingCard
        tier={mockTeamTier}
        billingCycle="monthly"
        currency="USD"
        isLoggedIn={true}
        isSubscriptionActive={true}
        currentTier="pro" // Active on Pro, looking at Team (can upgrade)
        onChangePlan={onChangePlanMock}
      />
    );

    const btn = screen.getByRole('button', { name: /Upgrade to Team/i });
    expect(btn).toBeInTheDocument();

    fireEvent.click(btn);
    // Defaults units = 1
    expect(onChangePlanMock).toHaveBeenCalledWith('team', 1);
  });

  it('displays Manage Subscription for downgrades', () => {
    renderWithRouter(
      <PricingCard
        {...defaultProps} // Pro tier
        isLoggedIn={true}
        isSubscriptionActive={true}
        currentTier="team" // Active on Team, looking at Pro (downgrade)
      />
    );
    const link = screen.getByRole('link', { name: /Manage Subscription/i });
    expect(link).toHaveAttribute('href', '/app/billing');
  });

  it('shows loading spinner when upgradingTier matches', () => {
    renderWithRouter(
      <PricingCard
        tier={mockTeamTier}
        billingCycle="monthly"
        currency="USD"
        isLoggedIn={true}
        isSubscriptionActive={true}
        currentTier="pro"
        upgradingTier="team"
        onChangePlan={vi.fn()}
      />
    );
    // Text changes slightly when loading/upgrading
    const btn = screen.getByRole('button', { name: /Upgrade to Team/i });
    expect(btn).toBeDisabled();
    // Loader2 spinner should be present inside the button
    const spinner = document.querySelector('.animate-spin');
    expect(spinner).toBeInTheDocument();
  });
});
