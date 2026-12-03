/**
 * Pairs an AI agent with the user's agent inbox: mints an API key, makes sure the inbox
 * keypair exists (created only while notes are unlocked), shows the pairing string once
 * and the inbox key fingerprint always.
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AlertTriangle, Bot, Check, Copy, ExternalLink, Lock, RefreshCw, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/api/client';
import { apiKeysApi } from '@/api/apiKeysApi';
import { useAuth } from '@/hooks/useAuth';
import { useE2ee } from '@/hooks/useE2ee';
import {
  canRotateInboxKey,
  createInboxKey,
  describeInboxKey,
  pairingView,
  type InboxKeyFields,
  type InboxKeyRow,
} from '@/lib/e2ee/inboxKey';
import { createExpiryDate, generateToken, getTokenPreview, hashToken } from '@/utils/apiKeyUtils';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

const AGENT_KEY_NAME = 'Agent';

type KeyState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'none' }
  | { kind: 'ok'; row: InboxKeyRow; fingerprint: string }
  | { kind: 'mismatch'; row: InboxKeyRow; fingerprint: string };

interface CardState {
  keyState: KeyState;
  pending: number | null;
}

const storedKeyId = (state: KeyState): string | null =>
  state.kind === 'ok' || state.kind === 'mismatch' ? state.row.inbox_key_id : null;

const loadInboxRow = async (userId: string): Promise<InboxKeyRow | null> => {
  const { data, error } = await api
    .from('user_keys')
    .select('inbox_public_key,inbox_private_key_enc,inbox_key_id,inbox_key_created_at')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data as InboxKeyRow | null) ?? null;
};

const countAgentInbox = async (userId: string): Promise<number> => {
  const { count, error } = await api
    .from('agent_inbox')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
  return count ?? 0;
};

const storeInboxKey = async (userId: string, fields: InboxKeyFields): Promise<void> => {
  // Literal columns, so the client-call contract checks each one against the gateway policy.
  const { error } = await api
    .from('user_keys')
    .update({
      inbox_public_key: fields.inbox_public_key,
      inbox_private_key_enc: fields.inbox_private_key_enc,
      inbox_key_id: fields.inbox_key_id,
      inbox_key_created_at: fields.inbox_key_created_at,
    })
    .eq('user_id', userId);
  if (error) throw new Error(error.message);
};

const loadCardState = async (userId: string, dek: CryptoKey): Promise<CardState> => {
  let keyState: KeyState;
  try {
    const row = await loadInboxRow(userId);
    if (!row?.inbox_private_key_enc) {
      keyState = { kind: 'none' };
    } else {
      const view = await describeInboxKey(row, dek);
      keyState = view.matches
        ? { kind: 'ok', row, fingerprint: view.fingerprint }
        : { kind: 'mismatch', row, fingerprint: view.fingerprint };
    }
  } catch (error: unknown) {
    if (import.meta.env.DEV) console.log('[WARN]', '[AgentPairing] inbox key load failed:', error instanceof Error ? error.name : 'unknown');
    keyState = { kind: 'error' };
  }
  let pending: number | null;
  try {
    pending = await countAgentInbox(userId);
  } catch {
    pending = null;
  }
  return { keyState, pending };
};

/** Minted here rather than through useApiKeys, because the pairing string needs the expiry the key was stored with. */
const mintAgentApiKey = async (userId: string): Promise<{ token: string; expiresAt: string }> => {
  const token = generateToken();
  const expiresAt = createExpiryDate();
  const { error } = await apiKeysApi.insertApiKey({
    user_id: userId,
    token_hash: await hashToken(token),
    token_preview: getTokenPreview(token),
    name: AGENT_KEY_NAME,
    expires_at: expiresAt,
  });
  if (error) throw new Error(error.message);
  return { token, expiresAt };
};

const MismatchWarning = () => (
  <div className="flex gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/30 dark:text-red-200">
    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
    <p>
      Kunci publik inbox di server tidak cocok dengan kunci yang dibuka di perangkat ini. String pairing tidak
      ditampilkan. Jangan hubungkan agen sampai masalah ini jelas.
    </p>
  </div>
);

