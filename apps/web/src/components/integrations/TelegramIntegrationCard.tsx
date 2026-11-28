/**
 * @file TelegramIntegrationCard.tsx
 * @description Telegram bot connection management card on the integrations page.
 * Handles the full pairing lifecycle: generating a pairing code, polling for
 * successful connection, disconnecting, and (for admins) setting up or
 * verifying the Telegram webhook.
 *
 * Uses {@link useTelegramIntegration} for pairing state/mutations and directly
 * calls the `telegram-setup-webhook` Supabase Edge Function for admin-only
 * webhook operations.
 *
 * Exported: {@link TelegramIntegrationCard}
 *
 * @module components/integrations
 */

import { useState, useEffect, useRef } from 'react';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import { useTelegramIntegration } from '@/hooks/useTelegramIntegration';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { MessageSquare, Loader2, Check, Unplug, CheckCircle, AlertCircle, Webhook, RefreshCw, Settings, Send } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';
import { getSupabaseFunctionError } from '@/utils/errorUtils';
import { telegramApi, type TelegramIntegration as LinkedTelegram } from '@/api/telegramApi';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const PAIRING_POLL_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Telegram bot integration card.
 *
 * Renders:
 * - Connected state: a success banner, the linked Telegram username, and a
 *   disconnect button.
 * - Disconnected state: a "Start Pairing" flow that displays a one-time
 *   pairing code and polls for connection confirmation.
 * - Admin-only section: webhook status check and setup button.
 *
 * Side effects: polls `checkPairingStatus` every 3 seconds while pairing is
 * in progress; polling is cancelled when connection is established or after
 * 10 minutes, when the shown code is cleared.
 */
