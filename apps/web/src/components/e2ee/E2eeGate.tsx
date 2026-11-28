import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import {
  deviceKeyStore,
  dexieLocalStore,
  E2eeContext,
  useE2eeController,
  type E2eeValue,
  type KeyStore,
  type LocalStoreFactory,
} from '@/hooks/useE2ee';
import { E2eePanel, SetupPassphraseDialog } from './SetupPassphraseDialog';
import { UnlockDialog } from './UnlockDialog';

const MigrationBanner = ({ value }: { value: E2eeValue }) => {
  const { migration, status } = value;
  if (!migration) return null;
  // In ready state nothing is re-encrypting; only notes that were left behind are worth showing.
  const running = status === 'migrating';
  if (!running && migration.failed.length === 0 && !migration.error) return null;
  return (
    <div role="status" className="border-b bg-muted px-4 py-2 text-sm">
      {!running ? null : migration.total > 0 ? (
        <p>{`Mengenkripsi ulang catatan lama: ${migration.done} dari ${migration.total}.`}</p>
      ) : (
        <p>Mengenkripsi ulang catatan lama.</p>
      )}
      {migration.failed.length > 0 ? (
        <p>{`${migration.failed.length} catatan gagal dienkripsi ulang dan akan dicoba lagi di sesi berikutnya: ${migration.failed.join(', ')}`}</p>
      ) : null}
      {migration.error ? <p>{migration.error}</p> : null}
    </div>
  );
};

const GateBody = ({ value, children }: { value: E2eeValue; children: ReactNode }) => {
  switch (value.status) {
    case 'needsSetup':
      return <SetupPassphraseDialog onSetup={value.setup} />;
    case 'locked':
      return <UnlockDialog onUnlock={value.unlock} onRecover={value.recover} />;
    case 'migrating':
    case 'ready':
      // Not blocking: a note that keeps failing would otherwise lock the user out of every note.
      return (
        <>
          <MigrationBanner value={value} />
          {children}
        </>
      );
    default:
      return value.loadError ? (
        <E2eePanel title="Kunci enkripsi belum termuat" description={value.loadError}>
          <Button type="button" className="w-full" onClick={value.retry}>
            Coba lagi
          </Button>
        </E2eePanel>
      ) : (
        <div role="status" className="flex min-h-screen items-center justify-center">
          <span className="sr-only">Memuat kunci enkripsi</span>
          <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary" />
        </div>
      );
  }
};

/** Renders children only once this device holds the user's DEK; everything under it shares one E2EE state. */
export const E2eeGate = ({
  children,
  keyStore = deviceKeyStore,
  localStore = dexieLocalStore,
}: {
  children: ReactNode;
  keyStore?: KeyStore;
  localStore?: LocalStoreFactory;
}) => {
  const { user } = useSupabaseAuth();
  const value = useE2eeController(user ? { id: user.id, email: user.email } : null, keyStore, localStore);
  return (
    <E2eeContext.Provider value={value}>
      <GateBody value={value}>{children}</GateBody>
    </E2eeContext.Provider>
  );
};
