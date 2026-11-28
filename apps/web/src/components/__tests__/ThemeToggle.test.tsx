import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ThemeToggle } from '../ThemeToggle';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Mock useTheme hook
vi.mock('@/contexts/ThemeContext', () => ({
  useTheme: vi.fn(),
}));

import { useTheme } from '@/contexts/ThemeContext';

describe('ThemeToggle - Three-way Persistence Selector Tests', () => {
  const mockSetMode = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const renderThemeToggle = (mode: 'light' | 'dark' | 'system' = 'light') => {
    vi.mocked(useTheme).mockReturnValue({
      mode,
      setMode: mockSetMode,
      theme: 'light', // ThemeContext schema property mock fallback
    });
    return render(<ThemeToggle />);
  };

  it('renders correctly with radio group layout and all three options', () => {
    renderThemeToggle();

    const group = screen.getByRole('radiogroup', { name: 'Pilih tema tampilan' });
    expect(group).toBeInTheDocument();

    const buttons = screen.getAllByRole('radio');
    expect(buttons).toHaveLength(3);

    expect(screen.getByRole('radio', { name: 'Light' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Dark' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'System' })).toBeInTheDocument();
  });

  it('correctly sets aria-checked to true for the active light option', () => {
    renderThemeToggle('light');

    expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'false');

    // Verify it applies amber classes for active light mode
    expect(screen.getByRole('radio', { name: 'Light' })).toHaveClass('bg-amber-100');
  });

  it('correctly sets aria-checked to true for the active dark option', () => {
    renderThemeToggle('dark');

    expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'false');

    // Verify it applies indigo classes for active dark mode
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveClass('bg-indigo-100');
  });

  it('correctly sets aria-checked to true for the active system option', () => {
    renderThemeToggle('system');

    expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true');

    // Verify it applies gray classes for active system mode
    expect(screen.getByRole('radio', { name: 'System' })).toHaveClass('bg-gray-100');
  });

  it('calls setMode with light when the Light button is clicked', () => {
    renderThemeToggle('system');

    fireEvent.click(screen.getByRole('radio', { name: 'Light' }));
    expect(mockSetMode).toHaveBeenCalledTimes(1);
    expect(mockSetMode).toHaveBeenCalledWith('light');
  });

  it('calls setMode with dark when the Dark button is clicked', () => {
    renderThemeToggle('light');

    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }));
    expect(mockSetMode).toHaveBeenCalledTimes(1);
    expect(mockSetMode).toHaveBeenCalledWith('dark');
  });

  it('calls setMode with system when the System button is clicked', () => {
    renderThemeToggle('dark');

    fireEvent.click(screen.getByRole('radio', { name: 'System' }));
    expect(mockSetMode).toHaveBeenCalledTimes(1);
    expect(mockSetMode).toHaveBeenCalledWith('system');
  });
});
