import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { FAQ } from '../FAQ';
import React from 'react';
import { faqs } from '@/lib/guideContent';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('FAQ Component Tests', () => {
  it('renders faq section header and description', () => {
    render(<FAQ />);

    expect(screen.getByText('❓ FAQ (Pertanyaan Umum)')).toBeInTheDocument();
    expect(screen.getByText(/Jawaban untuk pertanyaan yang sering ditanyakan/i)).toBeInTheDocument();
  });

  it('renders all faq questions from guideContent', () => {
    render(<FAQ />);

    faqs.forEach((faq) => {
      expect(screen.getByText(faq.question)).toBeInTheDocument();
    });
  });

  it('toggles accordion items to show answers on click', () => {
    render(<FAQ />);

    // Pick first FAQ question
    const firstFaq = faqs[0];
    const trigger = screen.getByText(firstFaq.question);

    // Answer should initially not be visible or hidden depending on Radix UI behavior
    // In JSDOM, since Radix UI Accordion content hides using CSS/attributes or DOM presence:
    // Let's click the trigger to show content
    fireEvent.click(trigger);

    // AccordionContent renders its content inside the DOM.
    // Verify that the answer text is rendered.
    expect(screen.getByText(firstFaq.answer)).toBeInTheDocument();
  });

  it('renders footer support links correctly', () => {
    render(<FAQ />);

    expect(screen.getByText('Masih Ada Pertanyaan?')).toBeInTheDocument();

    const githubLink = screen.getByRole('link', { name: /Report Issue di GitHub/i });
    expect(githubLink).toHaveAttribute('href', 'https://github.com/belajarcarabelajar/satset/issues');
    expect(githubLink).toHaveAttribute('target', '_blank');

    const creatorLink = screen.getByRole('link', { name: /Tentang Creator/i });
    expect(creatorLink).toHaveAttribute('href', '/about');
  });
});