const Fingerprint = ({ value }: { value: string }) => (
  <div className="space-y-1">
    <p className="text-sm font-medium">Sidik jari kunci inbox</p>
    <code className="block rounded border bg-gray-50 p-2 font-mono text-sm tracking-wider dark:bg-gray-800">{value}</code>
    <p className="text-xs text-muted-foreground">Cocokkan dengan hasil satset status di mesin agen.</p>
  </div>
);

interface AgentPairingCardProps {
  /** Pro or Team plan; the server refuses inbox writes for other plans. */
  hasPlanAccess: boolean;
}

export function AgentPairingCard({ hasPlanAccess }: AgentPairingCardProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { status, dek } = useE2ee();
  const userId = user?.id ?? null;
  const unlocked = status === 'ready' && dek !== null;
  const active = hasPlanAccess && unlocked && userId !== null;

  const [keyState, setKeyState] = useState<KeyState>({ kind: 'loading' });
  const [pending, setPending] = useState<number | null>(null);
  const [pairing, setPairing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const apply = (next: CardState) => {
    setKeyState(next.keyState);
    setPending(next.pending);
  };

  useEffect(() => {
    if (!active || !dek || !userId) return;
    let cancelled = false;
    void loadCardState(userId, dek).then((next) => {
      if (cancelled) return;
      setKeyState(next.keyState);
      setPending(next.pending);
    });
    return () => {
      cancelled = true;
    };
  }, [active, dek, userId]);

  const handlePair = async () => {
    if (!dek || !userId || keyState.kind === 'loading' || keyState.kind === 'mismatch' || keyState.kind === 'error') return;
    setBusy(true);
    try {
      // Another tab may have created or rotated the key since this one rendered; act on what the server holds now.
      const fresh = await loadCardState(userId, dek);
      apply(fresh);
      let row: InboxKeyRow;
      if (fresh.keyState.kind === 'none') {
        const fields = await createInboxKey(dek);
        await storeInboxKey(userId, fields);
        row = fields;
        // Recorded before the API key is minted, so a failed mint never leads to a second, overwriting key.
        setKeyState({ kind: 'ok', row, fingerprint: (await describeInboxKey(row, dek)).fingerprint });
      } else if (fresh.keyState.kind === 'ok') {
        row = fresh.keyState.row;
      } else {
        return;
      }
      const { token, expiresAt } = await mintAgentApiKey(userId);
      const view = await pairingView(row, dek, token, window.location.origin, expiresAt);
      if (view.ok) {
        setKeyState({ kind: 'ok', row, fingerprint: view.fingerprint });
        setPairing(view.pairing);
      } else {
        setKeyState({ kind: 'mismatch', row, fingerprint: view.fingerprint });
      }
    } catch {
      toast.error('Gagal menyiapkan kunci inbox agen.');
    } finally {
      setBusy(false);
    }
  };

  const handleRotate = async () => {
    if (!dek || !userId || pending === null || !canRotateInboxKey(pending)) return;
    setBusy(true);
    try {
      // Rotating on a stale view would replace a key another tab just made, and an agent paired to it would break.
      const fresh = await loadCardState(userId, dek);
      const freshKeyId = storedKeyId(fresh.keyState);
      if (freshKeyId === null || freshKeyId !== storedKeyId(keyState)) {
        apply(fresh);
        toast.info('Kunci inbox baru saja berubah di tab lain. Periksa sidik jari terbaru.');
        return;
      }
      if (fresh.pending === null || !canRotateInboxKey(fresh.pending)) {
        apply(fresh);
        return;
      }
      const fields = await createInboxKey(dek);
      await storeInboxKey(userId, fields);
      toast.success('Kunci inbox diganti. Hubungkan ulang setiap agen.');
      apply(await loadCardState(userId, dek));
    } catch {
      toast.error('Gagal mengganti kunci inbox.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Gagal menyalin.');
    }
  };

  const closeDialog = () => {
    setPairing(null);
    setCopied(false);
  };

  const header = (
    <CardHeader>
      <CardTitle className="flex items-center gap-2">
        <Bot className="h-5 w-5" />
        Agen AI
      </CardTitle>
      <CardDescription>
        Agen seperti Claude Code, Codex, atau OpenCode bisa menyimpan catatan ke inbox Anda. Catatan disegel di mesin
        agen, jadi server hanya menyimpan data terenkripsi. Catatan menunggu di inbox agen sampai Anda mengimpornya dari
        lonceng notifikasi.
      </CardDescription>
      <Link
        to="/panduan/agen-ai"
        className="inline-flex items-center gap-2 text-sm text-violet-600 hover:text-violet-700 dark:text-violet-400"
      >
        <ExternalLink className="h-4 w-4" />
        Panduan Agen AI
      </Link>
    </CardHeader>
  );

  if (!hasPlanAccess) {
    return (
      <Card className="border-violet-200 dark:border-violet-800">
        {header}
        <CardContent className="flex flex-col items-start gap-3">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Lock className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            Menghubungkan agen AI hanya tersedia untuk paket Pro atau Team.
          </p>
          <Button onClick={() => navigate('/pricing')} className="bg-violet-600 hover:bg-violet-700 text-white gap-2">
            <Sparkles className="h-4 w-4" />
            Upgrade ke Pro
          </Button>
        </CardContent>
      </Card>
    );
  }

  if (!unlocked) {
    return (
      <Card>
        {header}
        <CardContent>
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Lock className="h-4 w-4" />
            Buka kunci catatan Anda dulu. Kunci inbox agen hanya dibuat dan dibuka saat catatan terbuka.
          </p>
        </CardContent>
      </Card>
    );
  }

  const fingerprint = keyState.kind === 'ok' || keyState.kind === 'mismatch' ? keyState.fingerprint : null;
  const hasKey = keyState.kind === 'ok' || keyState.kind === 'mismatch';
  const rotateAllowed = pending !== null && canRotateInboxKey(pending);

  return (
    <Card>
      {header}
      <CardContent className="space-y-4">
        {keyState.kind === 'mismatch' && <MismatchWarning />}
        {keyState.kind === 'error' && <p className="text-sm text-red-600">Kunci inbox agen gagal dimuat. Muat ulang halaman.</p>}
        {fingerprint && <Fingerprint value={fingerprint} />}
        {keyState.kind === 'none' && (
          <p className="text-sm text-muted-foreground">
            Belum ada kunci inbox. Kunci dibuat saat Anda menghubungkan agen pertama.
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button
            onClick={handlePair}
            disabled={busy || (keyState.kind !== 'ok' && keyState.kind !== 'none')}
            className="gap-2"
          >
            {busy ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Bot className="h-4 w-4" />}
            Hubungkan agen
          </Button>
          {hasKey && (
            <Button variant="outline" onClick={handleRotate} disabled={busy || !rotateAllowed} className="gap-2">
              <RefreshCw className="h-4 w-4" />
              Ganti kunci inbox
            </Button>
          )}
        </div>
        {hasKey && pending !== null && pending > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-400">
            Inbox agen masih berisi {pending} catatan. Buka dan impor dulu sebelum mengganti kunci, karena catatan
            yang disegel ke kunci lama tidak bisa dibuka lagi.
          </p>
        )}
      </CardContent>

      <Dialog open={pairing !== null} onOpenChange={(open) => !open && closeDialog()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>String pairing (rahasia)</DialogTitle>
            <DialogDescription>
              String ini berisi API key dan hanya ditampilkan sekali. Salin sekarang, jalankan satset pair di mesin
              agen, lalu cocokkan sidik jari di bawah dengan hasil satset status.
            </DialogDescription>
          </DialogHeader>
          {pairing && (
            <div className="space-y-4">
              <div className="flex items-start gap-2">
                <code data-testid="pairing-string" className="flex-1 break-all rounded border bg-gray-50 p-2 font-mono text-xs dark:bg-gray-800">
                  {pairing}
                </code>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Salin string pairing"
                  onClick={() => handleCopy(pairing)}
                  className="shrink-0"
                >
                  {copied ? <Check className="h-4 w-4 text-green-600" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
              {fingerprint && <Fingerprint value={fingerprint} />}
            </div>
          )}
          <DialogFooter>
            <Button onClick={closeDialog}>Selesai</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
