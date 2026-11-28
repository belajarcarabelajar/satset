import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, beforeAll } from 'vitest';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';
import React from 'react';

expect.extend(matchers);
vi.setConfig({ testTimeout: 45000 });

// Admin access follows the server's plan-status answer.
const mockUsePlanStatus = vi.fn();
vi.mock('@/hooks/usePlanStatus', () => ({
  usePlanStatus: () => mockUsePlanStatus(),
}));
const planStatus = (creator: boolean, isLoading = false) =>
  mockUsePlanStatus.mockReturnValue({ creator, creatorTeamIds: [], tier: creator ? 'team' : 'free', isLoading });

let AdminBilling: React.ComponentType<Record<string, never>>;


// Mock useSupabaseAuth
const mockUseSupabaseAuth = vi.fn();
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: () => mockUseSupabaseAuth(),
}));

// Mock useCreemAdmin
const mockCallAdmin = vi.fn();
const mockUseCreemAdmin = vi.fn().mockReturnValue({
  callAdmin: mockCallAdmin,
  isLoading: false,
  error: null,
});
vi.mock('@/hooks/useCreemAdmin', () => ({
  useCreemAdmin: () => mockUseCreemAdmin(),
}));

// Mock the tab components
vi.mock('@/components/admin/tabs/AdminOverviewTab', () => ({
  AdminOverviewTab: ({ refreshTrigger }: { refreshTrigger: number }) => (
    <div data-testid="tab-overview">Overview Content (Trigger: {refreshTrigger})</div>
  ),
}));
vi.mock('@/components/admin/tabs/AdminSubscriptionsTab', () => ({
  AdminSubscriptionsTab: () => <div data-testid="tab-subscriptions">Subscriptions Content</div>,
}));
vi.mock('@/components/admin/tabs/AdminCustomersTab', () => ({
  AdminCustomersTab: () => <div data-testid="tab-customers">Customers Content</div>,
}));
vi.mock('@/components/admin/tabs/AdminTransactionsTab', () => ({
  AdminTransactionsTab: () => <div data-testid="tab-transactions">Transactions Content</div>,
}));
vi.mock('@/components/admin/tabs/AdminProductsTab', () => ({
  AdminProductsTab: () => <div data-testid="tab-products">Products Content</div>,
}));
vi.mock('@/components/admin/tabs/AdminGiftsTab', () => ({
  AdminGiftsTab: () => <div data-testid="tab-gifts">Gifts Content</div>,
}));
vi.mock('@/components/admin/tabs/AdminDiscountsTab', () => ({
  AdminDiscountsTab: () => <div data-testid="tab-discounts">Discounts Content</div>,
}));

describe('AdminBilling Access Guard and Tab Navigation Tests', () => {
  beforeAll(async () => {
    const mod = await import('../AdminBilling');
    AdminBilling = mod.default;
  });

  beforeEach(() => {
    vi.clearAllMocks();
    planStatus(false);
  });

  const renderAdminBilling = () => {
    return render(
      <HelmetProvider>
        <MemoryRouter>
          <AdminBilling />
        </MemoryRouter>
      </HelmetProvider>
    );
  };

  it('should block access and show Access Denied for unauthenticated users', () => {
    mockUseSupabaseAuth.mockReturnValue({ user: null });

    renderAdminBilling();

    expect(screen.getByText('Access Denied')).toBeInTheDocument();
    expect(screen.getByText('This page is restricted to administrators only.')).toBeInTheDocument();
    expect(screen.queryByText('Admin Billing')).not.toBeInTheDocument();
  });

  it('should block access and show Access Denied for non-admin users', () => {
    mockUseSupabaseAuth.mockReturnValue({
      user: { id: 'regular-user-uuid', email: 'user@satset.com' },
    });

    renderAdminBilling();

    expect(screen.getByText('Access Denied')).toBeInTheDocument();
    expect(screen.queryByText('Admin Billing')).not.toBeInTheDocument();
  });

  it('should grant access when plan-status says the user is the creator', () => {
    mockUseSupabaseAuth.mockReturnValue({
      user: { id: 'admin-user-uuid', email: 'creator@satset.com' },
    });
    planStatus(true);

    renderAdminBilling();

    expect(screen.queryByText('Access Denied')).not.toBeInTheDocument();
    expect(screen.getAllByText('Admin Billing')[0]).toBeInTheDocument();
    expect(screen.getByTestId('tab-overview')).toBeInTheDocument();
  });

  it('should show neither the dashboard nor Access Denied while plan-status is loading', () => {
    mockUseSupabaseAuth.mockReturnValue({
      user: { id: 'admin-user-uuid', email: 'creator@satset.com' },
    });
    planStatus(false, true);

    renderAdminBilling();

    expect(screen.queryByText('Access Denied')).not.toBeInTheDocument();
    expect(screen.queryByTestId('tab-overview')).not.toBeInTheDocument();
  });

  it('should allow switching between different tabs and display corresponding components', async () => {
    mockUseSupabaseAuth.mockReturnValue({
      user: { id: 'admin-user-uuid', email: 'creator@satset.com' },
    });
    planStatus(true);

    renderAdminBilling();

    // Verify initial tab is Overview
    expect(screen.getByTestId('tab-overview')).toBeInTheDocument();

    // Click Subscriptions tab
    const subTabBtn = screen.getByRole('button', { name: /Subscriptions/i });
    fireEvent.click(subTabBtn);
    expect(screen.getByTestId('tab-subscriptions')).toBeInTheDocument();
    expect(screen.queryByTestId('tab-overview')).not.toBeInTheDocument();

    // Click Customers tab
    const customerTabBtn = screen.getByRole('button', { name: /Customers/i });
    fireEvent.click(customerTabBtn);
    expect(screen.getByTestId('tab-customers')).toBeInTheDocument();

    // Click Transactions tab
    const transTabBtn = screen.getByRole('button', { name: /Transactions/i });
    fireEvent.click(transTabBtn);
    expect(screen.getByTestId('tab-transactions')).toBeInTheDocument();

    // Click Products tab
    const prodTabBtn = screen.getByRole('button', { name: /Products/i });
    fireEvent.click(prodTabBtn);
    expect(screen.getByTestId('tab-products')).toBeInTheDocument();

    // Click Gifts tab
    const giftsTabBtn = screen.getByRole('button', { name: /Gifts/i });
    fireEvent.click(giftsTabBtn);
    expect(screen.getByTestId('tab-gifts')).toBeInTheDocument();

    // Click Discounts tab
    const discTabBtn = screen.getByRole('button', { name: /Discounts/i });
    fireEvent.click(discTabBtn);
    expect(screen.getByTestId('tab-discounts')).toBeInTheDocument();
  });

  it('should increment refreshTrigger state when clicking Refresh button', () => {
    mockUseSupabaseAuth.mockReturnValue({
      user: { id: 'admin-user-uuid', email: 'creator@satset.com' },
    });
    planStatus(true);

    renderAdminBilling();

    expect(screen.getByText('Overview Content (Trigger: 0)')).toBeInTheDocument();

    const refreshBtn = screen.getByRole('button', { name: /Refresh/i });
    fireEvent.click(refreshBtn);

    expect(screen.getByText('Overview Content (Trigger: 1)')).toBeInTheDocument();
  });
});
