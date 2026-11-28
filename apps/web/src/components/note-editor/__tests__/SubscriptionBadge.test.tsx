import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import { SubscriptionBadge } from '../SubscriptionBadge';
import { useSubscription } from '@/hooks/useSubscription';
import { useNavigate } from 'react-router';

expect.extend(matchers);

vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: vi.fn(),
}));

vi.mock('react-router', () => ({
  useNavigate: vi.fn(),
}));

describe('SubscriptionBadge Component', () => {
  const mockNavigate = vi.fn();

  beforeEach(() => {
    vi.mocked(useNavigate).mockReturnValue(mockNavigate);
    mockNavigate.mockClear();
  });

  it('should render Free plan by default', () => {
    vi.mocked(useSubscription).mockReturnValue({
      currentTier: 'free',
      isCreatorBypass: false,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<SubscriptionBadge />);

    const badge = screen.getByRole('button');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent('Free');
    expect(badge).toHaveAttribute('title', 'Current Plan: Free');
  });

  it('should show "Upgrade" text on mouse hover when tier is free', () => {
    vi.mocked(useSubscription).mockReturnValue({
      currentTier: 'free',
      isCreatorBypass: false,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<SubscriptionBadge />);

    const badge = screen.getByRole('button');
    expect(badge).toHaveTextContent('Free');

    fireEvent.mouseEnter(badge);
    expect(badge).toHaveTextContent('Upgrade');
    expect(badge).toHaveAttribute('title', 'View Pricing Plans');

    fireEvent.mouseLeave(badge);
    expect(badge).toHaveTextContent('Free');
  });

  it('should redirect to /pricing when upgradeable badge is clicked', () => {
    vi.mocked(useSubscription).mockReturnValue({
      currentTier: 'free',
      isCreatorBypass: false,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<SubscriptionBadge />);

    const badge = screen.getByRole('button');
    fireEvent.click(badge);

    expect(mockNavigate).toHaveBeenCalledWith('/pricing');
  });

  it('should navigate to /pricing when pressing Enter on an upgradeable badge', () => {
    vi.mocked(useSubscription).mockReturnValue({
      currentTier: 'free',
      isCreatorBypass: false,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<SubscriptionBadge />);

    const badge = screen.getByRole('button');
    fireEvent.keyDown(badge, { key: 'Enter' });

    expect(mockNavigate).toHaveBeenCalledWith('/pricing');
  });

  it('should render Pro tier and change text to "To Team" on mouse hover', () => {
    vi.mocked(useSubscription).mockReturnValue({
      currentTier: 'pro',
      isCreatorBypass: false,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<SubscriptionBadge />);

    const badge = screen.getByRole('button');
    expect(badge).toHaveTextContent('Pro');

    fireEvent.mouseEnter(badge);
    expect(badge).toHaveTextContent('To Team');

    fireEvent.mouseLeave(badge);
    expect(badge).toHaveTextContent('Pro');
  });

  it('should render Team tier as status role rather than button role', () => {
    vi.mocked(useSubscription).mockReturnValue({
      currentTier: 'team',
      isCreatorBypass: false,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<SubscriptionBadge />);

    const badge = screen.getByRole('status');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent('Team');
    expect(badge).not.toHaveAttribute('role', 'button');

    // Click should not navigate
    fireEvent.click(badge);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('should render Creator tier as status role', () => {
    vi.mocked(useSubscription).mockReturnValue({
      currentTier: 'free',
      isCreatorBypass: true,
      isLoading: false,
      error: null,
      refetch: vi.fn(),
    });

    render(<SubscriptionBadge />);

    const badge = screen.getByRole('status');
    expect(badge).toBeInTheDocument();
    expect(badge).toHaveTextContent('Creator');
  });
});
