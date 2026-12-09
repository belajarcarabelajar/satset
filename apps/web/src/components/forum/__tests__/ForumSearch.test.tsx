import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import ForumSearch from '../ForumSearch';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

const mockFromFn = vi.fn();
vi.mock('@/api/client', () => ({
  api: {
    from: (...args: unknown[]) => mockFromFn(...args),
  },
}));

// Mock query chain
const buildQueryChain = (resolvedValue: unknown) => {
  const chain = {
    select: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    then: (resolve: (value: unknown) => void) => {
      resolve(resolvedValue);
    },
  } as unknown as { select: () => unknown; or: () => unknown; order: () => unknown; limit: () => unknown; then: (resolve: (value: unknown) => void) => void };
  return chain;
};

const mockSearchResults = [
  {
    id: 'thread-123',
    title: 'How to use Obsidian Sync',
    content: 'Obsidian sync is awesome.',
    forum_categories: {
      name: 'Tutorial',
      slug: 'tutorial',
      color: 'blue',
      icon: '📚',
    },
  },
];

describe('ForumSearch Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockFromFn.mockReturnValue(buildQueryChain({ data: mockSearchResults, error: null }));
  });

  const renderComponent = (props = {}) => {
    return render(
      <MemoryRouter>
        <ForumSearch {...props} />
      </MemoryRouter>
    );
  };

  it('renders search input and placeholder', () => {
    renderComponent();
    const input = screen.getByPlaceholderText(/Cari thread.../i);
    expect(input).toBeInTheDocument();
    expect(input).toHaveValue('');
  });

  it('populates initial value from defaultValue prop', () => {
    renderComponent({ defaultValue: 'obsidian' });
    const input = screen.getByPlaceholderText(/Cari thread.../i);
    expect(input).toHaveValue('obsidian');
  });

  it('handles input focus and opens dropdown showing recent searches', () => {
    localStorage.setItem('forum_recent_searches', JSON.stringify(['git sync', 'encryption']));
    renderComponent();

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    fireEvent.focus(input);

    expect(screen.getByText('Pencarian Terbaru')).toBeInTheDocument();
    expect(screen.getByText('git sync')).toBeInTheDocument();
    expect(screen.getByText('encryption')).toBeInTheDocument();
  });

  it('performs debounced search and shows live results', async () => {
    renderComponent();

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'obsidian' } });

    // Sleep 350ms to trigger the debounce search
    await new Promise((r) => setTimeout(r, 350));

    await waitFor(() => {
      expect(mockFromFn).toHaveBeenCalledWith('forum_threads');
      expect(screen.getByText('How to use Obsidian Sync')).toBeInTheDocument();
    });
  });

  it('submits search on Enter and calls custom onSearch if provided', () => {
    const onSearchMock = vi.fn();
    renderComponent({ onSearch: onSearchMock });

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    fireEvent.change(input, { target: { value: 'obsidian' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    expect(onSearchMock).toHaveBeenCalledWith('obsidian');
    expect(JSON.parse(localStorage.getItem('forum_recent_searches') || '[]')).toContain('obsidian');
  });

  it('navigates to search page on Enter if custom onSearch is not provided', () => {
    renderComponent();

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    fireEvent.change(input, { target: { value: 'obsidian' } });
    fireEvent.keyDown(input, { key: 'Enter', code: 'Enter' });

    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum/search?q=obsidian');
  });

  it('clicks live result to navigate to thread detail', async () => {
    renderComponent();

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'obsidian' } });

    // Sleep 350ms to trigger the debounce search
    await new Promise((r) => setTimeout(r, 350));

    const resultLink = await screen.findByText('How to use Obsidian Sync');
    fireEvent.click(resultLink);

    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum/t/thread-123');
  });

  it('shows a result whose category is gone, without a category badge', async () => {
    mockFromFn.mockReturnValue(
      buildQueryChain({ data: [{ ...mockSearchResults[0], forum_categories: null }], error: null }),
    );
    renderComponent();

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'obsidian' } });

    await new Promise((r) => setTimeout(r, 350));

    expect(await screen.findByText('How to use Obsidian Sync')).toBeInTheDocument();
    expect(screen.queryByText('Tutorial')).not.toBeInTheDocument();
  });

  it('handles clicking recent search item to search', () => {
    localStorage.setItem('forum_recent_searches', JSON.stringify(['encryption']));
    const onSearchMock = vi.fn();
    renderComponent({ onSearch: onSearchMock });

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    fireEvent.focus(input);

    const recentSearchBtn = screen.getByText('encryption');
    fireEvent.click(recentSearchBtn);

    expect(input).toHaveValue('encryption');
    expect(onSearchMock).toHaveBeenCalledWith('encryption');
  });

  it('handles deleting a single recent search', () => {
    localStorage.setItem('forum_recent_searches', JSON.stringify(['encryption', 'obsidian']));
    renderComponent();

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    fireEvent.focus(input);

    const encryptionBtn = screen.getByText('encryption');
    const deleteBtn = encryptionBtn.closest('button')?.nextElementSibling || encryptionBtn.nextElementSibling;
    expect(deleteBtn).toBeInTheDocument();
    fireEvent.click(deleteBtn!);

    expect(screen.queryByText('encryption')).not.toBeInTheDocument();
    expect(screen.getByText('obsidian')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('forum_recent_searches') || '[]')).not.toContain('encryption');
  });

  it('handles clearing all recent searches', () => {
    localStorage.setItem('forum_recent_searches', JSON.stringify(['encryption', 'obsidian']));
    renderComponent();

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    fireEvent.focus(input);

    const clearAllBtn = screen.getByText('Hapus Semua');
    fireEvent.click(clearAllBtn);

    expect(screen.queryByText('Pencarian Terbaru')).not.toBeInTheDocument();
    expect(localStorage.getItem('forum_recent_searches')).toBeNull();
  });

  it('clears query input when clear button is clicked', () => {
    renderComponent({ defaultValue: 'obsidian' });
    const clearBtn = screen.getByLabelText('Clear search');
    fireEvent.click(clearBtn);

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    expect(input).toHaveValue('');
  });

  it('closes search dropdown on click outside', () => {
    renderComponent();

    const input = screen.getByPlaceholderText(/Cari thread.../i);
    fireEvent.focus(input);

    // Initially open
    expect(screen.getByPlaceholderText(/Cari thread.../i)).toBeInTheDocument();

    // Click outside
    fireEvent.mouseDown(document.body);

    // Dropdown content should not be visible (recent searches header should be gone)
    expect(screen.queryByText('Pencarian Terbaru')).not.toBeInTheDocument();
  });
});
