/**
 * @file Shared note viewer — public page for reading encrypted shared notes.
 *
 * @route /s/:token
 * @access Public. The decryption key is provided as a URL fragment (`#k=<base64url>`), which the browser never sends to the server.
 * @exports SharedNoteView — Default page component for decrypting and rendering a shared note.
 * @see src/api/sharedNoteApi.ts for the RPC call that fetches shared note metadata.
 * @see src/utils/sharedNoteCrypto.ts for client-side decryption helpers.
 */
import { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router';
import { supabase } from '@/integrations/supabase/client';
import { sharedNoteApi } from '@/api/sharedNoteApi';
import { decryptContent, importKeyFromHex } from '@/utils/sharedNoteCrypto';
import { deviceKeyStore } from '@/hooks/useE2ee';
import { encryptV3 } from '@/lib/e2ee/keys';
import { markdownToHtml } from '@/utils/markdownConverter';
import DOMPurify from 'dompurify';
import { Loader2, Copy, Download, AlertCircle, FileText, Clock, Shield, Eye, AlertTriangle, LogIn, Users, Lock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { Helmet } from 'react-helmet-async';

// ── Type for RPC response ──
interface SharedNoteRpcRow {
    encrypted_content: string;
    nonce: string;
    created_at: string;
    expires_at: string | null;
    view_count: number;
    visibility: string;
}

// ── Error types for differentiated messages ──
type SharedNoteErrorType =
    | 'no_token'
    | 'no_key'
    | 'rpc_error'
    | 'rate_limited'
    | 'not_found'
    | 'decryption_failed'
    | 'parse_error'
    | 'import_limit'
    | 'auth_required'
    | 'team_access_denied'
    | 'private_access_denied'
    | 'unknown';

interface SharedNoteError {
    type: SharedNoteErrorType;
    message: string;
    detail?: string;
}

const ERROR_MESSAGES: Record<SharedNoteErrorType, { title: string; description: string }> = {
    no_token: {
        title: 'Invalid Link',
        description: 'This link is missing the note identifier. Make sure you copied the full URL.',
    },
    no_key: {
        title: 'Missing Decryption Key',
        description: 'Kunci tidak ada di link. Kunci adalah bagian setelah tanda # (dimulai dengan k=). Pastikan kamu menyalin link secara lengkap.',
    },
    rpc_error: {
        title: 'Server Error',
        description: 'Failed to retrieve the note from the server. This could be a temporary issue — please try again in a moment.',
    },
    rate_limited: {
        title: 'Too Many Requests',
        description: 'This note has been accessed too many times in a short period. Please wait a minute and try again.',
    },
    not_found: {
        title: 'Note Not Found',
        description: 'This note could not be found. It may have been deleted by the owner, or the link may have expired.',
    },
    decryption_failed: {
        title: 'Decryption Failed',
        description: 'The decryption key does not match this note. Make sure you have the correct link with the full key.',
    },
    parse_error: {
        title: 'Content Error',
        description: 'The note content could not be parsed after decryption. The data may be corrupted.',
    },
    import_limit: {
        title: 'Import Limit Reached',
        description: 'You have reached the daily import limit (50 notes per day). Please try again tomorrow.',
    },
    auth_required: {
        title: 'Login Required',
        description: 'This note is shared with a specific group. Please log in to verify your access.',
    },
    team_access_denied: {
        title: 'Team Access Only',
        description: 'This note is only accessible to members of the team it was shared with. If you believe you should have access, contact the note owner.',
    },
    private_access_denied: {
        title: 'Private Note',
        description: 'This note is private and can only be viewed by its owner.',
    },
    unknown: {
        title: 'Note Unavailable',
        description: 'An unexpected error occurred while loading this note. Please try again later.',
    },
};

/** Hex form of the `#k=<base64url>` share key, or null when the link carries none. */
function shareKeyHexFromHash(hash: string): string | null {
    const encoded = new URLSearchParams(hash.replace(/^#/, '')).get('k');
    if (!encoded) return null;
    try {
        const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
        return Array.from(binary, (ch) => ch.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    } catch {
        return null;
    }
}

// ── DOMPurify config ──
const SANITIZE_CONFIG = {
    ALLOWED_TAGS: ['span', 'b', 'strong', 'i', 'em', 'u', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'br', 'p', 'div', 'a'],
    ALLOWED_ATTR: ['href', 'target', 'rel'],
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):)/i,
};

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
        const href = node.getAttribute('href');
        if (href && (href.startsWith('http') || href.startsWith('mailto'))) {
            node.setAttribute('target', '_blank');
            node.setAttribute('rel', 'noopener noreferrer');
        }
    }
});

