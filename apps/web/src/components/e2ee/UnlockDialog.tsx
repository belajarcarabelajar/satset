import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { WrongPassphraseError, type E2eeValue } from '@/hooks/useE2ee';
import { E2eePanel, FormError, PassphraseField } from './SetupPassphraseDialog';
import { RecoveryDialog } from './RecoveryDialog';

const FAILURES_BEFORE_RECOVERY = 3;

export const UnlockDialog = ({ onUnlock, onRecover }: { onUnlock: E2eeValue['unlock']; onRecover: E2eeValue['recover'] }) => {
  const [pass, setPass] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failures, setFailures] = useState(0);
  const [recovering, setRecovering] = useState(false);

  if (recovering) {
    return <RecoveryDialog onRecover={onRecover} onCancel={() => setRecovering(false)} />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onUnlock(pass);
    } catch (err: unknown) {
      if (err instanceof WrongPassphraseError) {
        setFailures((n) => n + 1);
        setError('Passphrase salah.');
      } else {
        setError('Kunci gagal dibuka. Coba lagi.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <E2eePanel
      title="Buka kunci catatan"
      description="Masukkan passphrase enkripsi. Cukup sekali di perangkat ini sampai kamu logout."
    >
      <form className="space-y-4" onSubmit={(e) => void submit(e)}>
        <PassphraseField label="Passphrase" autoComplete="current-password" value={pass} onChange={setPass} />
        <FormError message={error} />
        <Button type="submit" className="w-full" disabled={busy}>
          Buka
        </Button>
        {failures >= FAILURES_BEFORE_RECOVERY ? (
          <Button type="button" variant="outline" className="w-full" onClick={() => setRecovering(true)}>
            Pakai kunci pemulihan
          </Button>
        ) : null}
      </form>
    </E2eePanel>
  );
};
