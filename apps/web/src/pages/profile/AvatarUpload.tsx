import { useState } from 'react';
import imageCompression from 'browser-image-compression';
import { Camera, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { z } from 'zod';
import { api } from '@/api/client';
import type { Selected } from '@/api/select';
import type { User } from '@/api/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { toMediaUrl } from '@/lib/storageUrl';

const AVATARS = 'avatars';
const AVATAR_MARKER = '/api/storage/avatars/';
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const UploadAnswer = z.object({ path: z.string().min(1) });

// Avatar keys are signed by the server and carry no user id; external (Google) URLs have none.
function ownAvatarPath(url: string | null): string | null {
  const at = url?.indexOf(AVATAR_MARKER) ?? -1;
  if (url === null || at === -1) return null;
  const path = url.slice(at + AVATAR_MARKER.length).split(/[?#]/)[0];
  return path && !path.split('/').includes('..') ? path : null;
}

async function compress(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const out = await imageCompression(file, {
      maxSizeMB: 0.5,
      maxWidthOrHeight: 512,
      // blob: workers break the CSP worker-src 'self'.
      useWebWorker: false,
      fileType: 'image/webp',
    });
    return new File([out], `${file.name.replace(/\.[^/.]+$/, '')}.webp`, { type: 'image/webp' });
  } catch {
    return file;
  }
}

async function uploadAvatar(file: File): Promise<Selected<string>> {
  const name = `${String(Math.random())}.${file.name.split('.').pop() ?? ''}`;
  if (file.size > MAX_AVATAR_BYTES) return { ok: false, error: 'Image size must be less than 2MB.' };
  const body = await compress(file);
  const bytes = await body.arrayBuffer();
  const res = await api.storage
    .from(AVATARS)
    .upload(name, bytes, { contentType: body.type || 'image/webp', upsert: true });
  if (res.error) return { ok: false, error: 'Error uploading avatar' };
  const uploaded = UploadAnswer.safeParse(res.data);
  if (!uploaded.success) return { ok: false, error: 'Upload response has no path' };
  return { ok: true, data: uploaded.data.path };
}

async function saveAvatar(userId: string, file: File): Promise<Selected<{ url: string; path: string }>> {
  const uploaded = await uploadAvatar(file);
  if (!uploaded.ok) return uploaded;
  const path = uploaded.data;
  const url = toMediaUrl(api.storage.from(AVATARS).getPublicUrl(path).data.publicUrl);
  // profiles.avatar_url wins on the next load, so it is written first and a failure stops here.
  const saved = await api
    .from('profiles')
    .update({ avatar_url: url, updated_at: new Date().toISOString() })
    .eq('id', userId);
  if (saved.error) {
    await api.storage.from(AVATARS).remove([path]);
    return { ok: false, error: 'Could not save the new avatar. Please try again.' };
  }
  const { error } = await api.auth.updateUser({ data: { avatar_url: url } });
  if (error) return { ok: false, error: 'Error uploading avatar' };
  return { ok: true, data: { url, path } };
}

async function changeAvatar(userId: string, file: File, currentUrl: string | null, onSaved: (url: string) => void) {
  const previous = ownAvatarPath(currentUrl);
  const saved = await saveAvatar(userId, file);
  if (!saved.ok) {
    toast.error(saved.error);
    return;
  }
  onSaved(saved.data.url);
  toast.success('Avatar updated successfully!');
  // A failed removal only leaves an orphan file behind, so its error is ignored.
  if (previous && previous !== saved.data.path) await api.storage.from(AVATARS).remove([previous]);
}

interface AvatarProps {
  user: User;
  url: string | null;
  initial: string;
  onSaved: (url: string) => void;
}

export function AvatarUpload({ user, url, initial, onSaved }: AvatarProps) {
  const [uploading, setUploading] = useState(false);
  const pick = (file: File | null) => {
    if (!file) {
      toast.error('You must select an image to upload.');
      return;
    }
    setUploading(true);
    changeAvatar(user.id, file, url, onSaved)
      .catch((e: unknown) => {
        toast.error(e instanceof Error ? e.message : 'Error uploading avatar');
      })
      .finally(() => {
        setUploading(false);
      });
  };
  return (
    <div className="flex flex-col items-center">
      <div className="relative group">
        <Avatar className="w-24 h-24 mb-4 border-2 border-primary/20 cursor-pointer">
          <AvatarImage src={url ?? ''} alt="Profile" />
          <AvatarFallback className="bg-primary/5 text-primary text-2xl">{initial}</AvatarFallback>
        </Avatar>
        <label
          htmlFor="avatar-upload"
          className="absolute bottom-4 right-0 bg-primary text-primary-foreground p-2.5 rounded-full cursor-pointer shadow-lg hover:bg-primary/90 transition-colors active:scale-95"
        >
          {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Camera className="h-5 w-5" />}
          <span className="sr-only">Upload avatar</span>
        </label>
        <input
          id="avatar-upload"
          type="file"
          accept="image/*"
          className="hidden"
          disabled={uploading}
          onChange={(e) => {
            pick(e.target.files?.[0] ?? null);
          }}
        />
      </div>
      <p className="text-xs text-muted-foreground text-center max-w-[120px]">Click icon to change avatar (Max 2MB)</p>
    </div>
  );
}