function getExpiryInfo(expiresAt: string): { text: string; isUrgent: boolean } | null {
    const expiry = new Date(expiresAt);
    const now = new Date();
    const diffMs = expiry.getTime() - now.getTime();

    if (diffMs <= 0) return null;

    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);

    if (diffDays > 7) {
        return { text: `Expires in ${diffDays} days`, isUrgent: false };
    } else if (diffDays >= 1) {
        return { text: `Expires in ${diffDays} day${diffDays > 1 ? 's' : ''}`, isUrgent: diffDays <= 2 };
    } else if (diffHours >= 1) {
        return { text: `Expires in ${diffHours} hour${diffHours > 1 ? 's' : ''}`, isUrgent: true };
    } else {
        const diffMins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
        return { text: `Expires in ${diffMins} minute${diffMins > 1 ? 's' : ''}`, isUrgent: true };
    }
}

/** Get icon for error type */
function getErrorIcon(type: SharedNoteErrorType) {
    switch (type) {
        case 'auth_required': return <LogIn className="h-12 w-12 text-primary mb-4" />;
        case 'team_access_denied': return <Users className="h-12 w-12 text-amber-500 mb-4" />;
        case 'private_access_denied': return <Lock className="h-12 w-12 text-muted-foreground mb-4" />;
        default: return <AlertCircle className="h-12 w-12 text-destructive mb-4" />;
    }
}

/**
 * Shared note viewer page component.
 *
 * Fetches an encrypted shared note by its token from the URL path, extracts
 * the AES-GCM key from the URL fragment (`#k=<base64url>`), decrypts the content
 * client-side using `sharedNoteCrypto`, converts Markdown to sanitised HTML
 * via DOMPurify, and renders it with copy and download actions. Displays
 * differentiated error states for invalid links, missing keys, rate limits,
 * and access control violations.
 *
 * @route /s/:token
 * @returns The SharedNoteView page UI.
 */
