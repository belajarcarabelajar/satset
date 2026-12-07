import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { api } from '@/api/client';
import type { Selected } from '@/api/select';
import { Button } from '@/components/ui/button';
import { getFunctionError } from '@/utils/errorUtils';
import { Field } from './SectionParts';

const InviteAnswer = z.object({ error: z.string().optional(), message: z.string().optional() }).catch({});

async function sendInvite(email: string): Promise<Selected<string>> {
  const session: unknown = (await api.auth.getSession()).data.session;
  if (!session) return { ok: false, error: 'Session expired. Please re-login.' };
  const res = await api.functions.invoke('invite-user', { body: { email } });
  if (res.error) return { ok: false, error: await getFunctionError(res.error, 'Gagal mengirim undangan') };
  const answer = InviteAnswer.parse(res.data);
  if (answer.error) return { ok: false, error: answer.error };
  return { ok: true, data: answer.message || `Undangan berhasil dikirim ke ${email}` };
}

export function InviteForm() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const invite = async () => {
    const trimmed = email.trim();
    if (!trimmed) {
      toast.error('Masukkan email yang ingin diundang');
      return;
    }
    setBusy(true);
    const sent = await sendInvite(trimmed);
    setBusy(false);
    if (!sent.ok) {
      toast.error(sent.error);
      return;
    }
    toast.success(sent.data);
    setEmail('');
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void invite();
      }}
      className="space-y-4"
    >
      <Field
        id="invite_email"
        label="Email Teman"
        type="email"
        value={email}
        onChange={(v) => {
          setEmail(v.trimStart());
        }}
        placeholder="teman@email.com"
      />
      <Button type="submit" disabled={busy} className="bg-green-600 hover:bg-green-700 text-white">
        <UserPlus className="h-4 w-4 mr-2" />
        {busy ? 'Mengirim...' : 'Kirim Undangan'}
      </Button>
    </form>
  );
}
