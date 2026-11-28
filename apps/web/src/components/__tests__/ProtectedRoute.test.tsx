import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import ProtectedRoute from '../ProtectedRoute';
import { MemoryRouter, Routes, Route, useLocation } from 'react-router';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Mock useSupabaseAuth
vi.mock('@/hooks/useSupabaseAuth', () => ({
  useSupabaseAuth: vi.fn(),
}));

import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';

// A helper component to inspect the router state and location properties inside the route
const LocationInspector = () => {
  const location = useLocation();
  return (
    <div data-testid="location-inspector">
      <span data-testid="pathname">{location.pathname}</span>
      <span data-testid="state">{JSON.stringify(location.state)}</span>
    </div>
  );
};

describe('ProtectedRoute - Robust Auth Guard Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders loading spinner when useSupabaseAuth returns isLoading=true', () => {
    vi.mocked(useSupabaseAuth).mockReturnValue({
      user: null,
      isLoading: true,
      signOut: vi.fn(),
    });

    render(
      <MemoryRouter>
        <ProtectedRoute>
          <div data-testid="protected-content">Protected Page Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    // Verify spinner is rendered (min-h-screen class is on parent)
    const spinner = screen.getByClassName ? screen.getByClassName('animate-spin') : document.querySelector('.animate-spin');
    expect(spinner).toBeInTheDocument();
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
  });

  it('renders children content when authenticated (user exists and isLoading=false)', () => {
    vi.mocked(useSupabaseAuth).mockReturnValue({
      user: { id: 'user-uuid-123', email: 'test@example.com' },
      isLoading: false,
      signOut: vi.fn(),
    });

    render(
      <MemoryRouter>
        <ProtectedRoute>
          <div data-testid="protected-content">Protected Page Content</div>
        </ProtectedRoute>
      </MemoryRouter>
    );

    expect(screen.getByTestId('protected-content')).toBeInTheDocument();
    expect(screen.getByText('Protected Page Content')).toBeInTheDocument();
  });

  it('redirects to /auth and preserves the original path in state when unauthenticated', () => {
    vi.mocked(useSupabaseAuth).mockReturnValue({
      user: null,
      isLoading: false,
      signOut: vi.fn(),
    });

    render(
      <MemoryRouter initialEntries={['/app/dashboard']}>
        <Routes>
          <Route
            path="/app/dashboard"
            element={
              <ProtectedRoute>
                <div data-testid="protected-content">Protected Page Content</div>
              </ProtectedRoute>
            }
          />
          <Route path="/auth" element={<LocationInspector />} />
        </Routes>
      </MemoryRouter>
    );

    // Should have redirected to /auth
    expect(screen.queryByTestId('protected-content')).not.toBeInTheDocument();
    expect(screen.getByTestId('location-inspector')).toBeInTheDocument();
    
    // Verify path is indeed /auth
    expect(screen.getByTestId('pathname')).toHaveTextContent('/auth');
    
    // Verify history state contains the intended destination path
    const stateObj = JSON.parse(screen.getByTestId('state').textContent || '{}');
    expect(stateObj).toEqual({ from: '/app/dashboard' });
  });
});