export default function SharedNoteView() {
    const { token } = useParams<{ token: string }>();
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<SharedNoteError | null>(null);
    const [noteData, setNoteData] = useState<{ title: string; content: string; type?: string } | null>(null);
    const [createdAt, setCreatedAt] = useState<string | null>(null);
    const [expiresAt, setExpiresAt] = useState<string | null>(null);
    const [viewCount, setViewCount] = useState<number>(0);
    const [visibility, setVisibility] = useState<string>('public');
    const [isImporting, setIsImporting] = useState(false);

    const renderedHtml = useMemo(() => {
        if (!noteData?.content) return '';
        const html = markdownToHtml(noteData.content);
        return DOMPurify.sanitize(html, SANITIZE_CONFIG);
    }, [noteData?.content]);

    const expiryInfo = useMemo(() => {
        if (!expiresAt) return null;
        return getExpiryInfo(expiresAt);
    }, [expiresAt]);

    useEffect(() => {
        async function fetchNote() {
            try {
                if (!token) {
                    setError({ type: 'no_token', message: 'No token provided' });
                    return;
                }

                const keyHex = shareKeyHexFromHash(window.location.hash);
                if (!keyHex) {
                    setError({ type: 'no_key', message: 'No decryption key in URL' });
                    return;
                }

                const { data, error: rpcError } = await sharedNoteApi.getSharedNoteByToken(token) as {
                    data: SharedNoteRpcRow[] | null;
                    error: { message?: string } | null;
                };

                if (rpcError) {
                    console.log('[ERROR]', '[SharedNoteView] RPC error:', rpcError);
                    const msg = rpcError.message || '';

                    if (msg.includes('AUTH_REQUIRED')) {
                        setError({ type: 'auth_required', message: 'Login required' });
                    } else if (msg.includes('TEAM_ACCESS_DENIED')) {
                        setError({ type: 'team_access_denied', message: 'Team access denied' });
                    } else if (msg.includes('PRIVATE_ACCESS_DENIED')) {
                        setError({ type: 'private_access_denied', message: 'Private note' });
                    } else if (msg.includes('RATE_LIMIT_EXCEEDED')) {
                        setError({ type: 'rate_limited', message: 'Rate limit exceeded' });
                    } else if (msg.includes('SHARE_NOT_FOUND')) {
                        setError({ type: 'not_found', message: 'Note not found or expired' });
                    } else {
                        setError({
                            type: 'rpc_error',
                            message: 'RPC call failed',
                            detail: msg,
                        });
                    }
                    return;
                }

                if (!data || data.length === 0) {
                    setError({ type: 'not_found', message: 'Note not found or expired' });
                    return;
                }

                const row = data[0];
                setCreatedAt(row.created_at);
                setExpiresAt(row.expires_at);
                setViewCount(row.view_count);
                setVisibility(row.visibility || 'public');

                let decryptedJson: string;
                try {
                    const key = await importKeyFromHex(keyHex);
                    decryptedJson = await decryptContent(row.encrypted_content, row.nonce, key);
                } catch (decryptErr: unknown) {
                    console.log('[ERROR]', '[SharedNoteView] Decryption failed:', decryptErr);
                    setError({
                        type: 'decryption_failed',
                        message: 'Decryption failed',
                        detail: decryptErr instanceof Error ? decryptErr.message : String(decryptErr),
                    });
                    return;
                }

                let parsed: { title: string; content: string; type?: string };
                try {
                    parsed = JSON.parse(decryptedJson);
                } catch (parseErr: unknown) {
                    console.log('[ERROR]', '[SharedNoteView] Parse failed:', parseErr);
                    setError({
                        type: 'parse_error',
                        message: 'Failed to parse content',
                        detail: parseErr instanceof Error ? parseErr.message : String(parseErr),
                    });
                    return;
                }

                setNoteData(parsed);
            } catch (err: unknown) {
                console.log('[ERROR]', '[SharedNoteView] Unexpected error:', err);
                setError({
                    type: 'unknown',
                    message: err instanceof Error ? err.message : 'Unknown error',
                });
            } finally {
                setLoading(false);
            }
        }

        fetchNote();
    }, [token]);

    const handleCopy = () => {
        if (!noteData) return;
        navigator.clipboard.writeText(noteData.content || "");
        toast.success("Content copied to clipboard!");
    };

    const handleImport = async () => {
        if (!noteData) return;
        try {
            setIsImporting(true);
            const { data: { user } } = await supabase.auth.getUser();

            if (!user) {
                toast.error("Please login first to import this note to your account.");
                navigate('/auth');
                return;
            }

            // The import is re-encrypted with the user's own DEK, so the server only ever stores v3.
            const dek = await deviceKeyStore.get(user.id);
            const { data: keyRows } = await supabase.from('user_keys').select('key_id').eq('user_id', user.id);
            const keyId = (keyRows as Array<{ key_id: string }> | null)?.[0]?.key_id;
            if (!dek || !keyId || !token) {
                toast.error("Buka kunci catatanmu di satset dulu, lalu coba impor lagi.");
                return;
            }

            const { data, error } = await (supabase.rpc as unknown as (fn: string, params: Record<string, unknown>) => Promise<{ data: Record<string, unknown> | null; error: { message?: string } | null }>)('import_shared_note', {
                p_token: token,
                p_title: await encryptV3(noteData.title || 'Imported Shared Note', dek, keyId),
                p_content: await encryptV3(noteData.content || ' ', dek, keyId),
            });

            if (error) {
                if (error.message?.includes('IMPORT_LIMIT_EXCEEDED')) {
                    toast.error("Daily import limit reached (50/day). Please try again tomorrow.");
                    return;
                }
                throw error;
            }

            toast.success("Note imported successfully!");
            const importedId = (data as Record<string, unknown> | null)?.id;
            navigate(typeof importedId === 'string' && importedId ? `/app?note=${encodeURIComponent(importedId)}` : '/app');

        } catch (err: unknown) {
            console.log('[ERROR]', err);
            toast.error(err instanceof Error ? err.message : "Failed to import note");
        } finally {
            setIsImporting(false);
        }
    };

    const handleLoginRedirect = () => {
        // Store the path for redirect after login. The #k= fragment holds the share key,
        // so it is never written to storage.
        sessionStorage.setItem('satset_return_url', window.location.pathname);
        navigate('/auth');
    };

    // ── Loading State ──
    if (loading) {
        return (
            <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
                <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
                <p className="text-muted-foreground">Decrypting note...</p>
            </div>
        );
    }

    // ── Error State (differentiated) ──
    if (error || !noteData) {
        const errorInfo = error ? ERROR_MESSAGES[error.type] : ERROR_MESSAGES.unknown;
        const isAccessError = error?.type === 'auth_required' || error?.type === 'team_access_denied' || error?.type === 'private_access_denied';

        return (
            <div className="min-h-screen bg-background flex flex-col">
                <Helmet>
                    <title>{errorInfo.title} - Satset</title>
                </Helmet>

                {/* Error content */}
                <div className="flex-1 flex flex-col items-center justify-center p-4">
                    {getErrorIcon(error?.type || 'unknown')}
                    <h1 className="text-2xl font-bold mb-2">{errorInfo.title}</h1>
                    <p className="text-muted-foreground text-center max-w-md mb-2">
                        {errorInfo.description}
                    </p>
                    {error?.detail && (
                        <p className="text-xs text-muted-foreground/60 text-center max-w-md font-mono mb-4">
                            {error.detail}
                        </p>
                    )}

                    {/* Contextual action buttons */}
                    <div className="flex gap-3 mt-4">
                        {error?.type === 'auth_required' && (
                            <Button onClick={handleLoginRedirect}>
                                <LogIn className="h-4 w-4 mr-2" />
                                Login to View
                            </Button>
                        )}
                        <Button
                            variant={error?.type === 'auth_required' ? 'outline' : 'default'}
                            onClick={() => navigate('/')}
                        >
                            Return to Home
                        </Button>
                    </div>
                </div>

                {/* Branding CTA for access errors */}
                {isAccessError && (
                    <footer className="border-t bg-card">
                        <div className="container mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                            <div className="flex items-center gap-3">
                                <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                                    <FileText className="h-4 w-4 text-primary" />
                                </div>
                                <div>
                                    <p className="text-sm font-semibold">Satset</p>
                                    <p className="text-xs text-muted-foreground">Encrypted note-taking for teams & individuals</p>
                                </div>
                            </div>
                            <Button variant="outline" size="sm" onClick={() => navigate('/auth')}>
                                Get Started Free
                            </Button>
                        </div>
                    </footer>
                )}
            </div>
        );
    }

    // ── Visibility badge helper ──
    const visibilityBadge = () => {
        if (visibility === 'team') {
            return (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 text-xs font-medium flex items-center gap-1">
                    <Users className="h-3 w-3" />
                    Team
                </span>
            );
        }
        if (visibility === 'private') {
            return (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-xs font-medium flex items-center gap-1">
                    <Lock className="h-3 w-3" />
                    Private
                </span>
            );
        }
        return null;
    };

    // ── Success State ──
    return (
        <div className="min-h-screen bg-background flex flex-col">
            <Helmet>
                <title>{noteData.title ? `${noteData.title} - Shared Note` : 'Shared Note - Satset'}</title>
            </Helmet>

            {/* Header */}
            <header className="border-b bg-card sticky top-0 z-10">
                <div className="container mx-auto px-4 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <FileText className="h-5 w-5 text-primary" />
                        <span className="font-semibold truncate max-w-[200px] sm:max-w-md">
                            {noteData.title || 'Untitled Note'}
                        </span>
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-muted text-muted-foreground text-xs font-medium">
                            Read Only
                        </span>
                        {visibilityBadge()}
                    </div>
                    <div className="flex items-center gap-2">
                        <Button variant="outline" size="sm" onClick={handleCopy}>
                            <Copy className="h-4 w-4 mr-2" />
                            <span className="hidden sm:inline">Copy</span>
                        </Button>
                        <Button size="sm" onClick={handleImport} disabled={isImporting}>
                            {isImporting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Download className="h-4 w-4 mr-2" />}
                            <span className="hidden sm:inline">Import to Satset</span>
                        </Button>
                    </div>
                </div>
            </header>

            {/* Expiry Warning Banner */}
            {expiryInfo?.isUrgent && (
                <div className="bg-amber-500/10 border-b border-amber-500/20">
                    <div className="container mx-auto px-4 py-2 flex items-center gap-2 text-amber-600 dark:text-amber-400">
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                        <span className="text-sm font-medium">{expiryInfo.text} — save or import this note before it becomes unavailable.</span>
                    </div>
                </div>
            )}

            {/* Content */}
            <main className="flex-1 container mx-auto px-4 py-8">
                <div className="max-w-3xl mx-auto bg-card border rounded-lg p-6 sm:p-10 shadow-xs">
                    <h1 className="text-3xl font-bold mb-4 pb-4 border-b">
                        {noteData.title || 'Untitled Note'}
                    </h1>

                    {/* Metadata Bar */}
                    <div className="flex flex-wrap items-center gap-4 mb-6 text-xs text-muted-foreground">
                        <div className="flex items-center gap-1">
                            <Shield className="h-3 w-3" />
                            <span>End-to-End Encrypted</span>
                        </div>
                        {createdAt && (
                            <div className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                <span>Shared {new Date(createdAt).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })}</span>
                            </div>
                        )}
                        {viewCount > 0 && (
                            <div className="flex items-center gap-1">
                                <Eye className="h-3 w-3" />
                                <span>{viewCount} view{viewCount !== 1 ? 's' : ''}</span>
                            </div>
                        )}
                        {expiryInfo && !expiryInfo.isUrgent && (
                            <div className="flex items-center gap-1">
                                <Clock className="h-3 w-3" />
                                <span>{expiryInfo.text}</span>
                            </div>
                        )}
                        {visibility !== 'public' && (
                            <div className="flex items-center gap-1">
                                {visibility === 'team' ? <Users className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                                <span>{visibility === 'team' ? 'Team access' : 'Private'}</span>
                            </div>
                        )}
                    </div>

                    {/* Rendered Content */}
                    {renderedHtml ? (
                        <div
                            className="prose prose-sm sm:prose-base dark:prose-invert max-w-none [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0 [&_h1]:text-4xl [&_h1]:font-bold [&_h1]:mt-6 [&_h1]:mb-4 [&_h2]:text-3xl [&_h2]:font-bold [&_h2]:mt-5 [&_h2]:mb-3 [&_h3]:text-2xl [&_h3]:font-bold [&_h3]:mt-4 [&_h3]:mb-2 [&_h4]:text-xl [&_h4]:font-bold [&_h4]:mt-3 [&_h4]:mb-2 [&_a]:text-blue-500 [&_a]:underline [&_a]:hover:text-blue-600"
                            dangerouslySetInnerHTML={{ __html: renderedHtml }}
                        />
                    ) : (
                        <p className="text-muted-foreground italic">No content</p>
                    )}
                </div>
            </main>

            {/* Branding CTA Footer */}
            <footer className="border-t bg-card/50 mt-auto">
                <div className="container mx-auto px-4 py-6 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center">
                            <FileText className="h-4 w-4 text-primary" />
                        </div>
                        <div>
                            <p className="text-sm font-semibold">Satset</p>
                            <p className="text-xs text-muted-foreground">Create your own encrypted notes — try for free</p>
                        </div>
                    </div>
                    <Button variant="outline" size="sm" onClick={() => navigate('/auth')}>
                        Get Started Free
                    </Button>
                </div>
            </footer>
        </div>
    );
}
