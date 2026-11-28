/**
 * @file ShareNoteDialog.tsx
 * @description Modal dialog that lets Team-plan users generate a secure,
 * optionally time-limited shared link for a note.
 *
 * The note content is encrypted client-side using AES-GCM via
 * {@link encryptContent} / {@link generateEncryptionKey} before being stored
 * in Supabase through {@link sharedNoteApi}. The encryption key is embedded
 * in the share URL fragment (never sent to the server) so only recipients
 * with the full URL can decrypt the content.
 *
 * Features:
 * - Detects and displays existing share links for the note on open.
 * - Supports expiry options: never, 1 h, 1 d, 7 d, 30 d.
 * - Supports visibility: public, team (scoped to a specific team), private.
 * - Allows regenerating a new link (invalidates the old one) or revoking it.
 * - Copy-to-clipboard with a brief ✓ confirmation animation.
 *
 * @module components/note-editor
 */

import { useState, useEffect, useMemo } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Copy, Link, Trash2, Check, Lock, Loader2, AlertTriangle, Clock, Infinity as InfinityIcon, RefreshCw, ExternalLink, Globe, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { sharedNoteApi } from '@/api/sharedNoteApi';
import { encryptContent, generateEncryptionKey } from '@/utils/sharedNoteCrypto';
import { generateSecureToken } from '@/utils/generateSecureToken';
import { toast } from 'sonner';

