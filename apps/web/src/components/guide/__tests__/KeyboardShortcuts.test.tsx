import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { KeyboardShortcuts } from '../KeyboardShortcuts';
import React from 'react';
import { keyboardShortcuts } from '@/lib/guideContent';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('KeyboardShortcuts Component Tests', () => {
  it('renders section headers and description text', () => {
    render(<KeyboardShortcuts />);

    expect(screen.getByText('⌨️ Keyboard Shortcuts')).toBeInTheDocument();
    expect(screen.getByText(/Kuasai keyboard shortcuts untuk workflow yang super cepat/i)).toBeInTheDocument();
  });

  it('renders all unique categories from shortcuts data', () => {
    render(<KeyboardShortcuts />);

    const categories = Array.from(new Set(keyboardShortcuts.map((s) => s.category)));
    categories.forEach((category) => {
      expect(screen.getByText(category)).toBeInTheDocument();
    });
  });

  it('renders individual shortcuts key badges, titles and descriptions', () => {
    render(<KeyboardShortcuts />);

    keyboardShortcuts.forEach((shortcut) => {
      expect(screen.getByText(shortcut.action)).toBeInTheDocument();
      expect(screen.getByText(shortcut.description)).toBeInTheDocument();
      expect(screen.getByText(shortcut.keys)).toBeInTheDocument();
    });
  });

  it('renders pro tip block at bottom', () => {
    render(<KeyboardShortcuts />);

    expect(screen.getByText(/Pro Tip:/i)).toBeInTheDocument();
    expect(screen.getByText(/Anda tidak perlu menghafal semua shortcuts sekaligus/i)).toBeInTheDocument();
  });
});
