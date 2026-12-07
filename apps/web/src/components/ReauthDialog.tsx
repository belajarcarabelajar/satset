/**
 * @file ReauthDialog.tsx
 * @description Re-authentication dialog that requires the user to confirm their
 * password before performing a sensitive action (e.g. changing email, deleting
 * account).  Calls `api.auth.signInWithPassword` to verify the credential
 * without invalidating the existing session.
 *
 * Key exports:
 * - `ReauthDialog` — modal dialog with password input and confirm/cancel buttons
 *
 * Related modules:
 * - `@/api/client` — D1 / Pages Functions client for re-authentication
 * - `pages/profile/SecurityForms.tsx`, `pages/profile/DeleteAccount.tsx` — consumers for the email-change and account-deletion flows
 */

import { useRef, useState } from 'react';
import { Turnstile, type TurnstileInstance } from '@marsidev/react-turnstile';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Lock } from 'lucide-react';
import { api } from '@/api/client';
import { toast } from 'sonner';

/** Props for {@link ReauthDialog}. */
interface ReauthDialogProps {
    /** Controls dialog visibility. */
    open: boolean;
    /** Called when the dialog should open or close. */
    onOpenChange: (open: boolean) => void;
    /** The authenticated user's email, used to re-authenticate through `api.auth`. */
    userEmail: string;
    /** Short label for the action being confirmed (shown in the description). */
    actionLabel: string;
    /** Optional custom description; defaults to `"Masukkan password Anda untuk melanjutkan: {actionLabel}"`. */
    description?: string;
    /** Called once the password is verified successfully. */
    onSuccess: () => void;
}

/**
 * Password-confirmation dialog for sensitive account operations.
 *
 * Verifies the user's current password via `api.auth.signInWithPassword`
 * without logging them out.  On success, calls `onSuccess` so the parent can
 * proceed with the protected action.
 *
 * @param props - See {@link ReauthDialogProps}.
 */
export function ReauthDialog({
    open,
    onOpenChange,
    userEmail,
    actionLabel,
    description,
    onSuccess,
}: ReauthDialogProps) {
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // The login endpoint verifies a Turnstile token whenever TURNSTILE_SECRET_KEY is set, as Auth.tsx does.
    const turnstileSiteKey = import.meta.env.VITE_TURNSTILE_SITE_KEY || '0x4AAAAAAEBDHm_F3WkNRSpN';
    const turnstileRef = useRef<TurnstileInstance | undefined>(undefined);
    const [captchaToken, setCaptchaToken] = useState<string | null>(null);
    const [captchaFailed, setCaptchaFailed] = useState(false);

    const handleReauth = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!password.trim()) {
            setError('Password tidak boleh kosong');
            return;
        }

        setIsLoading(true);
        setError(null);

        try {
            const { error: signInError } = await api.auth.signInWithPassword({
                email: userEmail,
                password: password,
                options: { captchaToken: captchaToken ?? undefined },
            });
            // Tokens are single-use, so every attempt needs a fresh one.
            setCaptchaToken(null);
            turnstileRef.current?.reset();

            if (signInError) {
                setError('Password salah. Silakan coba lagi.');
                setIsLoading(false);
                return;
            }

            // Password verified - proceed with action
            toast.success('Verifikasi berhasil');
            setPassword('');
            setError(null);
            onOpenChange(false);
            onSuccess();
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Terjadi kesalahan saat verifikasi';
            setError(message);
        } finally {
            setIsLoading(false);
        }
    };

    const handleClose = () => {
        setPassword('');
        setError(null);
        onOpenChange(false);
    };

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[400px]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Lock className="h-5 w-5" />
                        Konfirmasi Identitas
                    </DialogTitle>
                    <DialogDescription>
                        {description || `Masukkan password Anda untuk melanjutkan: ${actionLabel}`}
                    </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleReauth} className="space-y-4">
                    <div className="space-y-2">
                        <Label htmlFor="reauth-password">Password</Label>
                        <Input
                            id="reauth-password"
                            type="password"
                            placeholder="Masukkan password Anda"
                            value={password}
                            onChange={(e) => {
                                setPassword(e.target.value);
                                if (error) setError(null);
                            }}
                            autoFocus
                            required
                        />
                        {error && (
                            <p className="text-sm text-destructive">{error}</p>
                        )}
                    </div>
                    {captchaFailed && (
                        <p className="text-sm text-destructive text-center">
                            Verifikasi keamanan gagal dimuat. Muat ulang halaman lalu coba lagi.
                        </p>
                    )}

                    <div className="flex justify-center">
                        <Turnstile
                            ref={turnstileRef}
                            siteKey={turnstileSiteKey}
                            onSuccess={(token) => {
                                setCaptchaToken(token);
                                setCaptchaFailed(false);
                            }}
                            onExpire={() => setCaptchaToken(null)}
                            onError={() => {
                                setCaptchaToken(null);
                                setCaptchaFailed(true);
                            }}
                        />
                    </div>

                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleClose}
                            disabled={isLoading}
                        >
                            Batal
                        </Button>
                        <Button type="submit" disabled={isLoading || !captchaToken}>
                            {isLoading ? 'Memverifikasi...' : 'Konfirmasi'}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}