export function TelegramIntegrationCard() {
    const { user } = useSupabaseAuth();

    const {
        integration,
        isConnected: telegramConnected,
        pairingCode,
        loading: telegramLoading,
        pairing,
        startPairing,
        checkPairingStatus,
        disconnect: disconnectTelegram,
    } = useTelegramIntegration();

    const [pairingCodeDisplay, setPairingCodeDisplay] = useState<string | null>(null);
    const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const [webhookStatus, setWebhookStatus] = useState<'unknown' | 'checking' | 'active' | 'inactive'>('unknown');
    const [settingUpWebhook, setSettingUpWebhook] = useState(false);

    const [isAdmin, setIsAdmin] = useState(false);
    const [checkingAdmin, setCheckingAdmin] = useState(true);

    // D1 returns the INTEGER column as 0 or 1.
    const linked = integration as LinkedTelegram | null | undefined;
    const savedPhotoOcr = linked?.photo_ocr_consent === 1 || linked?.photo_ocr_consent === true;
    const [photoOcr, setPhotoOcr] = useState<boolean | null>(null);
    const [savingPhotoOcr, setSavingPhotoOcr] = useState(false);
    const photoOcrOn = photoOcr ?? savedPhotoOcr;

    const togglePhotoOcr = async (enabled: boolean) => {
        if (!linked) return;
        setSavingPhotoOcr(true);
        setPhotoOcr(enabled);
        const { error } = await telegramApi.setPhotoOcrConsent(linked.id, enabled);
        setSavingPhotoOcr(false);
        if (error) {
            setPhotoOcr(!enabled);
            toast.error('Gagal menyimpan pengaturan OCR foto');
            return;
        }
        toast.success(enabled ? 'OCR foto Telegram dinyalakan' : 'OCR foto Telegram dimatikan');
    };

    // Auto-stop polling when connected
    useEffect(() => {
        if (telegramConnected && pollingRef.current) {
            clearInterval(pollingRef.current);
            pollingRef.current = null;
            setPairingCodeDisplay(null);
        }
        return () => {
            if (pollingRef.current) clearInterval(pollingRef.current);
        };
    }, [telegramConnected]);

    const checkWebhookStatusInternal = async () => {
        setWebhookStatus('checking');
        try {
            const { data, error } = await supabase.functions.invoke('telegram-setup-webhook', {
                body: { action: 'verify' }
            });

            if (error) throw error;

            if (data.success && data.webhook?.url) {
                setWebhookStatus('active');
            } else {
                setWebhookStatus('inactive');
            }
        } catch (error) {
            if (import.meta.env.DEV) {
                console.log("[ERROR]", '[Integrations] Failed to check webhook status:', error);
            }
            setWebhookStatus('unknown');

            // Only show error if it's not a 403 (expected for non-admins)
            if (isAdmin) {
                const errorMessage = await getSupabaseFunctionError(error, 'Gagal memeriksa status webhook');
                toast.error(errorMessage);
            }
        }
    };

    // Check if user is admin on mount
    useEffect(() => {
        const checkAdmin = async () => {
            if (!user) return;
            try {
                const { data, error } = await supabase.functions.invoke('telegram-setup-webhook', {
                    body: { action: 'check_admin' }
                });

                if (!error && data?.success) {
                    setIsAdmin(!!data.is_admin);
                    // Only check webhook status if user is admin
                    if (data.is_admin) {
                        checkWebhookStatusInternal();
                    }
                }
            } catch (error) {
                if (import.meta.env.DEV) {
                    console.log("[ERROR]", '[Integrations] Failed to check admin status:', error);
                }
                // Silent error for admin check
            } finally {
                setCheckingAdmin(false);
            }
        };

        checkAdmin();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [user]);

    const setupWebhook = async () => {
        setSettingUpWebhook(true);
        try {
            const { data, error } = await supabase.functions.invoke('telegram-setup-webhook', {
                body: { action: 'setup' }
            });

            if (error) throw error;

            if (data.success) {
                setWebhookStatus('active');
                toast.success('Webhook berhasil disetup!');
            } else {
                throw new Error(data.error || 'Failed to setup webhook');
            }
        } catch (error: unknown) {
            if (import.meta.env.DEV) {
                console.log("[ERROR]", '[Integrations] Failed to setup webhook:', error);
            }
            const errorMessage = await getSupabaseFunctionError(error, 'Gagal setup webhook');
            toast.error(errorMessage);
        } finally {
            setSettingUpWebhook(false);
        }
    };

    return (
        <Card className="border-blue-200 dark:border-blue-800">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <MessageSquare className="h-5 w-5 text-blue-600" />
                    Telegram Integration
                </CardTitle>
                <CardDescription>
                    Kirim catatan dari Telegram langsung ke Satset. Pesan akan disimpan di Inbox dan dienkripsi saat Anda buka web app.
                </CardDescription>
            </CardHeader>
            <CardContent>
                {telegramLoading ? (
                    <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Memuat status...
                    </div>
                ) : telegramConnected ? (
                    <div className="space-y-4">
                        <div className="bg-green-50 dark:bg-green-950/30 rounded-lg p-4 border border-green-200 dark:border-green-800">
                            <div className="flex items-center gap-2 mb-2">
                                <Check className="h-4 w-4 text-green-600" />
                                <span className="font-semibold text-sm text-green-800 dark:text-green-200">Terhubung</span>
                            </div>
                            <p className="text-sm text-gray-600 dark:text-gray-400">
                                Telegram Anda sudah terhubung. Kirim pesan teks ke bot untuk menyimpan catatan.
                            </p>
                        </div>
                        <div className="bg-blue-50 dark:bg-blue-950/30 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
                            <h4 className="font-semibold text-sm mb-2">Cara Penggunaan:</h4>
                            <ol className="text-sm text-gray-600 dark:text-gray-400 space-y-1 list-decimal list-inside">
                                <li>Kirim pesan teks apa saja ke bot Telegram</li>
                                <li>Bot akan menyimpan pesan di Inbox Satset</li>
                                <li>Buka Satset di browser untuk memproses &amp; mengenkripsi catatan</li>
                            </ol>
                        </div>
                        <label className="flex items-start gap-3 rounded-lg p-4 border border-gray-200 dark:border-gray-700 cursor-pointer">
                            <input
                                type="checkbox"
                                className="mt-1 h-4 w-4"
                                checked={photoOcrOn}
                                disabled={!linked || savingPhotoOcr}
                                onChange={(event) => togglePhotoOcr(event.target.checked)}
                            />
                            <span>
                                <span className="block font-semibold text-sm">OCR foto Telegram</span>
                                <span className="block text-xs text-gray-600 dark:text-gray-400">
                                    Foto yang Anda kirim ke bot dikirim ke penyedia AI (Anthropic) untuk dibaca teksnya; Satset tidak menyimpan foto itu. Berlaku untuk akun ini, bukan per perangkat. Jika mati, foto hanya dicatat sebagai &quot;foto diterima&quot;.
                                </span>
                            </span>
                        </label>
                        <AlertDialog>
                            <AlertDialogTrigger asChild>
                                <Button variant="outline" size="sm" className="text-red-600 hover:text-red-700 border-red-200">
                                    <Unplug className="h-4 w-4 mr-1" />
                                    Putuskan Telegram
                                </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                                <AlertDialogHeader>
                                    <AlertDialogTitle>Putuskan Telegram?</AlertDialogTitle>
                                    <AlertDialogDescription>
                                        Bot Telegram tidak akan bisa lagi mengirim catatan ke Satset. Anda bisa menghubungkan ulang kapan saja.
                                    </AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                    <AlertDialogCancel>Batal</AlertDialogCancel>
                                    <AlertDialogAction onClick={disconnectTelegram} className="bg-red-600">
                                        Putuskan
                                    </AlertDialogAction>
                                </AlertDialogFooter>
                            </AlertDialogContent>
                        </AlertDialog>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {/* Webhook Status - Only visible to admins */}
                        {(isAdmin || checkingAdmin) && (
                            <div className={`rounded-lg p-4 border transition-all duration-300 ${webhookStatus === 'active'
                                ? 'bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800'
                                : webhookStatus === 'inactive'
                                    ? 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800'
                                    : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                                } ${!isAdmin && checkingAdmin ? 'opacity-50' : ''}`}>
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-start gap-2 flex-1">
                                        {checkingAdmin ? (
                                            <Loader2 className="h-4 w-4 mt-0.5 animate-spin text-gray-500" />
                                        ) : webhookStatus === 'checking' ? (
                                            <Loader2 className="h-4 w-4 mt-0.5 animate-spin text-gray-500" />
                                        ) : webhookStatus === 'active' ? (
                                            <CheckCircle className="h-4 w-4 mt-0.5 text-green-600" />
                                        ) : webhookStatus === 'inactive' ? (
                                            <AlertCircle className="h-4 w-4 mt-0.5 text-amber-600" />
                                        ) : (
                                            <Webhook className="h-4 w-4 mt-0.5 text-gray-500" />
                                        )}
                                        <div className="flex-1">
                                            <p className="text-sm font-semibold mb-1">
                                                {checkingAdmin ? 'Memeriksa hak akses...' :
                                                    webhookStatus === 'checking' ? 'Memeriksa webhook...' :
                                                        webhookStatus === 'active' ? 'Webhook Aktif (Admin)' :
                                                            webhookStatus === 'inactive' ? 'Webhook Belum Disetup (Admin)' :
                                                                'Status Webhook (Admin)'}
                                            </p>
                                            <p className="text-xs text-gray-600 dark:text-gray-400">
                                                {checkingAdmin ? 'Mohon tunggu sebentar...' :
                                                    webhookStatus === 'active' ? 'Bot Telegram sudah siap menerima pesan' :
                                                        webhookStatus === 'inactive' ? 'Bot perlu disetup agar bisa menerima pesan' :
                                                            'Klik tombol di samping untuk memeriksa status'}
                                            </p>
                                        </div>
                                    </div>
                                    {!checkingAdmin && (
                                        <div className="flex gap-2">
                                            {webhookStatus === 'unknown' && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={checkWebhookStatusInternal}
                                                >
                                                    <RefreshCw className="h-3 w-3 mr-1" />
                                                    Cek Status
                                                </Button>
                                            )}
                                            {(webhookStatus === 'inactive' || webhookStatus === 'unknown') && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={setupWebhook}
                                                    disabled={settingUpWebhook}
                                                    className="bg-blue-600 text-white hover:bg-blue-700 border-blue-600"
                                                >
                                                    {settingUpWebhook ? (
                                                        <><Loader2 className="h-3 w-3 mr-1 animate-spin" /> Setup...</>
                                                    ) : (
                                                        <><Webhook className="h-3 w-3 mr-1" /> Setup Webhook</>
                                                    )}
                                                </Button>
                                            )}
                                            {webhookStatus === 'active' && (
                                                <>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={checkWebhookStatusInternal}
                                                        title="Cek Status"
                                                    >
                                                        <RefreshCw className="h-3 w-3" />
                                                    </Button>
                                                    <Button
                                                        variant="outline"
                                                        size="sm"
                                                        onClick={setupWebhook}
                                                        disabled={settingUpWebhook}
                                                        title="Force Re-setup Webhook"
                                                    >
                                                        {settingUpWebhook ? (
                                                            <Loader2 className="h-3 w-3 animate-spin" />
                                                        ) : (
                                                            <Settings className="h-3 w-3" />
                                                        )}
                                                    </Button>
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        <div className="bg-blue-50 dark:bg-blue-950/30 rounded-lg p-4 border border-blue-200 dark:border-blue-800">
                            <h4 className="font-semibold text-sm mb-2">Cara Menghubungkan:</h4>
                            <ol className="text-sm text-gray-600 dark:text-gray-400 space-y-1 list-decimal list-inside">
                                <li>Setup webhook bot Telegram (klik tombol di atas)</li>
                                <li>Klik "Generate Kode Pairing" di bawah</li>
                                <li>
                                    Buka bot Telegram:{" "}
                                    <a
                                        href="https://t.me/SatsetSyncBot"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="font-bold text-blue-600 hover:text-blue-700 hover:underline"
                                    >
                                        @SatsetSyncBot
                                    </a>
                                </li>
                                <li>Kirim perintah: <code>/start KODE-ANDA</code></li>
                                <li>Akun otomatis terhubung!</li>
                            </ol>
                        </div>
                        {pairingCodeDisplay ? (
                            <div className="bg-gray-50 dark:bg-gray-800 rounded-lg p-4 border text-center">
                                <p className="text-sm text-gray-500 mb-2">Kode Pairing Anda:</p>
                                <code className="text-2xl font-mono font-bold tracking-wider text-blue-600">
                                    {pairingCodeDisplay}
                                </code>
                                <div className="flex flex-col items-center gap-2 mt-2">
                                    <p className="text-xs text-gray-400">
                                        Kirim ke bot: <code>/start {pairingCodeDisplay}</code>
                                    </p>
                                    <Button asChild className="bg-blue-600 hover:bg-blue-700">
                                        <a
                                            href={`https://t.me/SatsetSyncBot?start=${pairingCodeDisplay}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            <Send className="mr-2 h-4 w-4" />
                                            Buka Bot Sekarang
                                        </a>
                                    </Button>
                                </div>
                                <p className="text-xs text-gray-400 mt-1 animate-pulse">
                                    Menunggu koneksi dari Telegram...
                                </p>
                            </div>
                        ) : (
                            <div className="flex gap-2">
                                <Button
                                    onClick={async () => {
                                        const code = await startPairing();
                                        if (code) {
                                            setPairingCodeDisplay(code);
                                            // Start polling for pairing completion
                                            const pollDeadline = Date.now() + PAIRING_POLL_TIMEOUT_MS;
                                            pollingRef.current = setInterval(async () => {
                                                if (Date.now() >= pollDeadline) {
                                                    clearInterval(pollingRef.current!);
                                                    pollingRef.current = null;
                                                    setPairingCodeDisplay(null);
                                                    return;
                                                }
                                                const paired = await checkPairingStatus();
                                                if (paired) {
                                                    clearInterval(pollingRef.current!);
                                                    pollingRef.current = null;
                                                    setPairingCodeDisplay(null);
                                                    toast.success('Telegram berhasil terhubung!');
                                                }
                                            }, 3000);
                                        }
                                    }}
                                    disabled={pairing}
                                    className="bg-blue-600 hover:bg-blue-700 flex-1"
                                >
                                    {pairing ? (
                                        <><Loader2 className="h-4 w-4 mr-1 animate-spin" /> Generating...</>
                                    ) : (
                                        <><Send className="h-4 w-4 mr-1" /> Generate Kode Pairing</>
                                    )}
                                </Button>
                            </div>
                        )}
                        {pairingCode && !telegramConnected && !pairingCodeDisplay && (
                            <div className="flex gap-2">
                                <Button
                                    onClick={async () => {
                                        setPairingCodeDisplay(pairingCode);
                                        // Start polling for pairing completion
                                        pollingRef.current = setInterval(async () => {
                                            const paired = await checkPairingStatus();
                                            if (paired) {
                                                clearInterval(pollingRef.current!);
                                                pollingRef.current = null;
                                                setPairingCodeDisplay(null);
                                                toast.success('Telegram berhasil terhubung!');
                                            }
                                        }, 3000);
                                    }}
                                    variant="outline"
                                    className="flex-1"
                                >
                                    Tampilkan Kode Lama
                                </Button>
                                <Button
                                    onClick={disconnectTelegram}
                                    variant="outline"
                                    className="text-red-600 hover:text-red-700 border-red-200"
                                >
                                    Revoke
                                </Button>
                            </div>
                        )}
                    </div>
                )}
            </CardContent>
        </Card>
    );
}
