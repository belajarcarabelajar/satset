import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FeatureGate } from '../FeatureGate';
import { MemoryRouter } from 'react-router';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Mock useSubscription hook
const mockCanUseFeature = vi.fn();
const mockIsLoading = vi.fn();
vi.mock('@/hooks/useSubscription', () => ({
  useSubscription: () => ({
    canUseFeature: mockCanUseFeature,
    isLoading: mockIsLoading(),
  }),
}));

// Mock useNavigate hook
const mockNavigate = vi.fn();
vi.mock('react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-router')>();
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

describe('FeatureGate Component - Robust TDD & Functional Audit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsLoading.mockReturnValue(false);
    mockCanUseFeature.mockReturnValue(false);
  });

  const renderGate = (props: { feature: string; children: React.ReactNode; fallback?: React.ReactNode; showUpgradePrompt?: boolean }) => {
    return render(
      <MemoryRouter>
        <FeatureGate {...props} />
      </MemoryRouter>
    );
  };

  it('should render null while subscription details are loading', () => {
    mockIsLoading.mockReturnValue(true);
    const { container } = renderGate({
      feature: 'telegram_integration',
      children: <div>Pro Feature Content</div>,
    });

    expect(container.firstChild).toBeNull();
    expect(screen.queryByText('Pro Feature Content')).not.toBeInTheDocument();
  });

  it('should render children when the user has access to the feature', () => {
    mockCanUseFeature.mockReturnValue(true);
    renderGate({
      feature: 'telegram_integration',
      children: <div data-testid="allowed-content">Pro Feature Content</div>,
    });

    expect(screen.getByTestId('allowed-content')).toBeInTheDocument();
    expect(screen.getByText('Pro Feature Content')).toBeInTheDocument();
    expect(screen.queryByText('Fitur ini memerlukan paket Pro atau lebih tinggi')).not.toBeInTheDocument();
  });

  it('should render fallback element when the user lacks access and fallback is provided', () => {
    renderGate({
      feature: 'telegram_integration',
      children: <div>Pro Feature Content</div>,
      fallback: <div data-testid="custom-fallback">Upgrade Your Account</div>,
    });

    expect(screen.getByTestId('custom-fallback')).toBeInTheDocument();
    expect(screen.getByText('Upgrade Your Account')).toBeInTheDocument();
    expect(screen.queryByText('Pro Feature Content')).not.toBeInTheDocument();
    expect(screen.queryByText('Fitur ini memerlukan paket Pro atau lebih tinggi')).not.toBeInTheDocument();
  });

  it('should render default lock-icon upgrade prompt when user lacks access and no fallback is given', () => {
    renderGate({
      feature: 'telegram_integration',
      children: <div>Pro Feature Content</div>,
    });

    expect(screen.queryByText('Pro Feature Content')).not.toBeInTheDocument();
    expect(screen.getByText('Fitur ini memerlukan paket Pro atau lebih tinggi')).toBeInTheDocument();
    
    const button = screen.getByRole('button', { name: /Lihat Pricing/i });
    expect(button).toBeInTheDocument();
  });

  it('should trigger navigation to pricing route when clicking the upgrade pricing button', () => {
    renderGate({
      feature: 'telegram_integration',
      children: <div>Pro Feature Content</div>,
    });

    const button = screen.getByRole('button', { name: /Lihat Pricing/i });
    fireEvent.click(button);

    expect(mockNavigate).toHaveBeenCalledWith('/pricing');
  });

  it('should render null when user lacks access and showUpgradePrompt is set to false', () => {
    const { container } = renderGate({
      feature: 'telegram_integration',
      children: <div>Pro Feature Content</div>,
      showUpgradePrompt: false,
    });

    expect(container.firstChild).toBeNull();
    expect(screen.queryByText('Pro Feature Content')).not.toBeInTheDocument();
    expect(screen.queryByText('Fitur ini memerlukan paket Pro atau lebih tinggi')).not.toBeInTheDocument();
  });
});
