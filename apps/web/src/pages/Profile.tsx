/**
 * @file User profile and account settings page.
 *
 * @route /app/profile
 * @access Protected — requires authentication.
 * @exports Profile — Default page component for managing display name, avatar, email, password, and account deletion.
 * @see src/hooks/useSupabaseAuth.ts for auth state and mutation helpers.
 * @see src/hooks/useSupabaseNotes.ts for note export functionality.
 */
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import { useSubscription } from '@/hooks/useSubscription';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { ArrowLeft, User, Mail, Lock, KeyRound, Download, Plug, UserPlus, Trophy, Camera, Loader2, Palette, MessageCircle, CreditCard, Activity } from 'lucide-react';
import { downloadBlob } from '@/lib/pake-utils';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { ThemeToggle } from '@/components/ThemeToggle';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import imageCompression from 'browser-image-compression';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

import { toast } from 'sonner';
import { useSupabaseNotes } from '@/hooks/useSupabaseNotes';
import { getFormattedDate } from '@/hooks/useNotes';
import { Helmet } from "react-helmet-async";
import { ReauthDialog } from '@/components/ReauthDialog';
import {
  displayNameSchema,
  phoneNumberSchema,
  emailSchema,
  passwordSchema,
  passwordChangeSchema,
  emailChangeSchema,
  validateField
} from '@/lib/validation';
import { PasswordStrengthIndicator } from '@/components/ui/password-strength-indicator';
import { FormFieldError } from '@/components/ui/form-field-error';
import { CharacterCount } from '@/components/ui/character-count';
import { functionErrorCode, getSupabaseFunctionError } from '@/utils/errorUtils';
import { toMediaUrl } from '@/lib/storageUrl';
import { clearAllLocalUserData } from '@/lib/offlineCleanup';
import { queryClient } from '@/lib/queryClient';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { ChangePassphraseDialog } from '@/components/e2ee/ChangePassphraseDialog';
import { useE2ee } from '@/hooks/useE2ee';

const AVATAR_STORAGE_MARKER = '/api/storage/avatars/';

