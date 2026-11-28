import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MemoryRouter } from 'react-router';
import ThreadCard from '../ThreadCard';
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

// Mock formatRelativeTime to return a predictable string
vi.mock('@/lib/utils', async () => {
  const actual = await vi.importActual('@/lib/utils');
  return {
    ...actual,
    formatRelativeTime: (date: string) => `mocked relative time for ${date}`,
  };
});

describe('ThreadCard Component Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const baseThread = {
    id: 'thread-1',
    title: 'An Awesome Thread about Obsidian Sync',
    content: 'This is the body content of the thread. It is meant to be descriptive and helpful.',
    is_pinned: false,
    is_locked: false,
    reply_count: 5,
    view_count: 150,
    created_at: '2026-05-22T10:00:00Z',
    last_reply_at: null,
    profiles: {
      display_name: 'John Doe',
      avatar_url: '/avatar.png',
    },
    forum_categories: {
      name: 'Tutorial',
      slug: 'tutorial',
      color: 'blue',
      icon: '📚',
    },
  };

  const renderComponent = (props = {}) => {
    return render(
      <MemoryRouter>
        <ThreadCard thread={baseThread} {...props} />
      </MemoryRouter>
    );
  };

  it('renders thread summary successfully', () => {
    renderComponent();

    // Check display name
    expect(screen.getByText('John Doe')).toBeInTheDocument();

    // Check title
    expect(screen.getByText('An Awesome Thread about Obsidian Sync')).toBeInTheDocument();

    // Check snippet
    expect(
      screen.getByText('This is the body content of the thread. It is meant to be descriptive and helpful.')
    ).toBeInTheDocument();

    // Check stats
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('150')).toBeInTheDocument();

    // Check relative time
    expect(screen.getByText('mocked relative time for 2026-05-22T10:00:00Z')).toBeInTheDocument();
  });

  it('truncates content when it is longer than 100 characters', () => {
    const longContent = 'a'.repeat(120);
    const thread = {
      ...baseThread,
      content: longContent,
    };

    render(
      <MemoryRouter>
        <ThreadCard thread={thread} />
      </MemoryRouter>
    );

    const expectedSnippet = 'a'.repeat(100) + '...';
    expect(screen.getByText(expectedSnippet)).toBeInTheDocument();
  });

  it('renders avatar fallback with initials when avatar_url is missing', () => {
    const thread = {
      ...baseThread,
      profiles: {
        display_name: 'Jane Smith Doe',
        avatar_url: null,
      },
    };

    render(
      <MemoryRouter>
        <ThreadCard thread={thread} />
      </MemoryRouter>
    );

    // Initial letters of "Jane Smith Doe" -> "JS" (getInitials parses name, splits by space, returns max 2 chars: "JS")
    expect(screen.getByText('JS')).toBeInTheDocument();
  });

  it('renders pinned badge when thread is pinned', () => {
    const thread = {
      ...baseThread,
      is_pinned: true,
    };

    render(
      <MemoryRouter>
        <ThreadCard thread={thread} />
      </MemoryRouter>
    );

    expect(screen.getByText('Disematkan')).toBeInTheDocument();
  });

  it('renders locked badge when thread is locked', () => {
    const thread = {
      ...baseThread,
      is_locked: true,
    };

    render(
      <MemoryRouter>
        <ThreadCard thread={thread} />
      </MemoryRouter>
    );

    expect(screen.getByText('Terkunci')).toBeInTheDocument();
  });

  it('renders category badge when showCategory is true', () => {
    renderComponent({ showCategory: true });
    expect(screen.getByText('Tutorial')).toBeInTheDocument();
  });

  it('does not render category badge when showCategory is false', () => {
    renderComponent({ showCategory: false });
    expect(screen.queryByText('Tutorial')).not.toBeInTheDocument();
  });

  it('navigates to the thread detail view on click', () => {
    const { container } = renderComponent();

    // The first child card div is clickable
    const cardElement = container.firstChild;
    expect(cardElement).toBeInTheDocument();

    fireEvent.click(cardElement!);

    expect(mockNavigate).toHaveBeenCalledWith('/app/community/forum/t/thread-1');
  });

  it('uses last_reply_at for displayTime if present', () => {
    const thread = {
      ...baseThread,
      last_reply_at: '2026-05-22T12:00:00Z',
    };

    render(
      <MemoryRouter>
        <ThreadCard thread={thread} />
      </MemoryRouter>
    );

    expect(screen.getByText('mocked relative time for 2026-05-22T12:00:00Z')).toBeInTheDocument();
  });
});
