import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AgenAiGuide from '../AgenAiGuide';
import { AGENT_CLI_TARBALL, AGENT_MCP_TARBALL } from '@/lib/agentPackages';
import { MemoryRouter } from 'react-router';
import { HelmetProvider } from 'react-helmet-async';
import * as matchers from '@testing-library/jest-dom/matchers';

expect.extend(matchers);

vi.setConfig({ testTimeout: 45000 });

const mockNavigate = vi.fn();
vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return { ...actual, useNavigate: () => mockNavigate };
});

const renderPage = () =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={['/panduan/agen-ai']}>
        <AgenAiGuide />
      </MemoryRouter>
    </HelmetProvider>,
  );

describe('AgenAiGuide page', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the h1 headline', () => {
    renderPage();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1.textContent).toBe('Simpan catatan dari agen AI ke Satset');
  });

  it('shows the pairing and status commands with the CLI package', () => {
    renderPage();
    expect(screen.getByText(`bunx --bun --package ${AGENT_CLI_TARBALL} satset pair -`)).toBeInTheDocument();
    expect(screen.getByText(`bunx --bun --package ${AGENT_CLI_TARBALL} satset status`)).toBeInTheDocument();
  });

  it('shows the manual MCP config with the MCP package', () => {
    renderPage();
    const config = screen.getByTestId('mcp-config');
    expect(JSON.parse(config.textContent ?? '')).toEqual({
      mcpServers: { satset: { command: 'bunx', args: ['--bun', '--package', AGENT_MCP_TARBALL, 'satset-mcp'] } },
    });
  });

  it('names Bun, not npx, as the requirement on the agent machine', () => {
    renderPage();
    const page = document.body.textContent ?? '';
    expect(page).toContain('Bun');
    expect(page).not.toMatch(/\bnpx\b/);
  });

  it('lists the troubleshooting codes inbox_full and inbox_key_rotated', () => {
    renderPage();
    const table = screen.getByRole('table');
    expect(table).toHaveTextContent('inbox_full');
    expect(table).toHaveTextContent('inbox_key_rotated');
  });

  it('links the call to action to /app/integrations', () => {
    renderPage();
    const links = screen.getAllByRole('link', { name: /Buka Integrasi/i });
    expect(links.length).toBeGreaterThan(0);
    links.forEach((link) => expect(link.getAttribute('href')).toBe('/app/integrations'));
  });

  it('navigates back when the back button is clicked', () => {
    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Kembali' }));
    expect(mockNavigate).toHaveBeenCalledWith(-1);
  });

  it('sets the canonical URL and og:locale through Helmet', async () => {
    renderPage();
    await waitFor(() => {
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
        'https://satset.belajarcarabelajar.com/panduan/agen-ai',
      );
      expect(document.querySelector('meta[property="og:locale"]')?.getAttribute('content')).toBe('id_ID');
    });
  });
});
