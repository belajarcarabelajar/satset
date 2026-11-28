import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import SidebarSortControls from '../SidebarSortControls';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('SidebarSortControls Component Tests', () => {
  const defaultProps = {
    sortOrder: 'newest' as const,
    setSortOrder: vi.fn(),
    isDarkMode: false,
  };

  it('renders all sort buttons with correct labels', () => {
    render(<SidebarSortControls {...defaultProps} />);

    expect(screen.getByRole('button', { name: /Newest/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Oldest/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /A-Z/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Z-A/i })).toBeInTheDocument();
  });

  it('triggers setSortOrder callback when button is clicked', () => {
    const setSortOrderMock = vi.fn();
    render(<SidebarSortControls {...defaultProps} setSortOrder={setSortOrderMock} />);

    // Click Oldest
    fireEvent.click(screen.getByRole('button', { name: /Oldest/i }));
    expect(setSortOrderMock).toHaveBeenCalledWith('oldest');

    // Click A-Z
    fireEvent.click(screen.getByRole('button', { name: /A-Z/i }));
    expect(setSortOrderMock).toHaveBeenCalledWith('alphabetical');

    // Click Z-A
    fireEvent.click(screen.getByRole('button', { name: /Z-A/i }));
    expect(setSortOrderMock).toHaveBeenCalledWith('reverseAlphabetical');

    // Click Newest
    fireEvent.click(screen.getByRole('button', { name: /Newest/i }));
    expect(setSortOrderMock).toHaveBeenCalledWith('newest');
  });
});
