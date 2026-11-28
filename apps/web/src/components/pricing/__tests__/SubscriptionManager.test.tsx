import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SubscriptionManager } from '../SubscriptionManager';
import { MemoryRouter } from 'react-router';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockToast = vi.fn();
vi.mock('@/hooks/use-toast', () => ({
  useToast: () => ({
    toast: mockToast,
  }),
}));

const mockCancelSubscription = vi.fn();
const mockPauseSubscription = vi.fn();
const mockResumeSubscription = vi.fn();
const mockChangePlan = vi.fn();
const mockOpenBillingPortal = vi.fn();

vi.mock('@/hooks/useSubscription', () => ({
  PLAN_PRODUCTS: {
    free: { monthly: 'prod_free_m', yearly: 'prod_free_y' },
    pro: { monthly: 'prod_pro_m', yearly: 'prod_pro_y' },
    team: { monthly: 'prod_team_m', yearly: 'prod_team_y' },
  },
  PLAN_PRICING: {
    free: { monthly: 0, yearly: 0 },
    pro: { monthly: 8, yearly: 80 },
    team: { monthly: 15, yearly: 150 },
  },
  useSubscription: vi.fn(),
}));

import { useSubscription } from '@/hooks/useSubscription';

describe('SubscriptionManager Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const setupMock = (overrides = {}) => {
    vi.mocked(useSubscription).mockReturnValue({
      subscription: {
        id: 'sub_123',
        creem_subscription_id: 'creem_sub_999',
        status: 'active',
        current_period_start: '2026-05-01T00:00:00Z',
        current_period_end: '2026-06-01T00:00:00Z',
      },
      currentTier: 'pro',
      isActive: true,
      isPaused: false,
      willCancel: false,
      hasCreemCustomer: true,
      isSimulated: false,
      cancelSubscription: mockCancelSubscription,
      pauseSubscription: mockPauseSubscription,
      resumeSubscription: mockResumeSubscription,
      changePlan: mockChangePlan,
      openBillingPortal: mockOpenBillingPortal,
      isCancelLoading: false,
      isPauseLoading: false,
      isResumeLoading: false,
      isChangePlanLoading: false,
      isBillingPortalLoading: false,
      isCreatorBypass: false,
      ...overrides,
    });
  };

  it('renders null when there is no active subscription and no creator bypass', () => {
    setupMock({
      subscription: null,
      isActive: false,
      isCreatorBypass: false,
    });

    const { container } = render(
      <MemoryRouter>
        <SubscriptionManager billingCycle="monthly" />
      </MemoryRouter>
    );

    expect(container.firstChild).toBeNull();
  });

  it('renders correctly for creator bypass mode', () => {
    setupMock({
      subscription: null,
      isActive: true,
      isCreatorBypass: true,
      currentTier: 'pro',
    });

    render(
      <MemoryRouter>
        <SubscriptionManager billingCycle="monthly" />
      </MemoryRouter>
    );

    expect(screen.getByText(/Your Current Plan:/i)).toBeInTheDocument();
    expect(screen.getByText(/^pro$/i)).toBeInTheDocument();
    expect(screen.getByText('bypass-mode')).toBeInTheDocument();
    expect(screen.getAllByText('Active')[0]).toBeInTheDocument();
  });

  it('renders subscription details and formatted billing period start/end', () => {
    setupMock();

    render(
      <MemoryRouter>
        <SubscriptionManager billingCycle="monthly" />
      </MemoryRouter>
    );

    expect(screen.getByText('creem_sub_999')).toBeInTheDocument();
    expect(screen.getAllByText('Active')[0]).toBeInTheDocument();
    expect(screen.getByText(/Your Current Plan:/i)).toBeInTheDocument();
    expect(screen.getByText(/^pro$/i)).toBeInTheDocument();
    
    // Check dates (in Indonesia locale format)
    expect(screen.getByText('1 Mei 2026')).toBeInTheDocument();
    expect(screen.getByText('1 Juni 2026')).toBeInTheDocument();
  });

  it('displays simulated badge when subscription is simulated', () => {
    setupMock({
      isSimulated: true,
    });

    render(
      <MemoryRouter>
        <SubscriptionManager billingCycle="monthly" />
      </MemoryRouter>
    );

    expect(screen.getByText('Simulated')).toBeInTheDocument();
  });

  it('shows resume button and handles resume action when subscription is paused', async () => {
    setupMock({
      isActive: false,
      isPaused: true,
      subscription: {
        id: 'sub_123',
        status: 'paused',
        current_period_start: '2026-05-01T00:00:00Z',
        current_period_end: '2026-06-01T00:00:00Z',
      },
    });

    render(
      <MemoryRouter>
        <SubscriptionManager billingCycle="monthly" />
      </MemoryRouter>
    );

    const resumeBtn = screen.getByRole('button', { name: /Resume Subscription/i });
    expect(resumeBtn).toBeInTheDocument();

    fireEvent.click(resumeBtn);
    expect(mockResumeSubscription).toHaveBeenCalledTimes(1);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({
        title: 'Subscription Resumed!',
      }));
    });
  });

  it('triggers upgrade plan change when upgrade button is clicked', async () => {
    setupMock({
      currentTier: 'pro',
    });

    render(
      <MemoryRouter>
        <SubscriptionManager billingCycle="monthly" />
      </MemoryRouter>
    );

    const upgradeBtn = screen.getByRole('button', { name: /Upgrade to Team/i });
    expect(upgradeBtn).toBeInTheDocument();

    fireEvent.click(upgradeBtn);
    
    // No Stripe-style prorationBehavior: the hook default matches Creem's update_behavior.
    expect(mockChangePlan).toHaveBeenCalledTimes(1);
    expect(mockChangePlan.mock.calls[0][0]).toStrictEqual({ productId: 'prod_team_m' });
  });

  it('triggers downgrade plan change when downgrade button is clicked', async () => {
    setupMock({
      currentTier: 'team',
    });

    render(
      <MemoryRouter>
        <SubscriptionManager billingCycle="monthly" />
      </MemoryRouter>
    );

    const downgradeBtn = screen.getByRole('button', { name: /Downgrade to Pro/i });
    expect(downgradeBtn).toBeInTheDocument();

    fireEvent.click(downgradeBtn);
    
    // No Stripe-style prorationBehavior: the hook default matches Creem's update_behavior.
    expect(mockChangePlan).toHaveBeenCalledTimes(1);
    expect(mockChangePlan.mock.calls[0][0]).toStrictEqual({ productId: 'prod_pro_m' });
  });

  it('handles pause mutation click and opens confirmation dialog', async () => {
    setupMock();

    render(
      <MemoryRouter>
        <SubscriptionManager billingCycle="monthly" />
      </MemoryRouter>
    );

    const pauseBtn = screen.getByRole('button', { name: /Pause/i });
    fireEvent.click(pauseBtn);

    await waitFor(() => {
      expect(screen.getByText('Pause subscription?')).toBeInTheDocument();
    });
    
    const confirmActionBtn = screen.getByRole('button', { name: 'Pause subscription' });
    fireEvent.click(confirmActionBtn);

    await waitFor(() => {
      expect(mockPauseSubscription).toHaveBeenCalledTimes(1);
    });
  });

  it('handles cancel mutation click and opens confirmation dialog', async () => {
    setupMock();

    render(
      <MemoryRouter>
        <SubscriptionManager billingCycle="monthly" />
      </MemoryRouter>
    );

    const cancelBtn = screen.getByRole('button', { name: /Cancel/i });
    fireEvent.click(cancelBtn);

    await waitFor(() => {
      expect(screen.getByText('Cancel subscription?')).toBeInTheDocument();
    });
    
    const confirmActionBtn = screen.getByRole('button', { name: 'Cancel subscription' });
    fireEvent.click(confirmActionBtn);

    await waitFor(() => {
      expect(mockCancelSubscription).toHaveBeenCalledWith({ cancelMode: 'scheduled' });
    });
  });

  it('triggers billing portal navigation', () => {
    setupMock();

    render(
      <MemoryRouter>
        <SubscriptionManager billingCycle="monthly" />
      </MemoryRouter>
    );

    const portalBtn = screen.getByRole('button', { name: /Manage Billing/i });
    fireEvent.click(portalBtn);

    expect(mockOpenBillingPortal).toHaveBeenCalledTimes(1);
  });
});