/** URL-safe base64 without padding, for the `#k=` fragment of a share link. */
function toBase64Url(bytes: Uint8Array): string {
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Props for the {@link ShareNoteDialog} component. */
interface ShareNoteDialogProps {
    /** Whether the dialog is currently open. */
    isOpen: boolean;
    /** Callback to open or close the dialog. */
    onOpenChange: (open: boolean) => void;
    /** ID of the note being shared (used to check for existing links). */
    noteId: string;
    /** Title of the note shown in the dialog header. */
    noteTitle: string;
    /** Plain-text note content that will be encrypted before sharing. */
    noteContent: string;
}

/** Available expiry duration options for shared note links. */
const EXPIRY_OPTIONS = [
    { value: 'never', label: 'Never expires' },
    { value: '1h', label: '1 hour' },
    { value: '1d', label: '1 day' },
    { value: '7d', label: '7 days' },
    { value: '30d', label: '30 days' },
] as const;

/** Union type of all valid expiry option values. */
type ExpiryValue = typeof EXPIRY_OPTIONS[number]['value'];
/** Visibility level for the shared note link. */
type VisibilityValue = 'public' | 'team' | 'private';

/** Minimal team data fetched for the visibility team-selector. */
interface UserTeam {
    id: string;
    name: string;
}

/**
 * Converts an expiry option value into an ISO 8601 timestamp string relative
 * to the current time, or `null` for "never expires".
 *
 * @param option - One of the {@link EXPIRY_OPTIONS} values.
 * @returns ISO timestamp string or `null`.
 */
function getExpiresAt(option: ExpiryValue): string | null {
    if (option === 'never') return null;
    const now = new Date();
    switch (option) {
        case '1h': return new Date(now.getTime() + 1 * 60 * 60 * 1000).toISOString();
        case '1d': return new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
        case '7d': return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
        case '30d': return new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
        default: return null;
    }
}

/**
 * ShareNoteDialog renders a modal for generating and managing a secure shared
 * link to the current note. Content is encrypted client-side before being
 * stored; the decryption key travels only in the URL fragment.
 */
export function ShareNoteDialog({ isOpen, onOpenChange, noteId, noteTitle, noteContent }: ShareNoteDialogProps) {
    const [checkingExisting, setCheckingExisting] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [isRevoking, setIsRevoking] = useState(false);
    const [sharedLink, setSharedLink] = useState<string | null>(null);
    const [copied, setCopied] = useState(false);
    const [expiryOption, setExpiryOption] = useState<ExpiryValue>('7d');
    const [linkExpiresAt, setLinkExpiresAt] = useState<string | null>(null);
    const [linkCreatedAt, setLinkCreatedAt] = useState<string | null>(null);
    const [isExistingLink, setIsExistingLink] = useState(false);
    const [showRegenerateForm, setShowRegenerateForm] = useState(false);
    const [keyMissing, setKeyMissing] = useState(false);

    // Visibility control
    const [visibility, setVisibility] = useState<VisibilityValue>('public');
    const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
    const [userTeams, setUserTeams] = useState<UserTeam[]>([]);

    // Team name for display
    const selectedTeamName = useMemo(() => {
        if (!selectedTeamId || userTeams.length === 0) return null;
        return userTeams.find(t => t.id === selectedTeamId)?.name || null;
    }, [selectedTeamId, userTeams]);

    // ── Fetch user's teams when dialog opens ──
    useEffect(() => {
        if (!isOpen) return;
        let cancelled = false;

        async function fetchTeams() {
            try {
                const { data: { user } } = await supabase.auth.getUser();
                if (!user || cancelled) return;

                const { data } = await supabase
                    .from('team_members')
                    .select('team_id, teams(id, name)')
                    .eq('user_id', user.id);

                if (!cancelled && data) {
                    const teams = data
                        .filter(d => d.teams)
                        .map(d => {
                            const team = d.teams as unknown as { id: string; name: string };
                            return { id: team.id, name: team.name };
                        });
                    setUserTeams(teams);
                }
            } catch {
                console.log("[ERROR]", 'Failed to fetch teams');
            }
        }

        fetchTeams();
        return () => { cancelled = true; };
    }, [isOpen]);

    // ── Check for existing shared link when dialog opens ──
    useEffect(() => {
        if (!isOpen || !noteId) return;
        let cancelled = false;

        async function checkExisting() {
            setCheckingExisting(true);
            setSharedLink(null);
            setIsExistingLink(false);
            setShowRegenerateForm(false);
            setCopied(false);
            setLinkExpiresAt(null);
            setLinkCreatedAt(null);

            try {
                const { data, error } = await sharedNoteApi.getMySharedLink(noteId) as { data: Record<string, string | null>[] | null; error: unknown };

                if (cancelled) return;

                if (!error && data && data.length > 0) {
                    const row = data[0];
                    const baseUrl = window.location.origin;
                    // The server never holds the share key, so an existing link cannot be rebuilt in full.
                    setSharedLink(`${baseUrl}/s/${row.token}`);
                    setKeyMissing(true);
                    setIsExistingLink(true);
                    setLinkExpiresAt(row.expires_at);
                    setLinkCreatedAt(row.created_at);
                    setVisibility(row.visibility || 'public');
                    setSelectedTeamId(row.team_id || null);
                }
            } catch {
                console.log("[ERROR]", 'Failed to check existing link');
            } finally {
                if (!cancelled) setCheckingExisting(false);
            }
        }

        checkExisting();
        return () => { cancelled = true; };
    }, [isOpen, noteId]);

    // ── Expiry display ──
    const expiryDisplay = useMemo(() => {
        if (!sharedLink) return null;

        if (!linkExpiresAt) {
            return {
                text: 'This link never expires.',
                subtext: 'Inactive links will be automatically removed after 90 days without access.',
                isNever: true,
            };
        }

        const expiryDate = new Date(linkExpiresAt);
        const now = new Date();
        const diffMs = expiryDate.getTime() - now.getTime();

        if (diffMs <= 0) {
            return {
                text: 'This link has expired.',
                subtext: 'Generate a new link to share this note.',
                isNever: false,
            };
        }

        const dateStr = expiryDate.toLocaleString('en-US', {
            dateStyle: 'medium',
            timeStyle: 'short',
        });

        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));

        let remaining: string;
        if (diffDays > 0) {
            remaining = `${diffDays} day${diffDays > 1 ? 's' : ''}`;
        } else if (diffHours > 0) {
            remaining = `${diffHours} hour${diffHours > 1 ? 's' : ''}`;
        } else {
            const diffMins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
            remaining = `${diffMins} minute${diffMins > 1 ? 's' : ''}`;
        }

        return {
            text: `This link expires in ${remaining}.`,
            subtext: `Valid until ${dateStr}`,
            isNever: false,
        };
    }, [sharedLink, linkExpiresAt]);

    // ── Generate (or regenerate) link ──
    const generateLink = async () => {
        if (visibility === 'team' && !selectedTeamId) {
            toast.error('Please select a team first.');
            return;
        }

        try {
            setIsGenerating(true);

            const { data: { user } } = await supabase.auth.getUser();
            if (!user) throw new Error("Not authenticated");

            // A fresh key per share; it only ever leaves the device inside the link fragment.
            const key = await generateEncryptionKey();
            const payload = JSON.stringify({ title: noteTitle, content: noteContent, type: 'markdown' });
            const { encryptedHex, nonceHex } = await encryptContent(payload, key);
            const keyFragment = toBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', key)));
            const token = generateSecureToken(24);
            const expiresAt = getExpiresAt(expiryOption);

            const upsertData = {
                note_id: noteId,
                token: token,
                encrypted_content: encryptedHex,
                nonce: nonceHex,
                user_id: user.id,
                expires_at: expiresAt,
                visibility: visibility,
                team_id: visibility === 'team' ? selectedTeamId : null,
            };

            const { error } = await supabase
                .from('shared_notes')
                .upsert(upsertData, { onConflict: 'note_id' });
            if (error) throw error;

            const baseUrl = window.location.origin;
            setSharedLink(`${baseUrl}/s/${token}#k=${keyFragment}`);
            setKeyMissing(false);
            setLinkExpiresAt(expiresAt);
            setLinkCreatedAt(new Date().toISOString());
            setIsExistingLink(false);
            setShowRegenerateForm(false);
            toast.success(showRegenerateForm ? "Link regenerated with latest content!" : "Link generated successfully!");

        } catch (err: unknown) {
            console.log("[ERROR]", err);
            toast.error(err instanceof Error ? err.message : 'Failed to generate link');
        } finally {
            setIsGenerating(false);
        }
    };

    const copyToClipboard = () => {
        if (!sharedLink) return;
        navigator.clipboard.writeText(sharedLink);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
        toast.success("Link copied to clipboard!");
    };

    const openLink = () => {
        if (!sharedLink) return;
        window.open(sharedLink, '_blank', 'noopener,noreferrer');
    };

    const revokeLink = async () => {
        try {
            setIsRevoking(true);

            const { data, error } = await supabase
                .from('shared_notes')
                .delete()
                .eq('note_id', noteId)
                .select();

            if (error) throw error;

            setSharedLink(null);
            setLinkExpiresAt(null);
            setLinkCreatedAt(null);
            setIsExistingLink(false);
            setShowRegenerateForm(false);

            if (data && data.length > 0) {
                toast.success("Link revoked successfully!");
            } else {
                toast.info("No active shared link found for this note.");
            }
        } catch {
            toast.error('Failed to revoke link');
        } finally {
            setIsRevoking(false);
        }
    };

    const createdDateStr = linkCreatedAt
        ? new Date(linkCreatedAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })
        : null;

    const isGenerateDisabled = isGenerating || (visibility === 'team' && !selectedTeamId);

    // ── Shared visibility selector (used in both generate & regenerate) ──
    const renderVisibilitySelector = () => (
        <>
            {/* Visibility Selector */}
            <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Who can access</label>
                <Select value={visibility} onValueChange={(v) => {
                    setVisibility(v as VisibilityValue);
                    if (v !== 'team') setSelectedTeamId(null);
                }}>
                    <SelectTrigger>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        <SelectItem value="public">
                            <span className="flex items-center gap-2">
                                <Globe className="h-3.5 w-3.5" />
                                Anyone with the link
                            </span>
                        </SelectItem>
                        {userTeams.length > 0 && (
                            <SelectItem value="team">
                                <span className="flex items-center gap-2">
                                    <Users className="h-3.5 w-3.5" />
                                    Team members only
                                </span>
                            </SelectItem>
                        )}
                        <SelectItem value="private">
                            <span className="flex items-center gap-2">
                                <Lock className="h-3.5 w-3.5" />
                                Only me (preview)
                            </span>
                        </SelectItem>
                    </SelectContent>
                </Select>
            </div>

            {/* Team Picker (only when team visibility) */}
            {visibility === 'team' && userTeams.length > 0 && (
                <div className="flex flex-col gap-2">
                    <label className="text-sm font-medium">Select team</label>
                    <Select value={selectedTeamId || ''} onValueChange={setSelectedTeamId}>
                        <SelectTrigger>
                            <SelectValue placeholder="Choose a team..." />
                        </SelectTrigger>
                        <SelectContent>
                            {userTeams.map((team) => (
                                <SelectItem key={team.id} value={team.id}>{team.name}</SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            )}
        </>
    );

    // ── Render loading state ──
    const renderLoading = () => (
        <div className="flex flex-col items-center justify-center py-8 gap-2">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Checking for existing link...</p>
        </div>
    );

    // ── Render existing link view ──
    const renderExistingLink = () => (
        <div className="flex flex-col gap-4 py-4">
            {/* Metadata: created date + visibility */}
            <div className="flex flex-col gap-1">
                {isExistingLink && createdDateStr && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Clock className="h-3 w-3" />
                        <span>Link generated on {createdDateStr}</span>
                    </div>
                )}
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    {visibility === 'public' && <Globe className="h-3 w-3" />}
                    {visibility === 'team' && <Users className="h-3 w-3" />}
                    {visibility === 'private' && <Lock className="h-3 w-3" />}
                    <span>
                        {visibility === 'public' && 'Anyone with the link can view'}
                        {visibility === 'team' && `Team only${selectedTeamName ? ` — ${selectedTeamName}` : ''}`}
                        {visibility === 'private' && 'Only you can view (preview)'}
                    </span>
                </div>
            </div>

            {/* Link input + open + copy */}
            {keyMissing ? (
                <p className="text-sm text-muted-foreground p-3 rounded-md bg-muted/50 border border-border">
                    Kunci link ini hanya ditampilkan saat link dibuat dan tidak disimpan di server. Buat ulang link untuk membagikannya lagi.
                </p>
            ) : (
                <div className="flex items-center space-x-2">
                    <Input value={sharedLink!} readOnly />
                    <Button size="icon" variant="outline" onClick={openLink} title="Open link in new tab">
                        <ExternalLink className="h-4 w-4" />
                    </Button>
                    <Button size="icon" variant="outline" onClick={copyToClipboard} title="Copy link">
                        {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                    </Button>
                </div>
            )}

            {/* Expiry info */}
            {expiryDisplay && (
                <div className={`flex items-start gap-2 p-3 rounded-md ${expiryDisplay.isNever
                    ? 'bg-blue-500/10 border border-blue-500/20'
                    : 'bg-muted/50 border border-border'
                    }`}>
                    {expiryDisplay.isNever
                        ? <InfinityIcon className="h-4 w-4 text-blue-500 mt-0.5 shrink-0" />
                        : <Clock className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                    }
                    <div className="flex flex-col gap-0.5">
                        <p className={`text-sm font-medium ${expiryDisplay.isNever ? 'text-blue-700 dark:text-blue-400' : 'text-foreground'
                            }`}>
                            {expiryDisplay.text}
                        </p>
                        {expiryDisplay.subtext && (
                            <p className="text-xs text-muted-foreground">
                                {expiryDisplay.subtext}
                            </p>
                        )}
                    </div>
                </div>
            )}

            {/* Snapshot warning for existing links */}
            {isExistingLink && (
                <div className="flex items-start gap-2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-md">
                    <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                        This is a <strong>frozen snapshot</strong> from when the link was created. If you've edited the note since then, click <strong>Regenerate</strong> to update.
                    </p>
                </div>
            )}

            {/* Action buttons */}
            <div className="flex gap-2">
                {isExistingLink && (
                    <Button
                        onClick={() => setShowRegenerateForm(true)}
                        variant="outline"
                        className="flex-1"
                    >
                        <RefreshCw className="h-4 w-4 mr-2" />
                        Regenerate
                    </Button>
                )}
                <Button
                    onClick={revokeLink}
                    variant="destructive"
                    className={isExistingLink ? 'flex-1' : 'w-full'}
                    disabled={isRevoking}
                >
                    {isRevoking ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Trash2 className="h-4 w-4 mr-2" />}
                    Revoke
                </Button>
            </div>
        </div>
    );

    // ── Render generate/regenerate form ──
    const renderGenerateForm = () => (
        <div className="flex flex-col gap-4 py-4">
            {showRegenerateForm ? (
                <div className="flex items-start gap-2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-md">
                    <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                    <p className="text-xs text-amber-700 dark:text-amber-400">
                        This will <strong>replace the existing link</strong> with a new one containing the latest content. The old link will stop working immediately.
                    </p>
                </div>
            ) : (
                <>
                    <p className="text-sm text-muted-foreground">
                        By generating a link, anyone with the link will be able to view a snapshot of this note's current content. The contents are encrypted client-side.
                    </p>
                    <div className="flex items-start gap-2 p-3 bg-amber-500/10 border border-amber-500/20 rounded-md">
                        <AlertTriangle className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                        <p className="text-xs text-amber-700 dark:text-amber-400">
                            This creates a <strong>frozen snapshot</strong> of the current content. Future edits to this note will <strong>not</strong> update the shared link.
                        </p>
                    </div>
                </>
            )}

            {renderVisibilitySelector()}

            {/* Link Expiration */}
            <div className="flex flex-col gap-2">
                <label className="text-sm font-medium">Link expiration</label>
                <Select value={expiryOption} onValueChange={(v) => setExpiryOption(v as ExpiryValue)}>
                    <SelectTrigger>
                        <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                        {EXPIRY_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                        ))}
                    </SelectContent>
                </Select>
            </div>

            <div className="flex gap-2">
                {showRegenerateForm && (
                    <Button
                        onClick={() => setShowRegenerateForm(false)}
                        variant="outline"
                        className="flex-1"
                    >
                        Cancel
                    </Button>
                )}
                <Button onClick={generateLink} disabled={isGenerateDisabled} className="flex-1">
                    {isGenerating ? (
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                    ) : showRegenerateForm ? (
                        <RefreshCw className="h-4 w-4 mr-2" />
                    ) : (
                        <Link className="h-4 w-4 mr-2" />
                    )}
                    {showRegenerateForm ? 'Regenerate Link' : 'Generate Secure Link'}
                </Button>
            </div>
        </div>
    );

    // ── Determine which state to render ──
    const renderContent = () => {
        if (checkingExisting) return renderLoading();
        if (sharedLink && !showRegenerateForm) return renderExistingLink();
        return renderGenerateForm();
    };

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-md">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2">
                        <Link className="h-5 w-5" />
                        Share Notebook
                    </DialogTitle>
                    <DialogDescription>
                        Generate a secure, encrypted link to share this note completely privately.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex items-center justify-center p-4 bg-muted/50 rounded-lg">
                    <Lock className="h-4 w-4 mr-2 text-muted-foreground" />
                    <span className="text-sm text-muted-foreground">End-to-End Encrypted Client Side</span>
                </div>

                {renderContent()}
            </DialogContent>
        </Dialog>
    );
}
