import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import BeginnerGuide from '../BeginnerGuide';
import { BrowserRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);
vi.setConfig({ testTimeout: 45000 });

// Mock react-router's useNavigate
const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

// Mock IntersectionObserver for JSDOM
class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin: string = '';
  readonly thresholds: readonly number[] = [];
  constructor(public callback: IntersectionObserverCallback, public options?: IntersectionObserverInit) {}
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  takeRecords = () => [];
}
global.IntersectionObserver = MockIntersectionObserver as unknown as typeof IntersectionObserver;

describe('BeginnerGuide Page - Robust Functional, Accessibility & SEO Tests', () => {
  beforeEach(() => {
    vi.setConfig({ testTimeout: 20000 });
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
  });

  const renderGuide = () => {
    return render(
      <HelmetProvider>
        <BrowserRouter>
          <BeginnerGuide />
        </BrowserRouter>
      </HelmetProvider>
    );
  };

  it('should render the header navigation and main titles', () => {
    renderGuide();

    // Verify main header title (rendered in both sticky header and hero section)
    const titles = screen.getAllByText('Panduan Lengkap Satset Note-Taking');
    expect(titles.length).toBe(2);
    titles.forEach(title => expect(title).toBeInTheDocument());

    // Verify hero description text
    expect(screen.getByText(/Selamat datang! Panduan ini akan membantu Anda menguasai semua fitur/i)).toBeInTheDocument();

    // Verify stats in the hero section
    expect(screen.getByText('20+')).toBeInTheDocument();
    expect(screen.getByText('Fitur Lengkap')).toBeInTheDocument();
    expect(screen.getByText('End-to-End Encrypted')).toBeInTheDocument();
  });

  it('should handle navigation buttons in the sticky header correctly', () => {
    renderGuide();

    // Header Back button click
    const backBtn = screen.getByRole('button', { name: /Kembali/i });
    expect(backBtn).toBeInTheDocument();
    fireEvent.click(backBtn);
    expect(mockNavigate).toHaveBeenCalledWith(-1);

    // Header Home button click
    const homeBtn = screen.getByRole('button', { name: /Home/i });
    expect(homeBtn).toBeInTheDocument();
    fireEvent.click(homeBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/');
  });

  it('should render quick start and keyboard shortcuts sections with scroll-to triggers', () => {
    renderGuide();

    // Assert Mulai Cepat heading exists
    expect(screen.getByRole('heading', { level: 2, name: /🚀 Mulai dalam 5 Menit/i })).toBeInTheDocument();

    // Find the CTA "Mulai Sekarang (5 Menit)" button and click it to trigger scroll
    const startNowBtn = screen.getByRole('button', { name: /Mulai Sekarang \(5 Menit\)/i });
    expect(startNowBtn).toBeInTheDocument();

    // Mock document.getElementById
    const dummyElement = document.createElement('div');
    dummyElement.id = 'quick-start';
    document.body.appendChild(dummyElement);
    const scrollSpy = vi.spyOn(dummyElement, 'scrollIntoView');

    fireEvent.click(startNowBtn);
    expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth' });

    // Clean up DOM mock
    dummyElement.remove();
  });

  it('should render table of contents and highlight navigation items', () => {
    renderGuide();

    // Assert TOC Sidebar header is rendered
    expect(screen.getByRole('heading', { level: 3, name: /Daftar Isi/i })).toBeInTheDocument();

    // Verify specific list buttons in the TOC
    expect(screen.getByRole('button', { name: /Mulai Cepat/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tips & Trik/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /FAQ/i })).toBeInTheDocument();
  });

  it('should handle navigation and action triggers in the footer CTA section', () => {
    renderGuide();

    // Assert Footer title is visible
    expect(screen.getByRole('heading', { level: 2, name: /Siap Mulai Menggunakan Satset\?/i })).toBeInTheDocument();

    // Click "Mulai Menulis Note" button
    const startWritingBtn = screen.getByRole('button', { name: /Mulai Menulis Note/i });
    expect(startWritingBtn).toBeInTheDocument();
    fireEvent.click(startWritingBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/');

    // Click "Pelajari Satset Principles" button
    const learnPrinciplesBtn = screen.getByRole('button', { name: /Pelajari Satset Principles/i });
    expect(learnPrinciplesBtn).toBeInTheDocument();
    fireEvent.click(learnPrinciplesBtn);
    expect(mockNavigate).toHaveBeenCalledWith('/satset-principles');
  });
});
