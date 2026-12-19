/**
 * @file ApiKeysManager.tsx
 * @description API key management UI for the integrations page. Allows
 * authenticated users to generate, copy, revoke, delete, and regenerate
 * API keys used by the agent API (the satset CLI and MCP server).
 *
 * - Maximum 3 active keys per user.
 * - Keys expire after 90 days; expiry badges warn when < 30 / < 7 days remain.
 * - Newly generated tokens are shown in full once and must be copied immediately.
 * - Revocation and deletion require confirmation via `AlertDialog`.
 *
 * Exported: {@link ApiKeysManager}
 *
 * @module components/integrations
 */

import { useState } from 'react';
import { useApiKeys } from '@/hooks/useApiKeys';
import type { ApiKeyScope } from '@/api/apiKeysApi';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Key, Copy, Check, Trash2, Ban, RefreshCw, AlertCircle, Timer, RotateCcw } from 'lucide-react';
import { toast } from 'sonner';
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

/** Calculate days remaining until expiry */
function getDaysRemaining(expiresAt: string | null): number | null {
    if (!expiresAt) return null;
    const now = new Date();
    const expiry = new Date(expiresAt);
    const diffMs = expiry.getTime() - now.getTime();
    return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/** Get expiry badge variant and text */
function getExpiryBadge(expiresAt: string | null): { text: string; variant: 'default' | 'secondary' | 'destructive' | 'outline' } | null {
    const days = getDaysRemaining(expiresAt);
    if (days === null) return { text: 'Tidak kedaluwarsa', variant: 'secondary' };
    if (days <= 0) return { text: 'Kedaluwarsa', variant: 'destructive' };
    if (days <= 7) return { text: `${days} hari lagi`, variant: 'destructive' };
    if (days <= 30) return { text: `${days} hari lagi`, variant: 'default' };
    return { text: `${days} hari lagi`, variant: 'secondary' };
}

/** A row without scope predates the column and is an inbox key. */
const scopeLabel = (scope?: ApiKeyScope | null) => (scope === 'notes:read' ? 'Baca catatan' : 'Tulis ke inbox');

/**
 * API key management panel for external integrations.
 *
 * Renders three sections: a key-generation form, an active keys list, and a
 * combined revoked/expired keys list. Uses {@link useApiKeys} for data and
 * mutations.
 *
 * State:
 * - `newToken` – the just-generated token shown to the user once.
 * - `copied` – transient flag controlling the copy-icon feedback.
 * - `keyName` – controlled input for the new key's display name.
 */
export function ApiKeysManager() {
    const {
        activeKeys,
        revokedKeys,
        expiredKeys,
        loading: keysLoading,
        generating,
        generateApiKey,
        revokeApiKey,
        deleteApiKey,
    } = useApiKeys();

    const [newToken, setNewToken] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [keyName, setKeyName] = useState('Agen AI');
    const [newTokenScope, setNewTokenScope] = useState<ApiKeyScope>('inbox');

    const handleGenerate = async () => {
        const token = await generateApiKey(keyName.trim() || 'Agen AI');
        if (token) {
            setNewToken(token);
            setNewTokenScope('inbox');
            setKeyName('Agen AI');
        }
    };

    const handleGenerateRead = async () => {
        const token = await generateApiKey('Obsidian (baca)', 'notes:read');
        if (token) {
            setNewToken(token);
            setNewTokenScope('notes:read');
        }
    };

    const handleRegenerate = async (oldKeyId: string, name: string, scope?: ApiKeyScope | null) => {
        // Revoke old key first, then generate new one
        await revokeApiKey(oldKeyId);
        const isRead = scope === 'notes:read';
        // Inbox keys keep the one-argument call: the hook's default scope is inbox.
        const token = await (isRead ? generateApiKey(name, 'notes:read') : generateApiKey(name));
        if (token) {
            setNewToken(token);
            setNewTokenScope(isRead ? 'notes:read' : 'inbox');
            toast.success('API key berhasil di-regenerate!');
        }
    };

    const handleCopy = async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            toast.success('Token copied to clipboard');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('Failed to copy');
        }
    };

    const maskToken = (token: string | null | undefined) => {
        if (!token || token.length <= 14) return '••••••••';
        return token.slice(0, 10) + '••••••••' + token.slice(-4);
    };

    return (
        <div className="space-y-6">
            {/* Generate New Token */}
            <Card>
                <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                        <Key className="h-5 w-5" />
                        API Keys
                    </CardTitle>
                    <CardDescription>
                        Generate API key untuk mengautentikasi integrasi eksternal.
                        Jaga keamanan key Anda — mereka memberikan akses ke catatan Anda.
                        Key baru berlaku selama 90 hari. Key baca hanya bisa membaca catatan terenkripsi, untuk sinkronisasi.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                    <div className="space-y-4">
                        {/* Generate form */}
                        <div className="flex gap-2 items-end">
                            <div className="flex-1 space-y-1">
                                <Label htmlFor="key_name">Key Name</Label>
                                <Input
                                    id="key_name"
                                    value={keyName}
                                    onChange={(e) => setKeyName(e.target.value)}
                                    placeholder="mis. Agen AI di laptop"
                                    maxLength={50}
                                />
                            </div>
                            <Button
                                onClick={handleGenerate}
                                disabled={generating || activeKeys.length >= 3}
                            >
                                {generating ? (
                                    <>
                                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                                        Generating...
                                    </>
                                ) : (
                                    'Generate Key'
                                )}
                            </Button>
                            <Button variant="outline" onClick={handleGenerateRead} disabled={generating || activeKeys.length >= 3}>
                                Buat Key Baca
                            </Button>
                        </div>

                        {activeKeys.length >= 3 && (
                            <p className="text-sm text-amber-600 dark:text-amber-400">
                                Maksimal 3 API key aktif diizinkan. Revoke key yang ada untuk membuat yang baru.
                            </p>
                        )}

                        {/* Newly generated token display */}
                        {newToken && (
                            <div className="bg-green-50 dark:bg-green-950/30 border border-green-200 dark:border-green-800 rounded-lg p-4 space-y-2">
                                <p className="text-sm font-semibold text-green-800 dark:text-green-200">
                                    🔑 API key baru Anda (salin sekarang — tidak akan ditampilkan lengkap lagi!):
                                </p>
                                <div className="flex items-center gap-2">
                                    <code className="flex-1 text-xs bg-white dark:bg-gray-800 p-2 rounded border break-all font-mono">
                                        {newToken}
                                    </code>
                                    <Button
                                        variant="outline"
                                        size="icon"
                                        onClick={() => handleCopy(newToken)}
                                        className="shrink-0"
                                    >
                                        {copied ? (
                                            <Check className="h-4 w-4 text-green-600" />
                                        ) : (
                                            <Copy className="h-4 w-4" />
                                        )}
                                    </Button>
                                </div>
                                {newTokenScope === 'notes:read' && (
                                    <p className="text-sm text-amber-700 dark:text-amber-400">
                                        Key ini bisa membaca semua catatan Anda (dalam bentuk terenkripsi). Simpan seperti password. Plugin Obsidian juga butuh passphrase enkripsi Anda untuk membuka isinya.
                                    </p>
                                )}
                                <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setNewToken(null)}
                                    className="text-xs"
                                >
                                    Dismiss
                                </Button>
                            </div>
                        )}
                    </div>
                </CardContent>
            </Card>

            {/* Active Keys */}
            {activeKeys.length > 0 && (
                <Card>
                    <CardHeader>
                        <CardTitle className="text-lg">Active Keys</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-3">
                            {activeKeys.map((key) => {
                                const expiryBadge = getExpiryBadge(key.expires_at);
                                const daysLeft = getDaysRemaining(key.expires_at);
                                return (
                                    <div
                                        key={key.id}
                                        className="flex items-center justify-between bg-gray-50 dark:bg-gray-800 rounded-lg p-3 border"
                                    >
                                        <div className="space-y-1 flex-1 min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <p className="text-sm font-medium">{key.name}</p>
                                                <Badge variant="outline" className="text-xs">{scopeLabel(key.scope)}</Badge>
                                                {expiryBadge && (
                                                    <Badge variant={expiryBadge.variant} className="text-xs flex items-center gap-1">
                                                        <Timer className="h-3 w-3" />
                                                        {expiryBadge.text}
                                                    </Badge>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <code className="text-xs text-gray-500 font-mono truncate">
                                                    {key.token}
                                                </code>
                                            </div>
                                            <p className="text-xs text-gray-400">
                                                Dibuat: {new Date(key.created_at).toLocaleDateString('id-ID')}
                                                {key.expires_at &&
                                                    ` • Kedaluwarsa: ${new Date(key.expires_at).toLocaleDateString('id-ID')}`}
                                                {key.last_used_at &&
                                                    ` • Terakhir digunakan: ${new Date(key.last_used_at).toLocaleDateString('id-ID')}`}
                                            </p>
                                            {daysLeft !== null && daysLeft <= 7 && daysLeft > 0 && (
                                                <p className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                                                    ⚠️ Key ini akan kedaluwarsa dalam {daysLeft} hari. Pertimbangkan untuk regenerate.
                                                </p>
                                            )}
                                        </div>
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button variant="ghost" size="icon" className="shrink-0 text-amber-600 hover:text-amber-700">
                                                    <Ban className="h-4 w-4" />
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Revoke API Key</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        Ini akan langsung menonaktifkan API key ini. Semua integrasi yang menggunakan key ini akan berhenti bekerja.
                                                        Anda bisa menghapus key yang di-revoke nanti.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => revokeApiKey(key.id)}>
                                                        Revoke
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Expired Keys */}
            {expiredKeys.length > 0 && (
                <Card className="border-amber-200 dark:border-amber-800">
                    <CardHeader>
                        <CardTitle className="text-lg flex items-center gap-2 text-amber-700 dark:text-amber-400">
                            <AlertCircle className="h-5 w-5" />
                            Key Kedaluwarsa
                        </CardTitle>
                        <CardDescription>
                            Key ini sudah kedaluwarsa dan tidak bisa digunakan lagi. Regenerate untuk membuat key baru.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-3">
                            {expiredKeys.map((key) => (
                                <div
                                    key={key.id}
                                    className="flex items-center justify-between bg-amber-50 dark:bg-amber-950/20 rounded-lg p-3 border border-amber-200 dark:border-amber-800"
                                >
                                    <div className="space-y-1 flex-1 min-w-0">
                                        <div className="flex items-center gap-2">
                                            <p className="text-sm font-medium">{key.name}</p>
                                            <Badge variant="outline" className="text-xs">{scopeLabel(key.scope)}</Badge>
                                            <Badge variant="destructive" className="text-xs">
                                                Kedaluwarsa
                                            </Badge>
                                        </div>
                                        <code className="text-xs text-gray-500 font-mono">
                                            {key.token}
                                        </code>
                                        <p className="text-xs text-gray-400">
                                            Kedaluwarsa: {new Date(key.expires_at!).toLocaleDateString('id-ID')}
                                            {key.last_used_at &&
                                                ` • Terakhir digunakan: ${new Date(key.last_used_at).toLocaleDateString('id-ID')}`}
                                        </p>
                                    </div>
                                    <div className="flex gap-1 shrink-0">
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button variant="outline" size="sm" className="text-violet-600 hover:text-violet-700 border-violet-200">
                                                    <RotateCcw className="h-3 w-3 mr-1" />
                                                    Regenerate
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Regenerate API Key?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        Ini akan merevoke key lama dan membuat key baru dengan nama "{key.name}".
                                                        Key baru berlaku selama 90 hari. Perbarui key di klien yang memakainya, yaitu satset CLI atau server MCP.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Batal</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => handleRegenerate(key.id, key.name, key.scope)}>
                                                        Regenerate
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                        <AlertDialog>
                                            <AlertDialogTrigger asChild>
                                                <Button variant="ghost" size="icon" className="text-red-500 hover:text-red-600">
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </AlertDialogTrigger>
                                            <AlertDialogContent>
                                                <AlertDialogHeader>
                                                    <AlertDialogTitle>Hapus API Key?</AlertDialogTitle>
                                                    <AlertDialogDescription>
                                                        Ini akan menghapus catatan API key ini secara permanen. Tindakan ini tidak dapat dibatalkan.
                                                    </AlertDialogDescription>
                                                </AlertDialogHeader>
                                                <AlertDialogFooter>
                                                    <AlertDialogCancel>Batal</AlertDialogCancel>
                                                    <AlertDialogAction onClick={() => deleteApiKey(key.id)} className="bg-red-600 hover:bg-red-700">
                                                        Hapus
                                                    </AlertDialogAction>
                                                </AlertDialogFooter>
                                            </AlertDialogContent>
                                        </AlertDialog>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Revoked Keys */}
            {revokedKeys.length > 0 && (
                <Card className="opacity-60">
                    <CardHeader>
                        <CardTitle className="text-lg text-gray-500">Revoked Keys</CardTitle>
                    </CardHeader>
                    <CardContent>
                        <div className="space-y-3">
                            {revokedKeys.map((key) => (
                                <div
                                    key={key.id}
                                    className="flex items-center justify-between bg-gray-100 dark:bg-gray-800/50 rounded-lg p-3 border border-dashed"
                                >
                                    <div className="space-y-1 flex-1 min-w-0">
                                        <p className="text-sm font-medium line-through text-gray-400">{key.name}</p>
                                        <Badge variant="outline" className="text-xs">{scopeLabel(key.scope)}</Badge>
                                        <code className="text-xs text-gray-400 font-mono">
                                            {maskToken(key.token)}
                                        </code>
                                        <p className="text-xs text-gray-400">
                                            Revoked • Dibuat: {new Date(key.created_at).toLocaleDateString('id-ID')}
                                        </p>
                                    </div>
                                    <AlertDialog>
                                        <AlertDialogTrigger asChild>
                                            <Button variant="ghost" size="icon" className="shrink-0 text-red-500 hover:text-red-600">
                                                <Trash2 className="h-4 w-4" />
                                            </Button>
                                        </AlertDialogTrigger>
                                        <AlertDialogContent>
                                            <AlertDialogHeader>
                                                <AlertDialogTitle>Delete API Key</AlertDialogTitle>
                                                <AlertDialogDescription>
                                                    Ini akan menghapus catatan API key ini secara permanen. Tindakan ini tidak dapat dibatalkan.
                                                </AlertDialogDescription>
                                            </AlertDialogHeader>
                                            <AlertDialogFooter>
                                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                <AlertDialogAction onClick={() => deleteApiKey(key.id)} className="bg-red-600 hover:bg-red-700">
                                                    Delete
                                                </AlertDialogAction>
                                            </AlertDialogFooter>
                                        </AlertDialogContent>
                                    </AlertDialog>
                                </div>
                            ))}
                        </div>
                    </CardContent>
                </Card>
            )}

            {/* Loading state */}
            {keysLoading && (
                <div className="text-center py-8 text-gray-500">
                    Loading API keys...
                </div>
            )}
        </div>
    );
}
