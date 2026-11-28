import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { ObsidianSyncCard } from '../ObsidianSyncCard';
import React from 'react';
import { MemoryRouter } from 'react-router';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

describe('ObsidianSyncCard Component Tests', () => {
  const renderWithRouter = (ui: React.ReactElement) => {
    return render(<MemoryRouter>{ui}</MemoryRouter>);
  };

  it('renders the card title and description', () => {
    renderWithRouter(<ObsidianSyncCard />);
    expect(screen.getByRole('heading', { name: /Obsidian Sync/i })).toBeInTheDocument();
    expect(screen.getByText(/Sinkronkan catatan Satset Anda dengan vault Obsidian lokal/i)).toBeInTheDocument();
  });

  it('renders the instruction list', () => {
    renderWithRouter(<ObsidianSyncCard />);
    expect(screen.getByText('Cara kerja:')).toBeInTheDocument();
    
    // Check for the 4 list items
    const list = screen.getByRole('list');
    const items = list.querySelectorAll('li');
    expect(items.length).toBe(4);
    
    expect(items[0]).toHaveTextContent(/Generate API key di bawah/i);
    expect(items[1]).toHaveTextContent(/Install plugin "Satset Sync" di Obsidian/i);
    expect(items[2]).toHaveTextContent(/Tempelkan API key di pengaturan plugin/i);
    expect(items[3]).toHaveTextContent(/Catatan Anda akan tersinkronisasi secara otomatis!/i);
  });

  it('renders the guide link with the correct route', () => {
    renderWithRouter(<ObsidianSyncCard />);
    const link = screen.getByRole('link', { name: /Panduan Instalasi & Dokumentasi/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', '/app/obsidian-sync');
  });
});
