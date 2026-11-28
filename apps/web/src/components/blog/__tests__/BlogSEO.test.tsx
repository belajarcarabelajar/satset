import { render, waitFor } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { HelmetProvider } from 'react-helmet-async';
import { BlogSEO } from '../BlogSEO';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('BlogSEO Component Tests', () => {
  beforeEach(() => {
    // Clear head elements to prevent pollution between tests
    document.head.innerHTML = '';
  });

  const renderBlogSEO = (props: React.ComponentProps<typeof BlogSEO>) => {
    return render(
      <HelmetProvider>
        <BlogSEO {...props} />
      </HelmetProvider>
    );
  };

  it('renders correct basic title, description, and canonical link', async () => {
    renderBlogSEO({
      title: 'How to Learn',
      description: 'A comprehensive guide on learning effectively.',
      url: 'https://satset.com/blog/learn-effectively',
    });

    await waitFor(() => {
      expect(document.title).toBe('How to Learn — Satset Blog');
      
      const metaDesc = document.querySelector('meta[name="description"]');
      expect(metaDesc).toBeInTheDocument();
      expect(metaDesc?.getAttribute('content')).toBe('A comprehensive guide on learning effectively.');

      const canonicalLink = document.querySelector('link[rel="canonical"]');
      expect(canonicalLink).toBeInTheDocument();
      expect(canonicalLink?.getAttribute('href')).toBe('https://satset.com/blog/learn-effectively');
    });
  });

  it('renders fallback image when no image is provided', async () => {
    renderBlogSEO({
      title: 'Test Title',
      description: 'Test Description',
      url: 'https://satset.com/blog/test',
    });

    await waitFor(() => {
      const ogImage = document.querySelector('meta[property="og:image"]');
      expect(ogImage).toBeInTheDocument();
      expect(ogImage?.getAttribute('content')).toBe(
        'https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png'
      );
    });
  });

  it('renders specific image when provided', async () => {
    renderBlogSEO({
      title: 'Test Title',
      description: 'Test Description',
      url: 'https://satset.com/blog/test',
      image: 'https://satset.com/custom-image.png',
    });

    await waitFor(() => {
      const ogImage = document.querySelector('meta[property="og:image"]');
      expect(ogImage).toBeInTheDocument();
      expect(ogImage?.getAttribute('content')).toBe('https://satset.com/custom-image.png');

      const twitterImage = document.querySelector('meta[name="twitter:image"]');
      expect(twitterImage).toBeInTheDocument();
      expect(twitterImage?.getAttribute('content')).toBe('https://satset.com/custom-image.png');
    });
  });

  it('resolves a site-relative cover image against the page URL for og:image and twitter:image', async () => {
    renderBlogSEO({
      title: 'Test Title',
      description: 'Test Description',
      url: 'https://satset.com/blog/test',
      image: '/api/storage/blog-images/covers/post.png?v=2',
    });

    const expected = 'https://satset.com/api/storage/blog-images/covers/post.png?v=2';
    await waitFor(() => {
      expect(document.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe(expected);
      expect(document.querySelector('meta[name="twitter:image"]')?.getAttribute('content')).toBe(expected);
    });
  });

  it('keeps a relative image as is when the page URL cannot be parsed', async () => {
    renderBlogSEO({
      title: 'Test Title',
      description: 'Test Description',
      url: 'not a url',
      image: '/api/storage/blog-images/covers/post.png',
    });

    await waitFor(() => {
      expect(document.querySelector('meta[property="og:image"]')?.getAttribute('content')).toBe('/api/storage/blog-images/covers/post.png');
    });
  });

  it('renders Open Graph and Twitter metadata tags correctly', async () => {
    const title = 'Awesome Notes';
    const description = 'Keep track of notes satset style.';
    const url = 'https://satset.com/blog/awesome-notes';
    const image = 'https://satset.com/cover.png';

    renderBlogSEO({
      title,
      description,
      url,
      image,
      type: 'website',
    });

    await waitFor(() => {
      const fullTitle = 'Awesome Notes — Satset Blog';

      // Open Graph assertions
      expect(document.querySelector('meta[property="og:type"]')?.getAttribute('content')).toBe('website');
      expect(document.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(url);
      expect(document.querySelector('meta[property="og:title"]')?.getAttribute('content')).toBe(fullTitle);
      expect(document.querySelector('meta[property="og:description"]')?.getAttribute('content')).toBe(description);
      expect(document.querySelector('meta[property="og:site_name"]')?.getAttribute('content')).toBe('Satset Blog');

      // Twitter assertions
      expect(document.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe('summary_large_image');
      expect(document.querySelector('meta[name="twitter:url"]')?.getAttribute('content')).toBe(url);
      expect(document.querySelector('meta[name="twitter:title"]')?.getAttribute('content')).toBe(fullTitle);
      expect(document.querySelector('meta[name="twitter:description"]')?.getAttribute('content')).toBe(description);
    });
  });

  it('renders article-specific metadata when type is article and details are provided', async () => {
    const publishDate = '2026-05-23T00:00:00.000Z';
    const authorName = 'John Doe';

    renderBlogSEO({
      title: 'Article Post',
      description: 'An article post',
      url: 'https://satset.com/blog/article',
      type: 'article',
      publishedAt: publishDate,
      author: authorName,
    });

    await waitFor(() => {
      expect(document.querySelector('meta[property="og:type"]')?.getAttribute('content')).toBe('article');
      
      const publishedTimeMeta = document.querySelector('meta[property="article:published_time"]');
      expect(publishedTimeMeta).toBeInTheDocument();
      expect(publishedTimeMeta?.getAttribute('content')).toBe(publishDate);

      const authorMeta = document.querySelector('meta[property="article:author"]');
      expect(authorMeta).toBeInTheDocument();
      expect(authorMeta?.getAttribute('content')).toBe(authorName);
    });
  });

  it('does not render article metadata if type is website', async () => {
    renderBlogSEO({
      title: 'Website Post',
      description: 'A website post',
      url: 'https://satset.com/blog/website',
      type: 'website',
      publishedAt: '2026-05-23T00:00:00.000Z',
      author: 'John Doe',
    });

    await waitFor(() => {
      expect(document.querySelector('meta[property="og:type"]')?.getAttribute('content')).toBe('website');
      expect(document.querySelector('meta[property="article:published_time"]')).not.toBeInTheDocument();
      expect(document.querySelector('meta[property="article:author"]')).not.toBeInTheDocument();
    });
  });
});
