import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import ForumNav from '../ForumNav';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const mockNavigate = vi.fn();
let mockLocation = { pathname: '/app/community/forum', search: '' };

vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
    useLocation: () => mockLocation,
  };
});

const mockFromFn = vi.fn();
vi.mock('@/integrations/supabase/client', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFromFn(...args),
  },
}));

const buildQueryChain = (resolvedValue: unknown) => {
  const chain = {
    select: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    then: (resolve: (value: unknown) => void) => {
      resolve(resolvedValue);
    },
  } as unknown as { select: () => unknown; order: () => unknown; then: (resolve: (value: unknown) => void) => void };
  return chain;
};

const mockCategories = [
  {
    id: 'cat-1',
    name: 'Obsidian Sync',
    slug: 'obsidian-sync',
    color: 'purple',
    icon: 'sync',
    thread_count: 5,
    sort_order: 1,
  },
  {
    id: 'cat-2',
    name: 'General Chat',
    slug: 'general',
    color: 'blue',
    icon: 'message',
    thread_count: 12,
    sort_order: 2,
  },
];

describe('ForumNav Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockLocation = { pathname: '/app/community/forum', search: '' };
    mockFromFn.mockReturnValue(buildQueryChain({ data: mockCategories, error: null }));
  });

  const renderComponent = () => {
    return render(
      <MemoryRouter>
        <ForumNav />
      </MemoryRouter>
    );
  };

  it('renders standard menu and other sections on desktop', async () => {
    renderComponent();

    // Check menu headers/items in desktop sidebar
    expect(screen.getByText('Menu')).toBeInTheDocument();
    expect(screen.getByText('Semua Thread')).toBeInTheDocument();
    expect(screen.getByText('Thread Saya')).toBeInTheDocument();

    expect(screen.getByText('Lainnya')).toBeInTheDocument();
    expect(screen.getByText('Community')).toBeInTheDocument();
    expect(screen.getByText('Achievements')).toBeInTheDocument();

    // Wait for categories to fetch and render
    await waitFor(() => {
      expect(mockFromFn).toHaveBeenCalledWith('forum_categories');
      expect(screen.getByText('Kategori')).toBeInTheDocument();
      expect(screen.getAllByText('Obsidian Sync').length).toBe(2);
      expect(screen.getAllByText('General Chat').length).toBe(2);
    });
  });

  it('navigates to the correct routes when menu buttons are clicked', async () => {
    renderComponent();

    await waitFor(() => {
      expect(screen.getAllByText('Obsidian Sync').length).toBe(2);
    });

    // Click Semua Thread
    fireEvent.click(screen.getByText('Semua Thread'));
    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum');

    // Click Thread Saya
    fireEvent.click(screen.getByText('Thread Saya'));
    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum?filter=mine');

    // Click category
    fireEvent.click(screen.getAllByText('Obsidian Sync')[0]);
    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum/c/obsidian-sync');

    // Click Community
    fireEvent.click(screen.getByText('Community'));
    expect(mockNavigate).toHaveBeenCalledWith('/app/community');

    // Click Achievements
    fireEvent.click(screen.getByText('Achievements'));
    expect(mockNavigate).toHaveBeenCalledWith('/app/community?tab=achievements');
  });

  it('highlights the active item based on path and search params', async () => {
    // 1. Check highlighting for Semua Thread
    mockLocation = { pathname: '/app/community/forum', search: '' };
    const { rerender } = renderComponent();

    await waitFor(() => {
      expect(screen.getAllByText('Obsidian Sync').length).toBe(2);
    });

    const semuaBtn = screen.getByText('Semua Thread');
    expect(semuaBtn.className).toContain('bg-primary/10');

    // 2. Check highlighting for Thread Saya
    mockLocation = { pathname: '/app/community/forum', search: '?filter=mine' };
    rerender(
      <MemoryRouter>
        <ForumNav />
      </MemoryRouter>
    );

    const mineBtn = screen.getByText('Thread Saya');
    expect(mineBtn.className).toContain('bg-primary/10');

    // 3. Check highlighting for Category
    mockLocation = { pathname: '/app/community/forum/c/general', search: '' };
    rerender(
      <MemoryRouter>
        <ForumNav />
      </MemoryRouter>
    );

    // Grab the category button
    const generalBtn = screen.getAllByText('General Chat').find(el => el.closest('button'));
    expect(generalBtn?.closest('button')?.className).toContain('bg-primary/10');
  });

  it('handles error fetching categories gracefully', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    mockFromFn.mockReturnValue(buildQueryChain({ data: null, error: new Error('Database error') }));

    renderComponent();

    // Kategori header should not exist when categories is empty
    await waitFor(() => {
      expect(screen.queryByText('Kategori')).not.toBeInTheDocument();
    });

    consoleSpy.mockRestore();
  });
});
