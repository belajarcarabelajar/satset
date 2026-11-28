import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import SidebarFilters from '../SidebarFilters';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('SidebarFilters Component Tests', () => {
  const defaultProps = {
    isCollapsed: false,
    selectedLabel: null,
    clearLabelFilter: vi.fn(),
    showFilters: false,
    sortOrder: 'newest' as const,
    setSortOrder: vi.fn(),
    isDarkMode: false,
  };

  it('renders nothing when isCollapsed is true', () => {
    const { container } = render(<SidebarFilters {...defaultProps} isCollapsed={true} />);
    expect(container.firstChild).toBeNull();
  });

  it('displays selected label badge and handles clear callback', () => {
    const clearLabelFilterMock = vi.fn();
    render(
      <SidebarFilters
        {...defaultProps}
        selectedLabel="Important"
        clearLabelFilter={clearLabelFilterMock}
      />
    );

    expect(screen.getByText('Filtered by:')).toBeInTheDocument();
    expect(screen.getByText('Important')).toBeInTheDocument();

    const clearBtn = screen.getByRole('button', { name: /Clear label filter/i });
    fireEvent.click(clearBtn);

    expect(clearLabelFilterMock).toHaveBeenCalledTimes(1);
  });

  it('displays sort controls when showFilters is true', () => {
    const setSortOrderMock = vi.fn();
    render(
      <SidebarFilters
        {...defaultProps}
        showFilters={true}
        sortOrder="newest"
        setSortOrder={setSortOrderMock}
      />
    );

    // Checks that the sort panel is rendered
    expect(screen.getByText('Sort by')).toBeInTheDocument();

    // Verify sort button interaction
    const oldestBtn = screen.getByRole('button', { name: /Oldest/i });
    fireEvent.click(oldestBtn);

    expect(setSortOrderMock).toHaveBeenCalledWith('oldest');
  });

  it('hides sort controls when showFilters is false', () => {
    render(<SidebarFilters {...defaultProps} showFilters={false} />);
    expect(screen.queryByText('Sort by')).not.toBeInTheDocument();
  });
});
