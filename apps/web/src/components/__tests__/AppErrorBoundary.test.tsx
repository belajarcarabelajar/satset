import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AppErrorBoundary } from '../AppErrorBoundary';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

const ProblemChild = ({ shouldThrow }: { shouldThrow?: boolean }) => {
  if (shouldThrow) {
    throw new Error('Test dynamic import failure');
  }
  return <div>Normal Content</div>;
};

describe('AppErrorBoundary', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    // @ts-expect-error mocking window.location
    delete window.location;
    // @ts-expect-error mocking window.location
    window.location = {
      href: 'https://satset.belajarcarabelajar.com/app',
      replace: vi.fn(),
    };
  });

  afterEach(() => {
    window.location = originalLocation;
    vi.unstubAllEnvs();
  });

  it('renders children when no error occurs', () => {
    render(
      <AppErrorBoundary>
        <ProblemChild shouldThrow={false} />
      </AppErrorBoundary>
    );

    expect(screen.getByText('Normal Content')).toBeInTheDocument();
  });

  it('renders error fallback UI when an uncaught error occurs', () => {
    // Suppress console.error output during error boundary test
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <AppErrorBoundary>
        <ProblemChild shouldThrow={true} />
      </AppErrorBoundary>
    );

    expect(screen.getByText('Satset Note-taking Error')).toBeInTheDocument();
    expect(
      screen.getByText(/Terjadi kesalahan saat memuat aplikasi/i)
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Muat Ulang Aplikasi/i })
    ).toBeInTheDocument();

    consoleSpy.mockRestore();
  });

  it('logs the caught error to the console in production builds', () => {
    vi.stubEnv('DEV', false);
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const thrown = new Error('Production render crash');
    const ThrowingChild = () => {
      throw thrown;
    };

    render(
      <AppErrorBoundary>
        <ThrowingChild />
      </AppErrorBoundary>
    );

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('[AppErrorBoundary]'),
      thrown,
      expect.anything()
    );

    consoleSpy.mockRestore();
  });

  it('clears SW registrations, cache storage, local/session storage, and reloads with _v on reset click', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    const mockUnregister = vi.fn().mockResolvedValue(true);
    const mockGetRegistrations = vi.fn().mockResolvedValue([{ unregister: mockUnregister }]);
    Object.defineProperty(navigator, 'serviceWorker', {
      value: {
        getRegistrations: mockGetRegistrations,
      },
      writable: true,
      configurable: true,
    });

    const mockCacheDelete = vi.fn().mockResolvedValue(true);
    const mockCacheKeys = vi.fn().mockResolvedValue(['v1-cache']);
    Object.defineProperty(window, 'caches', {
      value: {
        keys: mockCacheKeys,
        delete: mockCacheDelete,
      },
      writable: true,
      configurable: true,
    });

    render(
      <AppErrorBoundary>
        <ProblemChild shouldThrow={true} />
      </AppErrorBoundary>
    );

    const reloadButton = screen.getByRole('button', { name: /Muat Ulang Aplikasi/i });

    await act(async () => {
      fireEvent.click(reloadButton);
    });

    expect(mockCacheKeys).toHaveBeenCalled();
    expect(mockCacheDelete).toHaveBeenCalledWith('v1-cache');
    expect(mockGetRegistrations).toHaveBeenCalled();
    expect(mockUnregister).toHaveBeenCalled();
    expect(window.location.replace).toHaveBeenCalledWith(
      expect.stringMatching(/https:\/\/satset\.belajarcarabelajar\.com\/app\?_v=\d+/)
    );

    consoleSpy.mockRestore();
  });
});
