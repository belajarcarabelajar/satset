import { render, screen } from '@testing-library/react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, it, expect } from 'vitest';
import BlogPost from '@/pages/blog/BlogPost';

const renderPost = (slug: string) =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[`/blog/${slug}`]}>
        <Routes>
          <Route path="/blog/:slug" element={<BlogPost />} />
        </Routes>
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('BlogPost page', () => {
  it('shows the author, the tags as links and three related posts', () => {
    renderPost('satset-telegram-inbox');
    expect(screen.getByText('Iwan Kurniawan')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Telegram' }).getAttribute('href')).toBe('/blog/tag/telegram');
    const related = screen.getByRole('heading', { name: 'Related Posts' }).closest('section');
    expect(related?.querySelectorAll('a[href^="/blog/"]')).toHaveLength(3);
    expect(related?.querySelector('a[href="/blog/satset-telegram-inbox"]')).toBeNull();
  });
});
