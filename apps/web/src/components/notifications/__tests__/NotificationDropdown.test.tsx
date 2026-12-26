import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as matchers from '@testing-library/jest-dom/matchers';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { E2eeContext, type E2eeValue } from '@/hooks/useE2ee';
import { generateDek } from '@/lib/e2ee/keys';
import NotificationDropdown from '../NotificationDropdown';
import NotificationBell from '../NotificationBell';

expect.extend(matchers);
vi.setConfig({ testTimeout: 20_000 });

const USER_ID = 'user-agent-1';
const DISCARD = 'Hapus catatan agen ini';

type DbBody = { table?: string; action?: string; filters?: { col: string; op: string; val: unknown }[] };

const agentRow = (id: string, second: number) => ({
  id,
  user_id: USER_ID,
  api_key_id: 'key-1',
  inbox_key_id: 'ik-1',
  envelope: 's1|p256|tertutup',
  byte_size: 16,
  created_at: `2026-11-28T08:00:0${second}.000Z`,
});

const telegramNotification = {
  id: 'notif-1',
  user_id: USER_ID,
  type: 'telegram',
  title: 'Pesan Telegram baru',
  body: null,
  reference_type: 'telegram_inbox',
  reference_id: 'inbox-1',
  is_read: false,
  created_at: '2026-11-28T07:00:00.000Z',
};

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

let agentInbox: Map<string, ReturnType<typeof agentRow>>;
let keyRowGate: Promise<void>;

/** Stands in for /api/db, the only network boundary the api client talks to. */
const fakeServer = () => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url !== '/api/db') return new Response('not found', { status: 404 });
      const body = JSON.parse(String(init?.body ?? '')) as DbBody;
      if (body.table === 'agent_inbox' && body.action === 'select') return json([...agentInbox.values()]);
      if (body.table === 'agent_inbox' && body.action === 'delete') {
        agentInbox.delete(String(body.filters?.find((f) => f.col === 'id')?.val));
        return json([]);
      }
      if (body.table === 'user_keys' && body.action === 'select') {
        await keyRowGate;
        return json([]);
      }
      if (body.table === 'notifications' && body.action === 'select') return json([telegramNotification]);
      if (body.table === 'notifications' && body.action === 'count') return json(1);
      return json([]);
    }),
  );
};

const e2ee = (keys: { dek: CryptoKey | null; keyId: string | null }): E2eeValue =>
  ({ status: keys.dek ? 'ready' : 'locked', dek: keys.dek, keyId: keys.keyId, loadError: null, migration: null }) as unknown as E2eeValue;

const withKeys = (keys: { dek: CryptoKey | null; keyId: string | null }, children: ReactNode) => (
  <MemoryRouter>
    <E2eeContext.Provider value={e2ee(keys)}>{children}</E2eeContext.Provider>
  </MemoryRouter>
);

const Dropdown = () => (
  <NotificationDropdown
    notifications={[]}
    onMarkAsRead={async () => {}}
    onMarkAllAsRead={async () => {}}
    onDismiss={async () => {}}
    updateNotificationReference={async () => {}}
    onClose={() => {}}
  />
);

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem('satset-session', JSON.stringify({ access_token: 'test-token', user: { id: USER_ID, email: 'agent@example.com' } }));
  agentInbox = new Map([
    ['agent-1', agentRow('agent-1', 1)],
    ['agent-2', agentRow('agent-2', 2)],
  ]);
  keyRowGate = Promise.resolve();
  fakeServer();
});

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('NotificationDropdown agent inbox', () => {
  it('offers discard on every agent item, not only failed ones', async () => {
    render(withKeys({ dek: null, keyId: null }, <Dropdown />));
    const section = await screen.findByRole('region', { name: 'Inbox agen' });
    await waitFor(() => expect(within(section).getAllByRole('listitem')).toHaveLength(2));
    expect(within(section).getAllByRole('button', { name: DISCARD })).toHaveLength(2);
    expect(within(section).queryByRole('alert')).toBeNull();
  });

  it('disables discard while an import runs', async () => {
    let release = () => {};
    keyRowGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    render(withKeys({ dek: await generateDek(), keyId: 'dek-1' }, <Dropdown />));
    const section = await screen.findByRole('region', { name: 'Inbox agen' });
    await waitFor(() => expect(within(section).getAllByRole('button', { name: DISCARD })).toHaveLength(2));

    fireEvent.click(within(section).getByRole('button', { name: 'Impor ke catatan' }));

    await waitFor(() => expect(within(section).getByRole('button', { name: /Mengimpor/ })).toBeDisabled());
    for (const button of within(section).getAllByRole('button', { name: DISCARD })) {
      expect(button).toBeDisabled();
    }

    release();
    await waitFor(() => expect(within(section).getByRole('button', { name: 'Impor ke catatan' })).toBeEnabled());
    for (const button of within(section).getAllByRole('button', { name: DISCARD })) {
      expect(button).toBeEnabled();
    }
  });
});

/** The bell is disabled while notifications load, and a click on a disabled button does nothing. */
const openBell = async (bell: HTMLElement) => {
  await waitFor(() => expect(bell).toBeEnabled());
  fireEvent.click(bell);
};

describe('NotificationBell badge', () => {
  it('counts waiting agent items next to the unread Telegram notification', async () => {
    render(withKeys({ dek: null, keyId: null }, <NotificationBell />));
    const bell = await screen.findByRole('button', { name: 'Notifikasi (3 belum dibaca)' });
    expect(within(bell).getByText('3')).toBeInTheDocument();
  });

  it('drops the agent item from the badge once it is discarded in the dropdown', async () => {
    render(withKeys({ dek: null, keyId: null }, <NotificationBell />));
    const bell = await screen.findByRole('button', { name: 'Notifikasi (3 belum dibaca)' });

    await openBell(bell);
    const section = await screen.findByRole('region', { name: 'Inbox agen' });
    const [first] = await within(section).findAllByRole('button', { name: DISCARD });
    fireEvent.click(first);

    await screen.findByRole('button', { name: 'Notifikasi (2 belum dibaca)' });
  });

  it('opening the bell picks up agent items that arrived after the page loaded', async () => {
    render(withKeys({ dek: null, keyId: null }, <NotificationBell />));
    const bell = await screen.findByRole('button', { name: 'Notifikasi (3 belum dibaca)' });
    agentInbox.set('agent-3', agentRow('agent-3', 3));

    await openBell(bell);

    await screen.findByRole('button', { name: 'Notifikasi (4 belum dibaca)' });
    const section = await screen.findByRole('region', { name: 'Inbox agen' });
    await waitFor(() => expect(within(section).getAllByRole('listitem')).toHaveLength(3));
  });
});
