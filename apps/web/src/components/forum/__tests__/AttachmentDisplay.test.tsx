import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import AttachmentDisplay from '../AttachmentDisplay';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('AttachmentDisplay Component Tests', () => {
  const origin = window.location.origin;
  const sampleAttachments = [
    {
      name: 'screenshot.png',
      url: `${origin}/api/storage/forum-attachments/screenshot.png`,
      type: 'image/png',
      size: 153600, // 150 KB
    },
    {
      name: 'notes.txt',
      url: `${origin}/api/storage/forum-attachments/notes.txt`,
      type: 'text/plain',
      size: 1024, // 1 KB
    },
  ];

  it('skips malformed attachments instead of crashing and still renders valid ones', () => {
    const malformed = [null, { url: 'x' }, { type: 123 }, sampleAttachments[1]] as never;
    expect(() => render(<AttachmentDisplay attachments={malformed} />)).not.toThrow();
    expect(screen.getByRole('link', { name: /notes\.txt/i })).toBeInTheDocument();
  });

  it('does not render attachments whose url points outside own storage', () => {
    const hostile = [
      { name: 'evil.txt', url: 'javascript:alert(1)', type: 'text/plain', size: 1 },
      { name: 'tracker.png', url: 'https://evil.example/pixel.png', type: 'image/png', size: 1 },
      { name: 'phish.pdf', url: 'https://evil.example/login.pdf', type: 'application/pdf', size: 1 },
      sampleAttachments[1],
    ];
    render(<AttachmentDisplay attachments={hostile} />);
    expect(screen.queryByText('evil.txt')).not.toBeInTheDocument();
    expect(screen.queryByAltText('tracker.png')).not.toBeInTheDocument();
    expect(screen.queryByText('phish.pdf')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /notes\.txt/i })).toBeInTheDocument();
  });

  it('maps legacy storage host urls to the own storage route instead of hiding them', () => {
    render(
      <AttachmentDisplay
        attachments={[{
          name: 'legacy.png',
          url: 'https://media.belajarcarabelajar.com/storage/v1/object/public/forum-attachments/legacy.png',
          type: 'image/png',
          size: 1,
        }]}
      />,
    );
    const img = screen.getByAltText('legacy.png');
    expect(img.getAttribute('src')).toMatch(/^\/api\/storage\/forum-attachments\/legacy\.png/);
  });

  it('accepts relative /api/storage/ urls', () => {
    render(
      <AttachmentDisplay
        attachments={[{ name: 'rel.txt', url: '/api/storage/forum-attachments/rel.txt', type: 'text/plain', size: 1 }]}
      />,
    );
    expect(screen.getByRole('link', { name: /rel\.txt/i })).toBeInTheDocument();
  });

  it('renders nothing when attachments is empty or undefined', () => {
    const { container } = render(<AttachmentDisplay attachments={[]} />);
    expect(container.firstChild).toBeNull();

    const { container: container2 } = render(<AttachmentDisplay attachments={null as never} />);
    expect(container2.firstChild).toBeNull();
  });

  it('renders image thumbnails and non-image download links', () => {
    render(<AttachmentDisplay attachments={sampleAttachments} />);

    // Check image
    const img = screen.getByAltText('screenshot.png');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', sampleAttachments[0].url);

    // Check file link
    const link = screen.getByRole('link', { name: /notes\.txt/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', sampleAttachments[1].url);
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getByText('(1.0 KB)')).toBeInTheDocument();
  });

  it('opens and closes the image lightbox overlay', () => {
    render(<AttachmentDisplay attachments={sampleAttachments} />);

    // Initially lightbox is closed
    expect(screen.queryByAltText('Preview')).not.toBeInTheDocument();

    // Click the thumbnail to open lightbox
    const thumbnail = screen.getByAltText('screenshot.png');
    fireEvent.click(thumbnail);

    const lightboxImg = screen.getByAltText('Preview');
    expect(lightboxImg).toBeInTheDocument();
    expect(lightboxImg).toHaveAttribute('src', sampleAttachments[0].url);

    // Click close button to close lightbox
    const closeBtn = screen.getByRole('button');
    fireEvent.click(closeBtn);

    expect(screen.queryByAltText('Preview')).not.toBeInTheDocument();
  });

  it('closes the lightbox overlay when background is clicked', () => {
    render(<AttachmentDisplay attachments={sampleAttachments} />);

    // Open lightbox
    const thumbnail = screen.getByAltText('screenshot.png');
    fireEvent.click(thumbnail);

    const overlay = screen.getByAltText('Preview').closest('div');
    expect(overlay).toBeInTheDocument();

    // Click background overlay (parent div)
    fireEvent.click(overlay!);

    expect(screen.queryByAltText('Preview')).not.toBeInTheDocument();
  });

  it('does not close the lightbox when the image itself is clicked', () => {
    render(<AttachmentDisplay attachments={sampleAttachments} />);

    // Open lightbox
    const thumbnail = screen.getByAltText('screenshot.png');
    fireEvent.click(thumbnail);

    const lightboxImg = screen.getByAltText('Preview');

    // Click image (which has e.stopPropagation())
    fireEvent.click(lightboxImg);

    expect(screen.getByAltText('Preview')).toBeInTheDocument();
  });
});
