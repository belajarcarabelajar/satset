import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import CookiesBanner from '../CookiesBanner';
import { MemoryRouter } from 'react-router';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Mock cookie helpers
const mockGetCookie = vi.fn();
const mockSetCookie = vi.fn();
vi.mock('@/utils/cookieHelpers', () => ({
  getCookie: (...args: unknown[]) => mockGetCookie(...args),
  setCookie: (...args: unknown[]) => mockSetCookie(...args),
}));

describe('CookiesBanner - Robust TDD & Functional Audit Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderBanner = () => {
    return render(
      <MemoryRouter>
        <CookiesBanner />
      </MemoryRouter>
    );
  };

  it('should render the cookies banner if cookies-accepted is not set', () => {
    mockGetCookie.mockReturnValue(null);
    renderBanner();

    expect(screen.getByText('Kebijakan Cookie')).toBeInTheDocument();
    expect(screen.getByText(/Kami menggunakan cookie untuk mengingat preferensi Anda/i)).toBeInTheDocument();
    
    // Check buttons are present
    expect(screen.getByRole('button', { name: /Tolak/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Terima/i })).toBeInTheDocument();
    
    // Check Privacy Policy Link
    const link = screen.getByRole('link', { name: /Baca Privacy Policy/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/privacy');
  });

  it('should NOT render the cookies banner if cookies-accepted is set to true', () => {
    mockGetCookie.mockReturnValue('true');
    renderBanner();

    expect(screen.queryByText('Kebijakan Cookie')).not.toBeInTheDocument();
  });

  it('should NOT render the cookies banner if cookies-accepted is set to false', () => {
    mockGetCookie.mockReturnValue('false');
    renderBanner();

    expect(screen.queryByText('Kebijakan Cookie')).not.toBeInTheDocument();
  });

  it('should handle Accept action by writing cookie and closing banner', () => {
    mockGetCookie.mockReturnValue(null);
    renderBanner();

    const acceptButton = screen.getByRole('button', { name: /Terima/i });
    fireEvent.click(acceptButton);

    expect(mockSetCookie).toHaveBeenCalledWith('cookies-accepted', 'true');
    expect(screen.queryByText('Kebijakan Cookie')).not.toBeInTheDocument();
  });

  it('should handle Reject action by writing cookie and closing banner', () => {
    mockGetCookie.mockReturnValue(null);
    renderBanner();

    const rejectButton = screen.getByRole('button', { name: /Tolak/i });
    fireEvent.click(rejectButton);

    expect(mockSetCookie).toHaveBeenCalledWith('cookies-accepted', 'false');
    expect(screen.queryByText('Kebijakan Cookie')).not.toBeInTheDocument();
  });

  it('should handle Close icon (×) action as rejection and close banner', () => {
    mockGetCookie.mockReturnValue(null);
    renderBanner();

    // Find the close icon button (the one with the X icon)
    // Buttons are: Tolak (first), Terima (second), X button (third)
    const buttons = screen.getAllByRole('button');
    const closeButton = buttons[buttons.length - 1]; // X is the last button

    fireEvent.click(closeButton);

    expect(mockSetCookie).toHaveBeenCalledWith('cookies-accepted', 'false');
    expect(screen.queryByText('Kebijakan Cookie')).not.toBeInTheDocument();
  });
});
