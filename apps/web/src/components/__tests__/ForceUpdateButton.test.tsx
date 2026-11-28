import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ForceUpdateButton from '../ForceUpdateButton';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const mockClearAllCachesAndReload = vi.fn();
vi.mock('@/lib/appVersion', () => ({
  clearAllCachesAndReload: () => mockClearAllCachesAndReload(),
}));

describe('ForceUpdateButton - Robust TDD & Functional Audit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the button with initial state correctly', () => {
    render(<ForceUpdateButton />);
    const button = screen.getByRole('button', { name: /Paksa Pembaruan Aplikasi/i });
    expect(button).toBeInTheDocument();
    expect(button).toBeEnabled();
    
    const icon = button.querySelector('svg');
    expect(icon).toBeInTheDocument();
    expect(icon).not.toHaveClass('animate-spin');
  });

  it('handles click and transitions to clearing state', async () => {
    let resolveMockPromise: () => void = () => {};
    const mockPromise = new Promise<void>((resolve) => {
      resolveMockPromise = resolve;
    });
    mockClearAllCachesAndReload.mockReturnValue(mockPromise);

    render(<ForceUpdateButton />);
    const button = screen.getByRole('button', { name: /Paksa Pembaruan Aplikasi/i });
    
    // Click button
    fireEvent.click(button);
    
    expect(mockClearAllCachesAndReload).toHaveBeenCalledTimes(1);
    
    // Check loading state: button should be disabled, show 'Memperbarui...' text, and spin the icon
    expect(button).toBeDisabled();
    expect(screen.getByText('Memperbarui...')).toBeInTheDocument();
    const icon = button.querySelector('svg');
    expect(icon).toHaveClass('animate-spin');

    // Resolve the promise
    resolveMockPromise();
    await mockPromise;
  });

  it('re-enables the button and resets text if clearAllCachesAndReload throws/rejects', async () => {
    let rejectMockPromise: (reason?: unknown) => void = () => {};
    const mockPromise = new Promise<void>((_, reject) => {
      rejectMockPromise = reject;
    });
    mockClearAllCachesAndReload.mockReturnValue(mockPromise);

    render(<ForceUpdateButton />);
    const button = screen.getByRole('button', { name: /Paksa Pembaruan Aplikasi/i });
    
    // Click button
    fireEvent.click(button);
    expect(button).toBeDisabled();
    
    // Reject the promise inside act
    await act(async () => {
      rejectMockPromise(new Error('Clear failed'));
    });
    
    // Wait for the button to reset state
    await vi.waitFor(() => {
      expect(button).toBeEnabled();
      expect(screen.getByText('Paksa Pembaruan Aplikasi')).toBeInTheDocument();
    });
    
    const icon = button.querySelector('svg');
    expect(icon).not.toHaveClass('animate-spin');
  });
});
