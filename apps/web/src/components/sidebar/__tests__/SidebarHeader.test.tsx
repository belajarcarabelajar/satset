import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import SidebarHeader from '../SidebarHeader';
import { createRef } from 'react';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('SidebarHeader Component Tests', () => {
  const defaultProps = {
    isCollapsed: false,
    searchQuery: '',
    setSearchQuery: vi.fn(),
    showFilters: false,
    setShowFilters: vi.fn(),
    isDarkMode: false,
    isFullScreen: false,
    setIsFullScreen: vi.fn(),
  };

  it('renders all components when isCollapsed is false', () => {
    render(<SidebarHeader {...defaultProps} />);

    expect(screen.getByPlaceholderText(/Search notes.../i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Toggle filters/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enter fullscreen/i })).toBeInTheDocument();
  });

  it('hides search and filters when isCollapsed is true', () => {
    render(<SidebarHeader {...defaultProps} isCollapsed={true} />);

    expect(screen.queryByPlaceholderText(/Search notes.../i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Toggle filters/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Enter fullscreen/i })).toBeInTheDocument();
  });

  it('forwards search input ref correctly', () => {
    const inputRef = createRef<HTMLInputElement>();
    render(<SidebarHeader {...defaultProps} ref={inputRef} />);

    expect(inputRef.current).toBeInstanceOf(HTMLInputElement);
  });

  it('triggers setSearchQuery when typing in the search box', () => {
    const setSearchQueryMock = vi.fn();
    render(<SidebarHeader {...defaultProps} setSearchQuery={setSearchQueryMock} />);

    const input = screen.getByPlaceholderText(/Search notes.../i);
    fireEvent.change(input, { target: { value: 'test note' } });

    expect(setSearchQueryMock).toHaveBeenCalledWith('test note');
  });

  it('renders clear search button only when searchQuery is non-empty and handles clear click', () => {
    const setSearchQueryMock = vi.fn();
    const { rerender } = render(<SidebarHeader {...defaultProps} searchQuery="" setSearchQuery={setSearchQueryMock} />);

    expect(screen.queryByRole('button', { name: /Clear search/i })).not.toBeInTheDocument();

    rerender(<SidebarHeader {...defaultProps} searchQuery="some search" setSearchQuery={setSearchQueryMock} />);

    const clearBtn = screen.getByRole('button', { name: /Clear search/i });
    expect(clearBtn).toBeInTheDocument();

    fireEvent.click(clearBtn);
    expect(setSearchQueryMock).toHaveBeenCalledWith('');
  });

  it('handles filters toggle click', () => {
    const setShowFiltersMock = vi.fn();
    render(<SidebarHeader {...defaultProps} showFilters={false} setShowFilters={setShowFiltersMock} />);

    const filterBtn = screen.getByRole('button', { name: /Toggle filters/i });
    fireEvent.click(filterBtn);

    expect(setShowFiltersMock).toHaveBeenCalledWith(true);
  });

  it('handles fullscreen toggle click', () => {
    const setIsFullScreenMock = vi.fn();
    const { rerender } = render(<SidebarHeader {...defaultProps} isFullScreen={false} setIsFullScreen={setIsFullScreenMock} />);

    const fsBtn = screen.getByRole('button', { name: /Enter fullscreen/i });
    fireEvent.click(fsBtn);
    expect(setIsFullScreenMock).toHaveBeenCalledWith(true);

    rerender(<SidebarHeader {...defaultProps} isFullScreen={true} setIsFullScreen={setIsFullScreenMock} />);
    const exitFsBtn = screen.getByRole('button', { name: /Exit fullscreen/i });
    expect(exitFsBtn).toBeInTheDocument();
    fireEvent.click(exitFsBtn);
    expect(setIsFullScreenMock).toHaveBeenCalledWith(false);
  });

  it('renders mobile close button instead of fullscreen toggle when isMobile is true', () => {
    const onCloseMobileSidebarMock = vi.fn();
    render(
      <SidebarHeader
        {...defaultProps}
        isMobile={true}
        onCloseMobileSidebar={onCloseMobileSidebarMock}
      />
    );

    expect(screen.queryByRole('button', { name: /Enter fullscreen/i })).not.toBeInTheDocument();

    const closeBtn = screen.getByRole('button', { name: /Close sidebar/i });
    expect(closeBtn).toBeInTheDocument();

    fireEvent.click(closeBtn);
    expect(onCloseMobileSidebarMock).toHaveBeenCalledTimes(1);
  });
});
