import { useState } from 'react';
import { KeyRound, Lock, Mail } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { api } from '@/api/client';
import type { User } from '@/api/types';
import { ChangePassphraseDialog } from '@/components/e2ee/ChangePassphraseDialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { PasswordStrengthIndicator } from '@/components/ui/password-strength-indicator';
import { useE2ee } from '@/hooks/useE2ee';
import { emailChangeSchema, passwordChangeSchema } from '@/lib/validation';
import { AccordionSection, Field } from './SectionParts';

function useForm<T extends Record<string, string>>(empty: T) {
  const [fields, setFields] = useState(empty);
  const [errors, setErrors] = useState<Partial<Record<keyof T, string[]>>>({});
  const bind = (key: keyof T, clean = (v: string) => v) => ({
    value: fields[key],
    error: errors[key]?.[0],
    onChange: (value: string) => {
      setFields({ ...fields, [key]: clean(value) });
      setErrors({ ...errors, [key]: undefined });
    },
  });
  // Field errors appear on submit; the first one is also shown as a toast.
  const check = (schema: z.ZodType<T>): T | null => {
    const parsed = schema.safeParse(fields);
    if (parsed.success) {
      setErrors({});
      return parsed.data;
    }
    setErrors(z.flattenError(parsed.error).fieldErrors);
    toast.error(parsed.error.issues[0]?.message ?? 'Invalid value');
    return null;
  };
  const reset = () => {
    setFields(empty);
    setErrors({});
  };
  return { fields, bind, check, reset };
}

const EMAIL_ERRORS = new Map([
  ['wrong_password', 'Current password is incorrect'],
  ['legacy_notes', 'Buka aplikasi sampai enkripsi ulang catatan selesai, lalu coba lagi.'],
  ['no_password', 'Akun ini masuk dengan Google, jadi email tidak bisa diganti di sini.'],
  ['cooldown', 'Tunggu 1 menit sebelum meminta tautan baru.'],
]);

async function changeEmail(newEmail: string, currentPassword: string): Promise<string | null> {
  const { data, error } = await api.auth.updateUser({ email: newEmail, currentPassword });
  if (error) return EMAIL_ERRORS.get(error.code ?? '') ?? `Failed to update email: ${error.message}`;
  // The server still answers 200 when the confirmation mail could not be sent.
  if (data?.email_sent === false) return 'We could not send the confirmation email. Please try again in a minute.';
  return null;
}

function EmailForm({ user }: { user: User }) {
  const form = useForm({ newEmail: '', password: '' });
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const valid = form.check(emailChangeSchema);
    if (!valid) return;
    setBusy(true);
    const failure = await changeEmail(valid.newEmail, valid.password);
    setBusy(false);
    if (failure) {
      toast.error(failure);
      return;
    }
    toast.success('Email update initiated. Please check your new email for confirmation.');
    form.reset();
  };
  return (
    <AccordionSection id="email-settings" icon={Mail} title="Email Settings" subtitle={`Current: ${user.email ?? ''}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="space-y-4"
      >
        <Field
          id="new_email"
          label="New Email Address"
          type="email"
          placeholder="Enter new email address"
          {...form.bind('newEmail', (v) => v.trimStart())}
        />
        <Field
          id="email_password"
          label="Current Password"
          type="password"
          placeholder="Enter current password"
          {...form.bind('password')}
        />
        <Button type="submit" disabled={busy}>
          {busy ? 'Updating...' : 'Update Email'}
        </Button>
      </form>
    </AccordionSection>
  );
}

async function changePassword(currentPassword: string, newPassword: string): Promise<string | null> {
  const { error } = await api.auth.updateUser({ password: newPassword, currentPassword });
  if (!error) return null;
  if (error.code === 'wrong_password') return 'Current password is incorrect';
  return `Failed to update password: ${error.message}`;
}

async function sendReset(email: string | undefined) {
  if (!email) {
    toast.error('No email address found');
    return;
  }
  const res: { error: { message: string } | null } = await api.auth.resetPasswordForEmail(email);
  if (res.error) toast.error(`Failed to send reset email: ${res.error.message}`);
  // The server answers the same for accounts it cannot reset (Google-only, unverified) and sends nothing.
  else toast.success('If this account can be reset, an email is on its way.');
}

function PasswordForm({ user }: { user: User }) {
  const form = useForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [busy, setBusy] = useState(false);
  const change = async () => {
    const valid = form.check(passwordChangeSchema);
    if (!valid) return;
    setBusy(true);
    const failure = await changePassword(valid.currentPassword, valid.newPassword);
    setBusy(false);
    if (failure) {
      toast.error(failure);
      return;
    }
    toast.success('Password updated successfully');
    form.reset();
  };
  const reset = () => {
    setBusy(true);
    void sendReset(user.email).finally(() => {
      setBusy(false);
    });
  };
  return (
    <AccordionSection id="password-settings" icon={Lock} title="Password Settings" subtitle="Change your account password">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void change();
        }}
        className="space-y-4"
      >
        <Field
          id="current_password"
          label="Current Password"
          type="password"
          placeholder="Enter current password"
          {...form.bind('currentPassword')}
        />
        <Field
          id="new_password"
          label="New Password"
          type="password"
          placeholder="Min 8 chars, uppercase, lowercase, number"
          {...form.bind('newPassword')}
        >
          {form.fields.newPassword && <PasswordStrengthIndicator password={form.fields.newPassword} />}
        </Field>
        <Field
          id="confirm_password"
          label="Confirm New Password"
          type="password"
          placeholder="Confirm new password"
          {...form.bind('confirmPassword')}
        />
        <div className="flex flex-col sm:flex-row gap-2">
          <Button type="submit" className="w-full sm:w-auto" disabled={busy}>
            {busy ? 'Updating...' : 'Change Password'}
          </Button>
          <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={reset} disabled={busy}>
            Send Reset Email
          </Button>
        </div>
      </form>
    </AccordionSection>
  );
}

function EncryptionItem() {
  const { status } = useE2ee();
  const [open, setOpen] = useState(false);
  if (status !== 'ready') return null;
  return (
    <AccordionSection
      id="encryption-settings"
      icon={KeyRound}
      title="Enkripsi catatan"
      subtitle="Passphrase enkripsi terpisah dari password login"
    >
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          setOpen(true);
        }}
      >
        Ganti passphrase enkripsi
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent aria-describedby={undefined}>
          {/* ChangePassphraseDialog renders its own visible heading */}
          <DialogTitle className="sr-only">Ganti passphrase enkripsi</DialogTitle>
          <ChangePassphraseDialog
            onDone={() => {
              setOpen(false);
              toast.success('Passphrase enkripsi berhasil diganti.');
            }}
          />
        </DialogContent>
      </Dialog>
    </AccordionSection>
  );
}

export function SecurityForms({ user }: { user: User }) {
  return (
    <>
      <EmailForm user={user} />
      <PasswordForm user={user} />
      <EncryptionItem />
    </>
  );
}
