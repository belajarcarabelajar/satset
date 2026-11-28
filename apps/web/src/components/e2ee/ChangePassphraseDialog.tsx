import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useE2ee, WrongPassphraseError } from '@/hooks/useE2ee';
import { MIN_PASSPHRASE_LENGTH } from '@/lib/e2ee/keys';
import { FormError, PassphraseField } from './SetupPassphraseDialog';

/** Rewraps the same DEK under a new passphrase; notes are not re-encrypted. Must render inside E2eeGate. */
export const ChangePassphraseDialog = ({ onDone }: { onDone?: () => void }) => {
  const { changePassphrase } = useE2ee();
  const [oldPass, setOldPass] = useState('');
  const [pass, setPass] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setDone(false);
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
      await changePassphrase(oldPass, pass);
      setOldPass('');
      setPass('');
      setAgain('');
      setDone(true);
      onDone?.();
    } catch (err: unknown) {
      setError(err instanceof WrongPassphraseError ? 'Passphrase lama salah.' : 'Passphrase gagal diganti. Coba lagi.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="space-y-4" onSubmit={(e) => void submit(e)}>
      <h2 className="text-lg font-semibold">Ganti passphrase enkripsi</h2>
      <PassphraseField label="Passphrase lama" autoComplete="current-password" value={oldPass} onChange={setOldPass} />
      <PassphraseField label="Passphrase baru" value={pass} onChange={setPass} />
      <PassphraseField label="Ulangi passphrase baru" value={again} onChange={setAgain} />
      <FormError message={error} />
      {done ? <p className="text-sm text-muted-foreground">Passphrase berhasil diganti.</p> : null}
      <Button type="submit" disabled={busy}>
        Simpan
      </Button>
    </form>
  );
};
