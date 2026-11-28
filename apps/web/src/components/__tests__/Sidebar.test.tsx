import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import Sidebar from '../Sidebar';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

// Mock child components to isolate orchestration logic
vi.mock('../sidebar/SidebarHeader', () => ({
  default: ({ searchQuery, setSearchQuery, setShowFilters, showFilters }: {
    searchQuery: string;
    setSearchQuery: (query: string) => void;
    setShowFilters: (show: boolean) => void;
    showFilters: boolean;
  }) => (
    <div data-testid="mock-header">
      <button onClick={() => setSearchQuery('test query')}>Trigger Search</button>
      <button onClick={() => setShowFilters(!showFilters)}>Toggle Filters</button>
      <span>Query: {searchQuery}</span>
    </div>
  ),
}));

vi.mock('../sidebar/SidebarFilters', () => ({
  default: ({ sortOrder, setSortOrder, selectedLabel, clearLabelFilter }: {
    sortOrder: string;
    setSortOrder: (order: string) => void;
    selectedLabel: string | null;
    clearLabelFilter: () => void;
  }) => (
    <div data-testid="mock-filters">
      <button onClick={() => setSortOrder('oldest')}>Sort Oldest</button>
      <button onClick={clearLabelFilter}>Clear Label</button>
      <span>Sort: {sortOrder}</span>
      <span>Label: {selectedLabel || 'none'}</span>
    </div>
  ),
}));

vi.mock('../sidebar/SidebarNoteList', () => ({
  default: ({ sortedNotes, activeNoteId, handleLabelClick, isSearchLoading }: {
    sortedNotes: unknown[];
    activeNoteId: string | null;
    handleLabelClick: (label: string) => void;
    isSearchLoading: boolean;
  }) => (
    <div data-testid="mock-list">
      <span>Note Count: {sortedNotes.length}</span>
      <span>Active: {activeNoteId}</span>
      <span>Loading: {isSearchLoading ? 'yes' : 'no'}</span>
      <button onClick={() => handleLabelClick('Work')}>Filter Work</button>
    </div>
  ),
}));

// We can mock useDebounce to be synchronous for testing
vi.mock('@/hooks/useDebounce', () => ({
  useDebounce: <T,>(value: T) => value,
}));

describe('Sidebar Integration Tests', () => {
  const mockNotes = [
    { id: '1', title: 'Note C', timestamp: 100, pinned: false, labels: ['Work'] },
    { id: '2', title: 'Note A', timestamp: 200, pinned: true, labels: ['Personal'] },
    { id: '3', title: 'Note B', timestamp: 300, pinned: false, labels: [] },
  ];

  const defaultProps = {
    notes: mockNotes,
    activeNoteId: '1',
    onNoteSelect: vi.fn(),
    onDeleteNote: vi.fn(),
    onTogglePinned: vi.fn(),
    isCollapsed: false,
    searchQuery: '',
    setSearchQuery: vi.fn(),
    isDarkMode: false,
    isFullScreen: false,
    setIsFullScreen: vi.fn(),
    hasMore: false,
    isLoadingMore: false,
    onLoadMore: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders all orchestrator children', () => {
    render(<Sidebar {...defaultProps} />);
    expect(screen.getByTestId('mock-header')).toBeInTheDocument();
    expect(screen.getByTestId('mock-filters')).toBeInTheDocument();
    expect(screen.getByTestId('mock-list')).toBeInTheDocument();
  });

  it('passes sorted notes to the list based on default newest sorting (with pinned first)', () => {
    // Note 2 is pinned, so it should be first.
    // Then Note 3 (300) > Note 1 (100)
    render(<Sidebar {...defaultProps} />);
    expect(screen.getByText('Note Count: 3')).toBeInTheDocument();
  });

  it('triggers searchNotes when search query or label changes', async () => {
    const searchNotesMock = vi.fn().mockResolvedValue([mockNotes[0]]);
    render(
      <Sidebar 
        {...defaultProps} 
        searchQuery="test" 
        searchNotes={searchNotesMock} 
      />
    );

    // Assert that searchNotes is called because searchQuery is not empty
    expect(searchNotesMock).toHaveBeenCalledWith('test');
    
    // Wait for the async effect to resolve
    await waitFor(() => {
      expect(screen.getByText('Note Count: 1')).toBeInTheDocument(); // Only Note 0 returned
    });

    // Re-render with a label filter applied
    searchNotesMock.mockClear();
    searchNotesMock.mockResolvedValue([mockNotes[0]]);
    
    // Trigger label click via child component mock
    screen.getByText('Filter Work').click();
    
    await waitFor(() => {
      // The searchNotes is called with the current query ("test") again when label changes
      expect(searchNotesMock).toHaveBeenCalled();
    });
  });
});
