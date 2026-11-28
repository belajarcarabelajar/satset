import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { WrongRecoveryKeyError, type E2eeValue, type PendingRecoveryKey } from '@/hooks/useE2ee';
import { MIN_PASSPHRASE_LENGTH } from '@/lib/e2ee/keys';
import { E2eePanel, FormError, PassphraseField, RecoveryKeyConfirm } from './SetupPassphraseDialog';

export const RecoveryDialog = ({ onRecover, onCancel }: { onRecover: E2eeValue['recover']; onCancel: () => void }) => {
  const [recoveryKey, setRecoveryKey] = useState('');
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<PendingRecoveryKey | null>(null);

  if (pending) {
    return (
      <E2eePanel
        title="Simpan kunci pemulihan baru"
        description="Kunci pemulihan lama tidak berlaku lagi setelah langkah ini."
      >
        <RecoveryKeyConfirm pending={pending} />
      </E2eePanel>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (pass.length < MIN_PASSPHRASE_LENGTH) {
      setError(`Passphrase minimal ${MIN_PASSPHRASE_LENGTH} karakter.`);
      return;
    }
    if (pass !== again) {
      setError('Passphrase tidak sama.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      setPending(await onRecover(recoveryKey, pass));
    } catch (err: unknown) {
      setError(err instanceof WrongRecoveryKeyError ? 'Kunci pemulihan salah' : 'Akses gagal dipulihkan. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <E2eePanel
      title="Pulihkan akses"
      description="Masukkan kunci pemulihan yang kamu simpan saat membuat passphrase, lalu buat passphrase baru."
    >
      <form className="space-y-4" onSubmit={(e) => void submit(e)}>
        <PassphraseField
          label="Kunci pemulihan"
          type="text"
          autoComplete="off"
          value={recoveryKey}
          onChange={setRecoveryKey}
        />
        <PassphraseField label="Passphrase baru" value={pass} onChange={setPass} />
        <PassphraseField label="Ulangi passphrase baru" value={again} onChange={setAgain} />
        <FormError message={error} />
        <Button type="submit" className="w-full" disabled={busy}>
          Pulihkan
        </Button>
        <Button type="button" variant="ghost" className="w-full" onClick={onCancel}>
          Kembali
        </Button>
      </form>
    </E2eePanel>
  );
};
