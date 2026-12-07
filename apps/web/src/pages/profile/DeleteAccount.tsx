import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { api } from '@/api/client';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { clearAllLocalUserData } from '@/lib/offlineCleanup';
import { queryClient } from '@/lib/queryClient';
import { functionErrorCode, getFunctionError } from '@/utils/errorUtils';
import { ConfirmIdentity, type ReauthProps } from './SectionParts';

// typed stays set while deleting so the email field keeps showing, disabled.
type DeleteState =
  | { step: 'closed' }
  | { step: 'confirm' }
  | { step: 'needsEmail'; typed: string }
  | { step: 'deleting'; typed: string | null };
type Outcome = { kind: 'deleted' } | { kind: 'reauth' } | { kind: 'needsEmail' } | { kind: 'failed'; message: string };

const CLOSED: DeleteState = { step: 'closed' };
const Refusal = z.object({ error: z.string() });

async function requestDeletion(body: { confirmEmail?: string }): Promise<Outcome> {
  const session: unknown = (await api.auth.getSession()).data.session;
  if (!session) return { kind: 'failed', message: 'Session expired. Please re-login.' };
  const res = await api.functions.invoke('delete-account', { body });
  // The client cannot tell whether the account has a password, so the server decides:
  // a password account re-enters it, a Google-only account types its email.
  const code = functionErrorCode(res.error);
  if (code === 'reauth_required') return { kind: 'reauth' };
  if (code === 'confirm_email_mismatch' || code === 'confirm_email_required') return { kind: 'needsEmail' };
  if (res.error) return { kind: 'failed', message: await getFunctionError(res.error, 'Failed to delete account') };
  const refusal = Refusal.safeParse(res.data);
  return refusal.success ? { kind: 'failed', message: refusal.data.error } : { kind: 'deleted' };
}

const sameEmail = (typed: string, email: string | undefined) =>
  !!email && typed.trim().toLowerCase() === email.trim().toLowerCase();

interface ConfirmProps {
  state: DeleteState;
  email: string | undefined;
  onState: (next: DeleteState) => void;
  onConfirm: () => void;
}

function ConfirmDialog({ state, email, onState, onConfirm }: ConfirmProps) {
  const deleting = state.step === 'deleting';
  const typed = state.step === 'needsEmail' || state.step === 'deleting' ? state.typed : null;
  // The server repeats this check against the stored profile email.
  const blocked = state.step === 'needsEmail' && !sameEmail(state.typed, email);
  return (
    <AlertDialog
      open={state.step !== 'closed'}
      onOpenChange={(open) => {
        if (!open) onState(CLOSED);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="text-destructive">Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete your account
            and remove all of your notes, settings, and data from our servers.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {typed !== null && (
          <div className="space-y-2">
            <Label htmlFor="delete-confirm-email">Type your email ({email}) to confirm</Label>
            <Input
              id="delete-confirm-email"
              type="email"
              autoComplete="off"
              value={typed}
              onChange={(e) => {
                onState({ step: 'needsEmail', typed: e.target.value });
              }}
              disabled={deleting}
            />
          </div>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault();
              onConfirm();
            }}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={deleting || blocked}
          >
            {deleting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Deleting...
              </>
            ) : (
              'Yes, delete my account'
            )}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DangerZone({ onOpen }: { onOpen: () => void }) {
  return (
    <Card className="border-destructive/20 bg-destructive/5" id="delete-settings">
      <CardHeader>
        <CardTitle className="text-destructive flex items-center gap-2">Danger Zone</CardTitle>
        <CardDescription>Permanent actions that cannot be undone.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h4 className="font-medium text-destructive">Delete Account</h4>
            <p className="text-sm text-muted-foreground">
              Permanently delete your account and all associated data, including notes, labels, and settings.
              This action cannot be undone.
            </p>
          </div>
          <Button variant="destructive" onClick={onOpen} className="shrink-0">
            Delete My Account
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function DeleteAccount({ user, reauth, onReauth }: ReauthProps) {
  const navigate = useNavigate();
  const [state, setState] = useState<DeleteState>(CLOSED);
  const settle = async (outcome: Outcome, typed: string | null) => {
    switch (outcome.kind) {
      case 'reauth':
        setState(CLOSED);
        onReauth({ action: 'delete' });
        return;
      case 'failed':
        toast.error(outcome.message);
        setState(CLOSED);
        return;
      case 'needsEmail':
        if (typed !== null) toast.error('The email does not match your account.');
        setState({ step: 'needsEmail', typed: typed ?? '' });
        return;
      case 'deleted':
        toast.success('Your account and all associated data have been permanently deleted.');
        // The account no longer exists, so there is nothing left to push.
        await clearAllLocalUserData(user.id, queryClient);
        await api.auth.signOut();
        void navigate('/auth');
    }
  };
  const run = () => {
    const typed = state.step === 'needsEmail' ? state.typed : null;
    setState({ step: 'deleting', typed });
    requestDeletion(typed === null ? {} : { confirmEmail: typed.trim() })
      .then((outcome) => settle(outcome, typed))
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : 'Failed to delete account');
        setState(CLOSED);
      });
  };
  return (
    <>
      <DangerZone
        onOpen={() => {
          setState({ step: 'confirm' });
        }}
      />
      <ConfirmDialog state={state} email={user.email} onState={setState} onConfirm={run} />
      <ConfirmIdentity
        open={reauth?.action === 'delete'}
        user={user}
        actionLabel="Hapus Akun"
        onClose={() => {
          onReauth(null);
        }}
        onSuccess={run}
      />
    </>
  );
}