/** Object path of an avatar this user uploaded, or null for external (Google) or foreign URLs. */
const ownAvatarPath = (url: string | null, userId: string | undefined): string | null => {
  if (!url || !userId) return null;
  const at = url.indexOf(AVATAR_STORAGE_MARKER);
  if (at === -1) return null;
  const path = url.slice(at + AVATAR_STORAGE_MARKER.length).split(/[?#]/)[0];
  if (!path.startsWith(`${userId}/`) || path.split('/').includes('..')) return null;
  return path;
};

interface ProfileData {
  display_name: string;
  phone_number: string;
}

/**
 * User profile and account settings page component.
 *
 * Allows the user to update their display name, avatar (with client-side
 * image compression), phone number, email address, and password. Also
 * provides a JSON export of all notes and a destructive account deletion
 * flow protected by a re-authentication dialog.
 *
 * @route /app/profile
 * @returns The Profile page UI.
 */
const Profile = () => {
  const { user, isLoading: authLoading } = useSupabaseAuth();
  useSubscription();
  const navigate = useNavigate();
  const { notes, getAllNotesForExport } = useSupabaseNotes();
  const { status: e2eeStatus } = useE2ee();
  const [showPassphraseDialog, setShowPassphraseDialog] = useState(false);
  const [profileData, setProfileData] = useState<ProfileData>({
    display_name: '',
    phone_number: ''
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [passwordData, setPasswordData] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [emailData, setEmailData] = useState({
    newEmail: '',
    password: ''
  });

  // Validation state
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [emailErrors, setEmailErrors] = useState<Record<string, string>>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  // Invite user state
  const [inviteEmail, setInviteEmail] = useState('');
  const [isInviting, setIsInviting] = useState(false);

  // Delete account state
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');
  // Set when the server answers that this account has no password and needs the typed email.
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);
  // The server repeats this check against the stored profile email.
  const deleteEmailMatches =
    !!user?.email && deleteConfirmEmail.trim().toLowerCase() === user.email.trim().toLowerCase();

  // Reauthentication state
  const [showReauthDialog, setShowReauthDialog] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [reauthActionLabel, setReauthActionLabel] = useState('');

  const fetchProfile = useCallback(async () => {
    if (!user?.id) return;

    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('display_name, phone_number, avatar_url')
        .eq('id', user.id)
        .single();

      if (error && error.code !== 'PGRST116') {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", '[Profile] Error fetching profile:', error);
        }
        return;
      }

      if (data) {
        setProfileData({
          display_name: data.display_name || '',
          phone_number: data.phone_number || ''
        });

        // Avatar priority:
        // 1. Custom upload saved in profiles.avatar_url (highest priority)
        // 2. Google avatar from user_metadata.avatar_url
        // 3. Google avatar from user_metadata.picture
        // 4. Fallback to initials (handled by AvatarFallback component)
        if (data.avatar_url) {
          setAvatarUrl(data.avatar_url);
        } else if (user.user_metadata?.avatar_url) {
          setAvatarUrl(user.user_metadata.avatar_url);
        } else if (user.user_metadata?.picture) {
          setAvatarUrl(user.user_metadata.picture);
        }
      } else {
        // No profile row yet — still try Google metadata
        if (user.user_metadata?.avatar_url) {
          setAvatarUrl(user.user_metadata.avatar_url);
        } else if (user.user_metadata?.picture) {
          setAvatarUrl(user.user_metadata.picture);
        }
      }
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", '[Profile] Error fetching profile:', error);
      }
    }
  }, [user]);

  useEffect(() => {
    if (!user && !authLoading) {
      navigate('/auth');
      return;
    }

    if (user) {
      fetchProfile();
    }
  }, [user, authLoading, navigate, fetchProfile]);

  // Profile field handlers
  const handleProfileChange = (field: keyof ProfileData, value: string) => {
    const trimmedValue = field === 'display_name' ? value.trimStart() : value;
    setProfileData(prev => ({ ...prev, [field]: trimmedValue }));

    // Clear error when user starts typing
    if (profileErrors[field]) {
      setProfileErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleProfileBlur = (field: keyof ProfileData) => {
    setTouched(prev => ({ ...prev, [field]: true }));

    const value = profileData[field].trim();
    let error: string | null = null;

    if (value) {
      if (field === 'display_name') {
        error = validateField(displayNameSchema, value);
      } else if (field === 'phone_number') {
        error = validateField(phoneNumberSchema, value);
      }
    }

    if (error) {
      setProfileErrors(prev => ({ ...prev, [field]: error }));
    }
  };

  const validateProfileForm = (): boolean => {
    const errors: Record<string, string> = {};

    if (profileData.display_name.trim()) {
      const nameError = validateField(displayNameSchema, profileData.display_name.trim());
      if (nameError) errors.display_name = nameError;
    }

    if (profileData.phone_number.trim()) {
      const phoneError = validateField(phoneNumberSchema, profileData.phone_number.trim());
      if (phoneError) errors.phone_number = phoneError;
    }

    setProfileErrors(errors);

    if (Object.keys(errors).length > 0) {
      toast.error(Object.values(errors)[0]);
      return false;
    }

    return true;
  };

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    try {
      setUploadingAvatar(true);

      if (!event.target.files || event.target.files.length === 0) {
        throw new Error('You must select an image to upload.');
      }

      const file = event.target.files[0];
      const fileExt = file.name.split('.').pop();
      const fileName = `${Math.random()}.${fileExt}`;
      const filePath = `${user?.id}/${fileName}`;

      // Limit file size to 2MB as requested
      if (file.size > 2 * 1024 * 1024) {
        throw new Error('Image size must be less than 2MB.');
      }

      // Compress the image before upload
      let fileToUpload = file;
      if (file.type.startsWith('image/')) {
        try {
          const options = {
            maxSizeMB: 0.5, // 500KB for avatars
            maxWidthOrHeight: 512,
            // NOTE: useWebWorker:false — blob: Workers violate CSP worker-src 'self'
            useWebWorker: false,
            fileType: 'image/webp' as const,
          };
          const compressedFile = await imageCompression(file, options);
          fileToUpload = new File([compressedFile], file.name.replace(/\.[^/.]+$/, "") + ".webp", {
            type: "image/webp",
          });
        } catch (error) {
          if (import.meta.env.DEV) console.log("Avatar compression error", error);
        }
      }

      // Upload file to Supabase Storage as raw binary
      const arrayBuffer = await fileToUpload.arrayBuffer();
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, arrayBuffer, {
          contentType: fileToUpload.type || 'image/webp',
          upsert: true,
        });

      if (uploadError) {
        if (import.meta.env.DEV) {
          console.log('[Profile] Avatar upload error:', uploadError);
        }
        throw uploadError;
      }

      // Get public URL and remap to CDN domain
      const { data: { publicUrl: rawUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      const publicUrl = toMediaUrl(rawUrl);
      const previousPath = ownAvatarPath(avatarUrl, user?.id);

      // profiles.avatar_url wins on the next load, so it is written first and a failure stops here.
      const { error: profileError } = user?.id
        ? await supabase
            .from('profiles')
            .update({
              avatar_url: publicUrl,
              updated_at: new Date().toISOString()
            })
            .eq('id', user.id)
        : { error: null };

      if (profileError) {
        if (import.meta.env.DEV) {
          console.log("[ERROR]", '[Profile] Error saving avatar to profiles:', profileError);
        }
        await supabase.storage.from('avatars').remove([filePath]);
        toast.error('Could not save the new avatar. Please try again.');
        return;
      }

      // Update user metadata
      const { error: updateError } = await supabase.auth.updateUser({
        data: { avatar_url: publicUrl }
      });

      if (updateError) throw updateError;

      setAvatarUrl(publicUrl);
      toast.success('Avatar updated successfully!');

      if (previousPath && previousPath !== filePath) {
        const { error: removeError } = await supabase.storage.from('avatars').remove([previousPath]);
        if (removeError && import.meta.env.DEV) {
          console.log("[ERROR]", '[Profile] Error removing previous avatar:', removeError);
        }
      }
    } catch (error: unknown) {
      if (error instanceof Error) {
        toast.error(error.message);
      } else {
        toast.error('Error uploading avatar');
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileUpdate = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateProfileForm()) {
      return;
    }

    if (!user?.id) return;

    setIsLoading(true);

    try {
      const { error } = await supabase
        .from('profiles')
        .update({
          display_name: profileData.display_name.trim(),
          phone_number: profileData.phone_number.trim(),
          updated_at: new Date().toISOString()
        })
        .eq('id', user.id);

      if (error) throw error;

      toast.success('Profile updated successfully');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      toast.error('Failed to update profile: ' + msg);
    } finally {
      setIsLoading(false);
    }
  };

  // Password field handlers
  const handlePasswordFieldChange = (field: string, value: string) => {
    setPasswordData(prev => ({ ...prev, [field]: value }));

    if (passwordErrors[field]) {
      setPasswordErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handlePasswordBlur = (field: string) => {
    setTouched(prev => ({ ...prev, [`password_${field}`]: true }));

    let error: string | null = null;

    if (field === 'newPassword' && passwordData.newPassword) {
      error = validateField(passwordSchema, passwordData.newPassword);
    } else if (field === 'confirmPassword' && passwordData.confirmPassword) {
      if (passwordData.newPassword !== passwordData.confirmPassword) {
        error = "Passwords don't match";
      }
    }

    if (error) {
      setPasswordErrors(prev => ({ ...prev, [field]: error }));
    }
  };

  const validatePasswordForm = (): boolean => {
    const result = passwordChangeSchema.safeParse(passwordData);

    if (!result.success) {
      const errors: Record<string, string> = {};
      result.error.issues.forEach((err) => {
        const path = err.path[0] as string;
        if (!errors[path]) {
          errors[path] = err.message;
        }
      });
      setPasswordErrors(errors);
      toast.error(result.error.issues[0].message);
      return false;
    }

    setPasswordErrors({});
    return true;
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validatePasswordForm()) {
      return;
    }

    setIsLoading(true);

    try {
      // First verify current password by attempting to sign in
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: user?.email || '',
        password: passwordData.currentPassword
      });

      if (signInError) {
        toast.error('Current password is incorrect');
        setIsLoading(false);
        return;
      }

      // Current password verified, now update to new password
      const { error } = await supabase.auth.updateUser({
        password: passwordData.newPassword
      });

      if (error) throw error;

      toast.success('Password updated successfully');
      setPasswordData({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
      });
      setPasswordErrors({});
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      toast.error('Failed to update password: ' + msg);
    } finally {
      setIsLoading(false);
    }
  };

  // Email field handlers
  const handleEmailFieldChange = (field: string, value: string) => {
    const trimmedValue = field === 'newEmail' ? value.trimStart() : value;
    setEmailData(prev => ({ ...prev, [field]: trimmedValue }));

    if (emailErrors[field]) {
      setEmailErrors(prev => ({ ...prev, [field]: '' }));
    }
  };

  const handleEmailBlur = (field: string) => {
    setTouched(prev => ({ ...prev, [`email_${field}`]: true }));

    if (field === 'newEmail' && emailData.newEmail) {
      const error = validateField(emailSchema, emailData.newEmail.trim());
      if (error) {
        setEmailErrors(prev => ({ ...prev, newEmail: error }));
      }
    }
  };

  const validateEmailForm = (): boolean => {
    const result = emailChangeSchema.safeParse(emailData);

    if (!result.success) {
      const errors: Record<string, string> = {};
      result.error.issues.forEach((err) => {
        const path = err.path[0] as string;
        if (!errors[path]) {
          errors[path] = err.message;
        }
      });
      setEmailErrors(errors);
      toast.error(result.error.issues[0].message);
      return false;
    }

    setEmailErrors({});
    return true;
  };

  const handleEmailChange = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateEmailForm()) {
      return;
    }

    // Require reauthentication before email change
    setReauthActionLabel('Ubah Email');
    setPendingAction(() => async () => {
      setIsLoading(true);

      try {
        const { error } = await supabase.auth.updateUser({
          email: emailData.newEmail.trim()
        });

        if (error) throw error;

        toast.success('Email update initiated. Please check your new email for confirmation.');
        setEmailData({
          newEmail: '',
          password: ''
        });
        setEmailErrors({});
      } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : String(error);
        toast.error('Failed to update email: ' + msg);
      } finally {
        setIsLoading(false);
      }
    });
    setShowReauthDialog(true);
  };

  const handleForgotPassword = async () => {
    if (!user?.email) {
      toast.error('No email address found');
      return;
    }

    setIsLoading(true);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(user.email);

      if (error) throw error;

      toast.success('Password reset email sent');
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      toast.error('Failed to send reset email: ' + msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleInviteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedEmail = inviteEmail.trim();

    if (!trimmedEmail) {
      toast.error('Masukkan email yang ingin diundang');
      return;
    }

    setIsInviting(true);

    try {
      const { data: { session } } = await supabase.auth.getSession();

      if (!session) {
        toast.error('Session expired. Please re-login.');
        return;
      }

      const { data, error } = await supabase.functions.invoke('invite-user', {
        body: { email: trimmedEmail }
      });

      if (error) {
        if (import.meta.env.DEV) {
           
          console.log("[ERROR]", '[Profile] Invite user function error:', error);
        }

        const errorMessage = await getSupabaseFunctionError(error, 'Gagal mengirim undangan');
        throw new Error(errorMessage);
      }

      if (data?.error) {
        throw new Error(data.error);
      } else {
        toast.success(data?.message || `Undangan berhasil dikirim ke ${trimmedEmail}`);
        setInviteEmail('');
      }
    } catch (error: unknown) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", '[Profile] Invite user error:', error);
      }
      const msg = error instanceof Error ? error.message : 'Gagal mengirim undangan';
      toast.error(msg);
    } finally {
      setIsInviting(false);
    }
  };

  const handleBackupNotes = async () => {
    setIsBackingUp(true);

    try {
      if (import.meta.env.DEV) console.log('[Backup] Fetching all notes from database...');
      toast.info('Fetching all notes for complete backup...');

      // Get ALL notes directly from database - no state dependency!
      const allNotes = await getAllNotesForExport();

      if (!allNotes || allNotes.length === 0) {
        toast.error('No notes available to backup');
        setIsBackingUp(false);
        return;
      }

      if (import.meta.env.DEV) console.log('[Backup] Successfully fetched all notes:', allNotes.length);

      const activeNotes = allNotes.filter(note => !note.archived);

      if (activeNotes.length === 0) {
        toast.error('No active notes to backup');
        setIsBackingUp(false);
        return;
      }

      let backupContent = '='.repeat(60) + '\n';
      backupContent += '           SATSET NOTES BACKUP\n';
      backupContent += '='.repeat(60) + '\n\n';
      backupContent += `Backup Date: ${getFormattedDate(Date.now())}\n`;
      backupContent += `Total Notes: ${activeNotes.length}\n`;
      backupContent += '='.repeat(60) + '\n\n';

      activeNotes.forEach((note, index) => {
        backupContent += `\n${'─'.repeat(60)}\n`;
        backupContent += `NOTE ${index + 1} of ${activeNotes.length}\n`;
        backupContent += `${'─'.repeat(60)}\n\n`;

        backupContent += `Title: ${note.title || 'Untitled Note'}\n\n`;

        if (note.labels && note.labels.length > 0) {
          backupContent += `Labels: ${note.labels.join(', ')}\n\n`;
        }

        backupContent += `Created: ${getFormattedDate(note.timestamp)}\n\n`;

        backupContent += `Content:\n`;
        backupContent += `${'-'.repeat(40)}\n`;
        backupContent += `${note.content || '(Empty note)'}\n`;
        backupContent += `${'-'.repeat(40)}\n`;
      });

      backupContent += `\n\n${'='.repeat(60)}\n`;
      backupContent += '           END OF BACKUP\n';
      backupContent += `${'='.repeat(60)}\n`;

      const blob = new Blob([backupContent], { type: 'text/plain;charset=utf-8' });
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
      const filename = `satset_notes_backup_${timestamp}.txt`;
      downloadBlob(blob, filename);

      toast.success(`Successfully backed up ${activeNotes.length} notes`);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      toast.error('Failed to create backup: ' + msg);
    } finally {
      setIsBackingUp(false);
    }
  };

  const handleDeleteAccount = async () => {
    setIsDeleting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        toast.error('Session expired. Please re-login.');
        return;
      }

      const { data, error } = await supabase.functions.invoke('delete-account', {
        body: needsEmailConfirm ? { confirmEmail: deleteConfirmEmail.trim() } : {},
      });

      // The client cannot tell whether the account has a password, so the server decides:
      // a password account re-enters it, a Google-only account types its email.
      const code = functionErrorCode(error);
      if (code === 'reauth_required') {
        setIsDeleting(false);
        setShowDeleteDialog(false);
        setReauthActionLabel('Hapus Akun');
        setPendingAction(() => () => {
          void handleDeleteAccount();
        });
        setShowReauthDialog(true);
        return;
      }
      if (code === 'confirm_email_mismatch' || code === 'confirm_email_required') {
        setIsDeleting(false);
        if (needsEmailConfirm) toast.error('The email does not match your account.');
        setNeedsEmailConfirm(true);
        return;
      }

      if (error) {
        const errorMessage = await getSupabaseFunctionError(error, 'Failed to delete account');
        throw new Error(errorMessage);
      }

      if (data?.error) {
        throw new Error(data.error);
      }

      toast.success('Your account and all associated data have been permanently deleted.');

      // The account no longer exists, so there is nothing left to push.
      if (user?.id) {
        await clearAllLocalUserData(user.id, queryClient);
      }

      // Attempt to sign out locally
      await supabase.auth.signOut();
      navigate('/auth');

    } catch (error: unknown) {
      if (import.meta.env.DEV) {
        console.log('[ERROR]', '[Profile] Delete account error:', error);
      }
      const msg = error instanceof Error ? error.message : 'Failed to delete account';
      toast.error(msg);
      setIsDeleting(false);
      setShowDeleteDialog(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <span className="text-lg">Loading...</span>
      </div>
    );
  }

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/profile`;
  const title = "Profile Settings - Satset Note-taking";
  const description = "Kelola pengaturan akun Satset Note-taking Anda: update profil, ubah password, backup catatan, dan lainnya.";
  const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />
        <meta name="robots" content="noindex, nofollow" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:image" content={imageUrl} />
        <meta property="og:locale" content="id_ID" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={pageUrl} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={imageUrl} />
        <meta name="twitter:creator" content="@belajarcarabelajar" />
      </Helmet>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="container mx-auto px-4 py-8 landscape:py-4">
          <div className="max-w-2xl mx-auto">
            <div className="flex items-center gap-4 mb-8 landscape:mb-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={() => navigate('/app')}
                className="h-10 w-10"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div>
                <h1 className="text-3xl font-bold">Profile Settings</h1>
                <p className="text-gray-600 dark:text-gray-400">
                  Manage your account settings and preferences
                </p>
              </div>
            </div>

            {/* Quick Navigation — Sticky on mobile */}
            <div className="sticky top-0 z-10 bg-gray-50/95 dark:bg-gray-900/95 backdrop-blur-xs -mx-4 px-4 sm:static sm:bg-transparent sm:backdrop-blur-none sm:px-0 mb-4">
              <div className="relative">
                <nav className="flex gap-2 overflow-x-auto pb-2 pt-3 scrollbar-none">
                  {[
                    { label: 'Profil', id: 'profile-info' },
                    { label: 'Penggunaan', id: 'usage-limits' },
                    { label: 'Email', id: 'email-settings' },
                    { label: 'Password', id: 'password-settings' },
                    { label: 'Backup', id: 'backup-notes' },
                    { label: 'Tema', id: 'theme-settings' },
                    { label: 'Integrasi', id: 'integrations' },
                    { label: 'Undangan', id: 'invite-user' },
                    { label: 'Billing', id: 'billing-subscription' },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth' })}
                      className="shrink-0 text-xs px-3 py-1.5 rounded-full border bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors whitespace-nowrap"
                    >
                      {item.label}
                    </button>
                  ))}
                  {/* Spacing element to ensure last item is visible with padding */}
                  <div className="w-4 shrink-0 sm:hidden"></div>
                </nav>
                {/* Scroll hint gradient */}
                <div className="absolute right-0 top-0 bottom-2 w-12 bg-linear-to-l from-gray-50 dark:from-gray-900 to-transparent pointer-events-none sm:hidden"></div>
              </div>
            </div>

            <div className="space-y-6">
              {/* ============================================ */}
              {/* ACCOUNT ESSENTIALS (Primary settings)        */}
              {/* ============================================ */}

              {/* Profile Information */}
              <Card id="profile-info">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <User className="h-5 w-5" />
                    Profile Information
                  </CardTitle>
                  <CardDescription>
                    Update your personal information
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-6 md:gap-8 items-start">
                    {/* Avatar — Left on desktop, Top on mobile */}
                    <div className="flex flex-col items-center">
                      <div className="relative group">
                        <Avatar className="w-24 h-24 mb-4 border-2 border-primary/20 cursor-pointer">
                          <AvatarImage src={avatarUrl || ''} alt="Profile" />
                          <AvatarFallback className="bg-primary/5 text-primary text-2xl">
                            {profileData.display_name?.charAt(0)?.toUpperCase() || user?.email?.charAt(0)?.toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <label
                          htmlFor="avatar-upload"
                          className="absolute bottom-4 right-0 bg-primary text-primary-foreground p-2.5 rounded-full cursor-pointer shadow-lg hover:bg-primary/90 transition-colors active:scale-95"
                        >
                          {uploadingAvatar ? (
                            <Loader2 className="h-5 w-5 animate-spin" />
                          ) : (
                            <Camera className="h-5 w-5" />
                          )}
                          <span className="sr-only">Upload avatar</span>
                        </label>
                        <input
                          id="avatar-upload"
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={handleAvatarUpload}
                          disabled={uploadingAvatar}
                        />
                      </div>
                      <p className="text-xs text-muted-foreground text-center max-w-[120px]">
                        Click icon to change avatar (Max 2MB)
                      </p>
                    </div>

                    {/* Form — Right on desktop, Bottom on mobile */}
                    <form onSubmit={handleProfileUpdate} className="space-y-4">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="display_name">Display Name</Label>
                          <CharacterCount current={profileData.display_name.length} max={50} />
                        </div>
                        <Input
                          id="display_name"
                          value={profileData.display_name}
                          onChange={(e) => handleProfileChange('display_name', e.target.value)}
                          onBlur={() => handleProfileBlur('display_name')}
                          placeholder="Enter your display name (2-50 characters)"
                          className={profileErrors.display_name && touched.display_name ? 'border-destructive' : ''}
                        />
                        {touched.display_name && <FormFieldError error={profileErrors.display_name} />}
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="phone_number">Phone Number</Label>
                        <Input
                          id="phone_number"
                          value={profileData.phone_number}
                          onChange={(e) => handleProfileChange('phone_number', e.target.value)}
                          onBlur={() => handleProfileBlur('phone_number')}
                          placeholder="+62 or 08xxxxxxxxxx"
                          className={profileErrors.phone_number && touched.phone_number ? 'border-destructive' : ''}
                        />
                        {touched.phone_number && <FormFieldError error={profileErrors.phone_number} />}
                      </div>
                      <Button type="submit" disabled={isLoading}>
                        {isLoading ? 'Updating...' : 'Update Profile'}
                      </Button>
                    </form>
                  </div>
                </CardContent>
              </Card>

              {/* Usage & Limits Quick Link */}
              <Card id="usage-limits">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Activity className="h-5 w-5" />
                    Penggunaan & Limit
                  </CardTitle>
                  <CardDescription>
                    Lacak penggunaan fitur dan kuota paket Anda saat ini
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <p className="text-sm text-muted-foreground">
                      Pantau pemakaian generasi AI, transkripsi suara, dan sisa limit langganan Anda.
                    </p>
                    <Button onClick={() => navigate('/app/usage')} variant="outline" className="w-full sm:w-auto flex items-center gap-2">
                      <Activity className="w-4 h-4" /> Buka Halaman Penggunaan
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* ============================================ */}
              {/* ACCORDION SECTIONS (Secondary settings)      */}
              {/* All sections expanded by default             */}
              {/* ============================================ */}

              <Accordion type="multiple" defaultValue={["email-settings", "password-settings", "encryption-settings", "backup-notes", "leaderboard", "forum", "theme-settings", "integrations", "invite-user", "billing-subscription"]} className="w-full space-y-4">

                {/* Email Settings */}
                <AccordionItem value="email-settings" className="border rounded-lg px-4 bg-card">
                  <AccordionTrigger className="hover:no-underline py-4">
                    <div className="flex items-center gap-2">
                      <Mail className="h-5 w-5" />
                      <div className="text-left">
                        <div className="font-semibold">Email Settings</div>
                        <div className="text-xs text-muted-foreground font-normal">Current: {user?.email}</div>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 pt-1">
                    <div id="email-settings">
                      <form onSubmit={handleEmailChange} className="space-y-4">
                        <div className="space-y-1">
                          <Label htmlFor="new_email">New Email Address</Label>
                          <Input
                            id="new_email"
                            type="email"
                            value={emailData.newEmail}
                            onChange={(e) => handleEmailFieldChange('newEmail', e.target.value)}
                            onBlur={() => handleEmailBlur('newEmail')}
                            placeholder="Enter new email address"
                            className={emailErrors.newEmail && touched.email_newEmail ? 'border-destructive' : ''}
                            required
                          />
                          {touched.email_newEmail && <FormFieldError error={emailErrors.newEmail} />}
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="email_password">Current Password</Label>
                          <Input
                            id="email_password"
                            type="password"
                            value={emailData.password}
                            onChange={(e) => handleEmailFieldChange('password', e.target.value)}
                            placeholder="Enter current password"
                            className={emailErrors.password ? 'border-destructive' : ''}
                            required
                          />
                          <FormFieldError error={emailErrors.password} />
                        </div>
                        <Button type="submit" disabled={isLoading}>
                          {isLoading ? 'Updating...' : 'Update Email'}
                        </Button>
                      </form>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* Password Settings */}
                <AccordionItem value="password-settings" className="border rounded-lg px-4 bg-card">
                  <AccordionTrigger className="hover:no-underline py-4">
                    <div className="flex items-center gap-2">
                      <Lock className="h-5 w-5" />
                      <div className="text-left">
                        <div className="font-semibold">Password Settings</div>
                        <div className="text-xs text-muted-foreground font-normal">Change your account password</div>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 pt-1">
                    <div id="password-settings">
                      <form onSubmit={handlePasswordChange} className="space-y-4">
                        <div className="space-y-1">
                          <Label htmlFor="current_password">Current Password</Label>
                          <Input
                            id="current_password"
                            type="password"
                            value={passwordData.currentPassword}
                            onChange={(e) => handlePasswordFieldChange('currentPassword', e.target.value)}
                            placeholder="Enter current password"
                            className={passwordErrors.currentPassword ? 'border-destructive' : ''}
                            required
                          />
                          <FormFieldError error={passwordErrors.currentPassword} />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="new_password">New Password</Label>
                          <Input
                            id="new_password"
                            type="password"
                            value={passwordData.newPassword}
                            onChange={(e) => handlePasswordFieldChange('newPassword', e.target.value)}
                            onBlur={() => handlePasswordBlur('newPassword')}
                            placeholder="Min 8 chars, uppercase, lowercase, number"
                            className={passwordErrors.newPassword && touched.password_newPassword ? 'border-destructive' : ''}
                            required
                          />
                          {touched.password_newPassword && <FormFieldError error={passwordErrors.newPassword} />}
                          {passwordData.newPassword && (
                            <PasswordStrengthIndicator password={passwordData.newPassword} />
                          )}
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="confirm_password">Confirm New Password</Label>
                          <Input
                            id="confirm_password"
                            type="password"
                            value={passwordData.confirmPassword}
                            onChange={(e) => handlePasswordFieldChange('confirmPassword', e.target.value)}
                            onBlur={() => handlePasswordBlur('confirmPassword')}
                            placeholder="Confirm new password"
                            className={passwordErrors.confirmPassword && touched.password_confirmPassword ? 'border-destructive' : ''}
                            required
                          />
                          {touched.password_confirmPassword && <FormFieldError error={passwordErrors.confirmPassword} />}
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <Button type="submit" className="w-full sm:w-auto" disabled={isLoading}>
                            {isLoading ? 'Updating...' : 'Change Password'}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            className="w-full sm:w-auto"
                            onClick={handleForgotPassword}
                            disabled={isLoading}
                          >
                            Send Reset Email
                          </Button>
                        </div>
                      </form>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* Note encryption passphrase, only once the key is unlocked */}
                {e2eeStatus === 'ready' && (
                  <AccordionItem value="encryption-settings" className="border rounded-lg px-4 bg-card">
                    <AccordionTrigger className="hover:no-underline py-4">
                      <div className="flex items-center gap-2">
                        <KeyRound className="h-5 w-5" />
                        <div className="text-left">
                          <div className="font-semibold">Enkripsi catatan</div>
                          <div className="text-xs text-muted-foreground font-normal">Passphrase enkripsi terpisah dari password login</div>
                        </div>
                      </div>
                    </AccordionTrigger>
                    <AccordionContent className="pb-4 pt-1">
                      <div id="encryption-settings">
                        <Button type="button" variant="outline" onClick={() => setShowPassphraseDialog(true)}>
                          Ganti passphrase enkripsi
                        </Button>
                      </div>
                    </AccordionContent>
                  </AccordionItem>
                )}

                {/* Backup Notes */}
                <AccordionItem value="backup-notes" className="border rounded-lg px-4 bg-linear-to-r from-blue-50 to-cyan-50 dark:from-blue-950/30 dark:to-cyan-950/30 border-blue-200 dark:border-blue-800">
                  <AccordionTrigger className="hover:no-underline py-4">
                    <div className="flex items-center gap-2">
                      <Download className="h-5 w-5 text-blue-600" />
                      <div className="text-left">
                        <div className="font-semibold">Backup Notes</div>
                        <div className="text-xs text-muted-foreground font-normal">Download all notes</div>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 pt-1">
                    <div id="backup-notes" className="space-y-4">
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Export all your active notes to a plain text file. The backup includes note titles, content, labels, and creation dates.
                      </p>
                      <Button
                        type="button"
                        onClick={handleBackupNotes}
                        disabled={isBackingUp || !notes || notes.length === 0}
                      >
                        {isBackingUp ? 'Creating Backup...' : 'Download Backup'}
                      </Button>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* Leaderboard */}
                <AccordionItem value="leaderboard" className="border rounded-lg px-4 bg-linear-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border-amber-200 dark:border-amber-800">
                  <AccordionTrigger className="hover:no-underline py-4">
                    <div className="flex items-center gap-2">
                      <Trophy className="h-5 w-5 text-amber-600" />
                      <div className="text-left">
                        <div className="font-semibold">Leaderboard</div>
                        <div className="text-xs text-muted-foreground font-normal">Rankings & Achievements</div>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 pt-1">
                    <div className="space-y-4">
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Lihat ranking kamu di antara penulis Satset lainnya, kumpulkan achievement badges, dan selesaikan tantangan mingguan untuk mendapatkan XP.
                      </p>
                      <Button
                        type="button"
                        onClick={() => navigate('/app/leaderboard')}
                        className="bg-amber-600 hover:bg-amber-700 text-white"
                      >
                        <Trophy className="h-4 w-4 mr-2" />
                        Buka Leaderboard
                      </Button>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* Forum Komunitas */}
                <AccordionItem value="forum" className="border rounded-lg px-4 bg-linear-to-r from-blue-50 to-cyan-50 dark:from-blue-950/30 dark:to-cyan-950/30 border-blue-200 dark:border-blue-800">
                  <AccordionTrigger className="hover:no-underline py-4">
                    <div className="flex items-center gap-2">
                      <MessageCircle className="h-5 w-5 text-blue-600" />
                      <div className="text-left">
                        <div className="font-semibold">Forum Komunitas</div>
                        <div className="text-xs text-muted-foreground font-normal">Diskusi & Tanya Jawab</div>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 pt-1">
                    <div className="space-y-4">
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Bergabung dengan komunitas Satset untuk diskusi, tanya jawab, dan berbagi ide tentang produktivitas dan note-taking.
                      </p>
                      <Button
                        type="button"
                        onClick={() => navigate('/app/community/forum')}
                        className="bg-blue-600 hover:bg-blue-700 text-white"
                      >
                        <MessageCircle className="h-4 w-4 mr-2" />
                        Buka Forum
                      </Button>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* Theme Settings */}
                <AccordionItem value="theme-settings" className="border rounded-lg px-4 bg-linear-to-r from-indigo-50 to-violet-50 dark:from-indigo-950/30 dark:to-violet-950/30 border-indigo-200 dark:border-indigo-800">
                  <AccordionTrigger className="hover:no-underline py-4">
                    <div className="flex items-center gap-2">
                      <Palette className="h-5 w-5 text-indigo-600" />
                      <div className="text-left">
                        <div className="font-semibold">Tema Tampilan</div>
                        <div className="text-xs text-muted-foreground font-normal">Dark / Light Mode</div>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 pt-1">
                    <div id="theme-settings" className="space-y-4">
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Pilih antara mode terang, gelap, atau ikuti pengaturan sistem operasi kamu secara otomatis.
                      </p>
                      <ThemeToggle />
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* External Integrations */}
                <AccordionItem value="integrations" className="border rounded-lg px-4 bg-card border-violet-200 dark:border-violet-800">
                  <AccordionTrigger className="hover:no-underline py-4">
                    <div className="flex items-center gap-2">
                      <Plug className="h-5 w-5 text-violet-600" />
                      <div className="text-left">
                        <div className="font-semibold">External Integrations</div>
                        <div className="text-xs text-muted-foreground font-normal">Obsidian, Telegram & API</div>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 pt-1">
                    <div id="integrations" className="space-y-4">
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Sinkronkan catatan ke Obsidian, kirim catatan via Telegram, atau hubungkan alat eksternal menggunakan API keys. Diperlukan paket Pro atau Team.
                      </p>
                      <Button
                        type="button"
                        onClick={() => navigate('/app/integrations')}
                        variant="outline"
                        className="border-violet-300 text-violet-700 hover:bg-violet-50 dark:border-violet-700 dark:text-violet-300 dark:hover:bg-violet-950"
                      >
                        <Plug className="h-4 w-4 mr-2" />
                        Manage Integrations
                      </Button>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* Invite User */}
                <AccordionItem value="invite-user" className="border rounded-lg px-4 bg-card border-green-200 dark:border-green-800">
                  <AccordionTrigger className="hover:no-underline py-4">
                    <div className="flex items-center gap-2">
                      <UserPlus className="h-5 w-5 text-green-600" />
                      <div className="text-left">
                        <div className="font-semibold">Undang Pengguna</div>
                        <div className="text-xs text-muted-foreground font-normal">Kirim undangan teman</div>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 pt-1">
                    <div id="invite-user">
                      <form onSubmit={handleInviteUser} className="space-y-4">
                        <p className="text-sm text-gray-600 dark:text-gray-400">
                          Masukkan email teman Anda. Mereka akan menerima email undangan untuk membuat akun.
                        </p>
                        <div className="space-y-1">
                          <Label htmlFor="invite_email">Email Teman</Label>
                          <Input
                            id="invite_email"
                            type="email"
                            value={inviteEmail}
                            onChange={(e) => setInviteEmail(e.target.value.trimStart())}
                            placeholder="teman@email.com"
                            required
                          />
                        </div>
                        <Button
                          type="submit"
                          disabled={isInviting}
                          className="bg-green-600 hover:bg-green-700 text-white"
                        >
                          <UserPlus className="h-4 w-4 mr-2" />
                          {isInviting ? 'Mengirim...' : 'Kirim Undangan'}
                        </Button>
                      </form>
                    </div>
                  </AccordionContent>
                </AccordionItem>

                {/* Billing & Subscription */}
                <AccordionItem value="billing-subscription" className="border rounded-lg px-4 bg-linear-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border-emerald-200 dark:border-emerald-800">
                  <AccordionTrigger className="hover:no-underline py-4">
                    <div className="flex items-center gap-2">
                      <CreditCard className="h-5 w-5 text-emerald-600" />
                      <div className="text-left">
                        <div className="font-semibold">Billing & Subscription</div>
                        <div className="text-xs text-muted-foreground font-normal">Manage plan & payment</div>
                      </div>
                    </div>
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 pt-1">
                    <div id="billing-subscription" className="space-y-4">
                      <p className="text-sm text-gray-600 dark:text-gray-400">
                        Kelola paket langganan, status pembayaran, dan detail billing akun Anda.
                      </p>
                      <Button
                        type="button"
                        onClick={() => navigate('/app/billing')}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white"
                      >
                        <CreditCard className="h-4 w-4 mr-2" />
                        Buka Billing
                      </Button>
                    </div>
                  </AccordionContent>
                </AccordionItem>

              </Accordion>


              {/* ============================================ */}
              {/* DANGER ZONE (Delete Account)                 */}
              {/* ============================================ */}

              <Card className="border-destructive/20 bg-destructive/5" id="delete-settings">
                <CardHeader>
                  <CardTitle className="text-destructive flex items-center gap-2">
                    Danger Zone
                  </CardTitle>
                  <CardDescription>
                    Permanent actions that cannot be undone.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="font-medium text-destructive">Delete Account</h4>
                      <p className="text-sm text-muted-foreground">
                        Permanently delete your account and all associated data, including notes, labels, and settings. This action cannot be undone.
                      </p>
                    </div>
                    <Button
                      variant="destructive"
                      onClick={() => setShowDeleteDialog(true)}
                      className="shrink-0"
                    >
                      Delete My Account
                    </Button>
                  </div>
                </CardContent>
              </Card>

            </div>
          </div>
        </div>
      </div>

      {/* Reauthentication Dialog */}
      <ReauthDialog
        open={showReauthDialog}
        onOpenChange={setShowReauthDialog}
        userEmail={user?.email || ''}
        actionLabel={reauthActionLabel}
        description={`Please enter your password to confirm you want to ${reauthActionLabel.toLowerCase()}.`}
        onSuccess={() => {
          if (pendingAction) {
            pendingAction();
            setPendingAction(null);
          }
        }}
      />

      <Dialog open={showPassphraseDialog} onOpenChange={setShowPassphraseDialog}>
        <DialogContent aria-describedby={undefined}>
          {/* ChangePassphraseDialog renders its own visible heading */}
          <DialogTitle className="sr-only">Ganti passphrase enkripsi</DialogTitle>
          <ChangePassphraseDialog
            onDone={() => {
              setShowPassphraseDialog(false);
              toast.success('Passphrase enkripsi berhasil diganti.');
            }}
          />
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={showDeleteDialog}
        onOpenChange={(open) => {
          setShowDeleteDialog(open);
          if (!open) {
            setDeleteConfirmEmail('');
            setNeedsEmailConfirm(false);
          }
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
          {needsEmailConfirm && (
          <div className="space-y-2">
            <Label htmlFor="delete-confirm-email">Type your email ({user?.email}) to confirm</Label>
            <Input
              id="delete-confirm-email"
              type="email"
              autoComplete="off"
              value={deleteConfirmEmail}
              onChange={(e) => setDeleteConfirmEmail(e.target.value)}
              disabled={isDeleting}
            />
          </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                handleDeleteAccount();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={isDeleting || (needsEmailConfirm && !deleteEmailMatches)}
            >
              {isDeleting ? (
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
    </>
  );
};

export default Profile;
