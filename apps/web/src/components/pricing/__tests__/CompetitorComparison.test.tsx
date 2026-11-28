import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { CompetitorComparison } from '../CompetitorComparison';
import React from 'react';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('CompetitorComparison Component Tests', () => {
  it('renders the component heading and description', () => {
    render(<CompetitorComparison />);
    expect(screen.getByRole('heading', { name: /Why Satset\?/i })).toBeInTheDocument();
    expect(screen.getByText(/See why learners choose Satset over the alternatives/i)).toBeInTheDocument();
  });

  it('renders the desktop table headers with all competitors', () => {
    const { container } = render(<CompetitorComparison />);
    
    // Desktop table wrapper has class 'hidden md:block'
    const desktopWrapper = container.querySelector('.hidden.md\\:block');
    expect(desktopWrapper).toBeInTheDocument();

    if (desktopWrapper) {
      expect(desktopWrapper.textContent).toContain('Satset');
      expect(desktopWrapper.textContent).toContain('Notion');
      expect(desktopWrapper.textContent).toContain('Obsidian');
      expect(desktopWrapper.textContent).toContain('Google Keep');
    }
  });

  it('renders category sections correctly', () => {
    render(<CompetitorComparison />);
    // Categories should be rendered
    const cat = screen.getAllByText('Affordable for Students & Learners');
    expect(cat.length).toBeGreaterThan(0);
  });

  it('renders string and boolean icon values', () => {
    const { container } = render(<CompetitorComparison />);
    
    // Check for string value presence
    const stringVals = screen.getAllByText('50 notes');
    expect(stringVals.length).toBeGreaterThan(0);
    
    // Check for icons rendering (green checks and gray crosses)
    const checks = container.querySelectorAll('.text-green-500');
    expect(checks.length).toBeGreaterThan(0);
    
    const crosses = container.querySelectorAll('.text-gray-300, .text-gray-600');
    expect(crosses.length).toBeGreaterThan(0);
  });

  it('renders mobile tabs and toggles between competitors', () => {
    const { container } = render(<CompetitorComparison />);
    
    // Find the mobile view tab buttons
    const notionTab = screen.getByRole('button', { name: 'vs Notion' });
    const obsidianTab = screen.getByRole('button', { name: 'vs Obsidian' });
    const keepTab = screen.getByRole('button', { name: 'vs Keep' });

    expect(notionTab).toBeInTheDocument();
    expect(obsidianTab).toBeInTheDocument();
    expect(keepTab).toBeInTheDocument();

    // Default active tab should be Notion
    expect(notionTab).toHaveClass('bg-white'); // Active class part
    expect(obsidianTab).not.toHaveClass('bg-white');

    // Find the mobile table specifically
    const mobileWrapper = container.querySelector('.md\\:hidden');
    const tableHeader = mobileWrapper?.querySelector('thead');
    
    expect(tableHeader?.textContent).toContain('Notion');
    expect(tableHeader?.textContent).not.toContain('Google Keep'); 

    // Click Obsidian tab
    fireEvent.click(obsidianTab);
    
    expect(obsidianTab).toHaveClass('bg-white');
    expect(notionTab).not.toHaveClass('bg-white');
    expect(tableHeader?.textContent).toContain('Obsidian');
    
    // Click Keep tab
    fireEvent.click(keepTab);
    expect(tableHeader?.textContent).toContain('Google Keep');
  });
});
