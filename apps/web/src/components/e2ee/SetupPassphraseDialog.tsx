import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { E2eeValue, PendingRecoveryKey } from '@/hooks/useE2ee';
import { MIN_PASSPHRASE_LENGTH } from '@/lib/e2ee/keys';

export const E2eePanel = ({ title, description, children }: { title: string; description?: string; children: ReactNode }) => (
  <div className="flex min-h-screen items-center justify-center bg-background p-4">
    <div className="w-full max-w-md space-y-4 rounded-lg border bg-card p-6 shadow-xs">
      <h1 className="text-xl font-semibold">{title}</h1>
      {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
      {children}
    </div>
  </div>
);

export const PassphraseField = ({
  label,
  value,
  onChange,
  type = 'password',
  autoComplete = 'new-password',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: 'password' | 'text';
  autoComplete?: string;
}) => {
  const id = useId();
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type={type} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
};

export const FormError = ({ message }: { message: string | null }) =>
  message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;

const tooShortMessage = (): string => `Passphrase minimal ${MIN_PASSPHRASE_LENGTH} karakter.`;

/** Shows the recovery key once and enables the final step only after its last group is typed back. */
export const RecoveryKeyConfirm = ({ pending }: { pending: PendingRecoveryKey }) => {
  const inputId = useId();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const lastGroup = pending.recoveryKey.split('-').pop() ?? '';
  const matches = typed.trim().toUpperCase() === lastGroup;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pending.recoveryKey);
      setCopied(true);
    } catch {
      setError('Gagal menyalin. Salin kunci secara manual.');
    }
  };

  const download = () => {
    if (typeof URL.createObjectURL !== 'function') {
      setError('Unduhan tidak tersedia di peramban ini. Salin kunci secara manual.');
      return;
    }
    const blob = new Blob([`Kunci pemulihan Satset\n\n${pending.recoveryKey}\n`], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'kunci-pemulihan-satset.txt';
    link.click();
    URL.revokeObjectURL(url);
  };

  const confirm = async () => {
    if (!matches) return;
    setBusy(true);
    setError(null);
    try {
      await pending.commit();
    } catch {
      setError('Kunci gagal disimpan. Coba lagi.');
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm">
        Kunci ini hanya ditampilkan sekali. Simpan di tempat aman. Tanpa passphrase dan tanpa kunci ini, catatanmu
        tidak bisa dibuka oleh siapa pun, termasuk server Satset.
      </p>
      <code data-testid="recovery-key" className="block break-all rounded bg-muted p-3 font-mono text-sm">
        {pending.recoveryKey}
      </code>
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={() => void copy()}>
          Salin
        </Button>
        <Button type="button" variant="outline" onClick={download}>
          Unduh
        </Button>
        {copied ? <span className="self-center text-sm text-muted-foreground">Tersalin</span> : null}
      </div>
      <div className="space-y-1">
        <Label htmlFor={inputId}>Ketik grup terakhir kunci pemulihan</Label>
        <Input id={inputId} autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </div>
      <FormError message={error} />
      <Button type="button" className="w-full" disabled={!matches || busy} onClick={() => void confirm()}>
        Saya sudah menyimpannya
      </Button>
    </div>
  );
};

export const SetupPassphraseDialog = ({ onSetup }: { onSetup: E2eeValue['setup'] }) => {
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingRecoveryKey | null>(null);

  if (pending) {
    return (
      <E2eePanel title="Simpan kunci pemulihan">
        <RecoveryKeyConfirm pending={pending} />
      </E2eePanel>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // Checked here as well as in setup, so no KDF runs for a passphrase that is too short.
    if (pass.length < MIN_PASSPHRASE_LENGTH) {
      setError(tooShortMessage());
      return;
    }
    if (pass !== again) {
      setError('Passphrase tidak sama.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setPending(await onSetup(pass));
    } catch {
      setError('Kunci enkripsi gagal dibuat. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <E2eePanel
      title="Buat passphrase enkripsi"
      description="Passphrase ini terpisah dari password login. Catatanmu dienkripsi di perangkat dengan kunci yang hanya bisa dibuka oleh passphrase ini."
    >
      <form className="space-y-4" onSubmit={(e) => void submit(e)}>
        <PassphraseField label="Passphrase" value={pass} onChange={setPass} />
        <PassphraseField label="Ulangi passphrase" value={again} onChange={setAgain} />
        <FormError message={error} />
        <Button type="submit" className="w-full" disabled={busy}>
          Lanjut
        </Button>
      </form>
    </E2eePanel>
  );
};
