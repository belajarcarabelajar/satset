import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import SidebarNoteList from '../SidebarNoteList';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Mock @tanstack/react-virtual's useVirtualizer
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: vi.fn(({ count }) => ({
    getTotalSize: () => count * 140,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        start: index * 140,
        key: index,
      })),
    measureElement: () => {},
  })),
}));

// Define constructible MockIntersectionObserver class
let latestCallback: ((entries: IntersectionObserverEntry[]) => void) | null = null;
class MockIntersectionObserver {
  observe = vi.fn();
  disconnect = vi.fn();
  unobserve = vi.fn();
  constructor(public callback: (entries: IntersectionObserverEntry[]) => void, public options?: IntersectionObserverInit) {
    latestCallback = callback;
  }
}

describe('SidebarNoteList Component Tests', () => {
  const mockNotes = [
    { id: '1', title: 'First Note', content: 'Content 1', timestamp: 1684782000000, pinned: true, labels: ['Work'] },
    { id: '2', title: 'Second Note', content: 'Content 2', timestamp: 1684782100000, pinned: false, labels: ['Personal'] },
  ];

  const defaultProps = {
    isCollapsed: false,
    sortedNotes: mockNotes,
    activeNoteId: null,
    onNoteSelect: vi.fn(),
    onDeleteNote: vi.fn(),
    onTogglePinned: vi.fn(),
    selectedLabel: null,
    searchQuery: '',
    handleLabelClick: vi.fn(),
    isDarkMode: false,
    hasMore: false,
    isLoadingMore: false,
    onLoadMore: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    latestCallback = null;
    global.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver;
  });

  it('renders collapsed state correctly', () => {
    const { container } = render(<SidebarNoteList {...defaultProps} isCollapsed={true} />);
    expect(container.firstChild).toBeInTheDocument();
    expect(screen.queryByText('First Note')).not.toBeInTheDocument();
  });

  it('renders all notes in the list when not collapsed', () => {
    render(<SidebarNoteList {...defaultProps} />);
    expect(screen.getByText('First Note')).toBeInTheDocument();
    expect(screen.getByText('Second Note')).toBeInTheDocument();
  });

  it('displays correct empty state messages', () => {
    // Normal empty state
    const { rerender } = render(<SidebarNoteList {...defaultProps} sortedNotes={[]} />);
    expect(screen.getByText('No notes yet')).toBeInTheDocument();

    // Search empty state
    rerender(<SidebarNoteList {...defaultProps} sortedNotes={[]} searchQuery="nonexistent" />);
    expect(screen.getByText('No notes found')).toBeInTheDocument();

    // Label filter empty state
    rerender(<SidebarNoteList {...defaultProps} sortedNotes={[]} selectedLabel="Vacation" />);
    expect(screen.getByText('No notes with label "Vacation"')).toBeInTheDocument();
  });

  it('shows loading indicator during search loading', () => {
    render(<SidebarNoteList {...defaultProps} searchQuery="test" isSearchLoading={true} />);
    const loader = document.querySelector('.animate-spin');
    expect(loader).toBeInTheDocument();
  });

  it('shows infinite scroll loading indicator when loading more', () => {
    render(<SidebarNoteList {...defaultProps} hasMore={true} isLoadingMore={true} />);
    const loader = document.querySelector('.animate-spin');
    expect(loader).toBeInTheDocument();
  });

  it('triggers onDeleteNote only after AlertDialog confirmation', async () => {
    const onDeleteNoteMock = vi.fn();
    render(<SidebarNoteList {...defaultProps} onDeleteNote={onDeleteNoteMock} />);

    // Click delete on the first note item
    const deleteBtn = document.querySelector('[data-tour="sidebar-delete-note"]')!;
    fireEvent.click(deleteBtn);

    // Alert dialog should be shown
    expect(screen.getByText('Are you sure?')).toBeInTheDocument();
    expect(screen.getByText('This action cannot be undone. This will permanently delete your note.')).toBeInTheDocument();

    // Click Delete confirmation button
    const confirmBtn = screen.getByRole('button', { name: 'Delete' });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(onDeleteNoteMock).toHaveBeenCalledWith('1');
    });
  });

  it('triggers onLoadMore when IntersectionObserver sentinel intersects', () => {
    const onLoadMoreMock = vi.fn();
    render(
      <SidebarNoteList
        {...defaultProps}
        hasMore={true}
        isLoadingMore={false}
        onLoadMore={onLoadMoreMock}
      />
    );

    expect(latestCallback).toBeDefined();

    // Call callback simulating intersection
    latestCallback!([{ isIntersecting: true }]);

    expect(onLoadMoreMock).toHaveBeenCalledTimes(1);
  });
});
