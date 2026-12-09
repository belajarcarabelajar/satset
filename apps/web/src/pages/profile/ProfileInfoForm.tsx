import { useEffect, useState } from 'react';
import { User as UserIcon } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { api } from '@/api/client';
import { select } from '@/api/select';
import type { User } from '@/api/types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CharacterCount } from '@/components/ui/character-count';
import { displayNameSchema, phoneNumberSchema, validateField } from '@/lib/validation';
import { AvatarUpload } from './AvatarUpload';
import { Field } from './SectionParts';

// No row yet reads as an empty profile.
const ProfileRow = z.preprocess(
  (row) => row ?? {},
  z.object({
    display_name: z.string().catch(''),
    phone_number: z.string().catch(''),
    avatar_url: z.string().catch(''),
  }),
);

interface Info {
  display_name: string;
  phone_number: string;
}

interface DbAnswer {
  data: unknown;
  error: { message: string; code?: string } | null;
}

// A missing row (PGRST116) means no profile yet, not a failed read.
const noRowIsNull = (answer: DbAnswer): DbAnswer =>
  answer.error?.code === 'PGRST116' ? { data: null, error: null } : answer;

async function loadProfile(user: User): Promise<{ info: Info; avatar: string | null } | null> {
  const query = api.from('profiles').select('display_name, phone_number, avatar_url').eq('id', user.id).single();
  const row = await select(ProfileRow, query.then(noRowIsNull));
  if (!row.ok) return null;
  const { display_name, phone_number, avatar_url } = row.data;
  const meta = user.user_metadata;
  // A custom upload wins over the Google avatar; no avatar falls back to initials.
  const avatar = avatar_url || meta?.avatar_url || meta?.picture || null;
  return { info: { display_name, phone_number }, avatar };
}

const check = (schema: z.ZodType<string>, value: string) => (value ? validateField(schema, value) : null);

async function saveInfo(userId: string, display_name: string, phone_number: string) {
  const { error } = await api
    .from('profiles')
    .update({ display_name, phone_number, updated_at: new Date().toISOString() })
    .eq('id', userId);
  if (error) toast.error(`Failed to update profile: ${error.message}`);
  else toast.success('Profile updated successfully');
}

function useStoredProfile(user: User) {
  const [info, setInfo] = useState<Info>({ display_name: '', phone_number: '' });
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void loadProfile(user).then((loaded) => {
      if (!live || !loaded) return;
      setInfo(loaded.info);
      setAvatarUrl(loaded.avatar);
    });
    return () => {
      live = false;
    };
  }, [user]);
  return { info, setInfo, avatarUrl, setAvatarUrl };
}

export function ProfileInfoForm({ user }: { user: User }) {
  const { info, setInfo, avatarUrl, setAvatarUrl } = useStoredProfile(user);
  const [errors, setErrors] = useState<Record<keyof Info, string | null>>({ display_name: null, phone_number: null });
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const display_name = info.display_name.trim();
    const phone_number = info.phone_number.trim();
    const found = {
      display_name: check(displayNameSchema, display_name),
      phone_number: check(phoneNumberSchema, phone_number),
    };
    setErrors(found);
    const first = found.display_name ?? found.phone_number;
    if (first) {
      toast.error(first);
      return;
    }
    setSaving(true);
    await saveInfo(user.id, display_name, phone_number);
    setSaving(false);
  };
  const edit = (key: keyof Info) => (value: string) => {
    setInfo({ ...info, [key]: key === 'display_name' ? value.trimStart() : value });
    setErrors({ ...errors, [key]: null });
  };
  return (
    <Card id="profile-info">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <UserIcon className="h-5 w-5" />
          Profile Information
        </CardTitle>
        <CardDescription>Update your personal information</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 md:gap-8 items-start">
          <AvatarUpload
            user={user}
            url={avatarUrl}
            initial={(info.display_name || user.email || '').charAt(0).toUpperCase()}
            onSaved={setAvatarUrl}
          />
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
            className="space-y-4"
          >
            <Field
              id="display_name"
              label="Display Name"
              value={info.display_name}
              onChange={edit('display_name')}
              error={errors.display_name}
              placeholder="Enter your display name (2-50 characters)"
              required={false}
              hint={<CharacterCount current={info.display_name.length} max={50} />}
            />
            <Field
              id="phone_number"
              label="Phone Number"
              value={info.phone_number}
              onChange={edit('phone_number')}
              error={errors.phone_number}
              placeholder="+62 or 08xxxxxxxxxx"
              required={false}
            />
            <Button type="submit" disabled={saving}>
              {saving ? 'Updating...' : 'Update Profile'}
            </Button>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
