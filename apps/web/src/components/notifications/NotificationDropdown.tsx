/**
 * @file NotificationDropdown.tsx
 * @description Scrollable notification list panel rendered inside the
 * {@link NotificationBell} popover. Handles marking notifications as read,
 * dismissing them, and navigating to the relevant resource on click.
 *
 * Special handling for `telegram_inbox` notifications: processes the Telegram
 * inbox item into a note (with encryption) before navigating. Updates the
 * notification's reference in the background after processing.
 *
 * Also renders an optional app-update banner at the top of the list, and the agent
 * inbox (sealed notes from AI agents) with an import action and per-item errors.
 *
 * @module components/notifications
 */

import { useState, useRef, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router';
import { Notification } from '@/hooks/useNotifications';
import NotificationItem from './NotificationItem';
import { Button } from '@/components/ui/button';
import { Bot, Check, Inbox, RefreshCw, Trash2, X, Loader2 } from 'lucide-react';
import { useTelegramInbox } from '@/hooks/useTelegramInbox';
import { useAgentInbox, type AgentInbox } from '@/hooks/useAgentInbox';
import type { AgentImportStage } from '@/api/agentInboxApi';
import { useE2ee } from '@/hooks/useE2ee';
import { TELEGRAM_IMPORT_LOCKED_MESSAGE } from '@/api/telegramApi';
import { toast } from 'sonner';

const AGENT_STAGE_LABEL: Record<AgentImportStage, string> = {
  unseal: 'membuka segel',
  payload: 'membaca isi',
  encrypt: 'mengenkripsi',
  insert: 'menyimpan catatan',
  delete: 'menghapus dari inbox',
};

const formatAgentTime = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? iso
    : date.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

/** Information about an available app update passed from {@link NotificationBell}. */
interface AppUpdateInfo {
  available: boolean;
  newVersion: string | null;
  onApply: () => void;
  onDismiss: () => void;
}

/** Props for the {@link NotificationDropdown} component. */
interface NotificationDropdownProps {
  notifications: Notification[];
  onMarkAsRead: (id: string) => Promise<void>;
  onMarkAllAsRead: () => Promise<void>;
  onDismiss: (id: string) => Promise<void>;
  updateNotificationReference: (id: string, refType: string, refId: string, newTitle: string) => Promise<void>;
  onClose: () => void;
  appUpdate?: AppUpdateInfo;
  /** The bell's agent inbox, so its badge and this list share one state. Without it the dropdown loads its own. */
  agentInbox?: AgentInbox;
}

type NotificationPanelProps = NotificationDropdownProps & { agentInbox: AgentInbox };

/**
 * Scrollable notification list panel.
 *
 * Renders up to 20 notifications from {@link useNotifications}, an optional
 * app-update banner, and a "View all" link when the list is truncated. Clicking
 * a notification marks it as read and routes to the relevant resource.
 *
 * `telegram_inbox` notifications trigger async Telegram inbox processing with
 * encryption using refs to avoid stale-closure issues.
 *
 * @param props - {@link NotificationDropdownProps}
 */
const NotificationDropdown = (props: NotificationDropdownProps) =>
  props.agentInbox ? (
    <NotificationPanel {...props} agentInbox={props.agentInbox} />
  ) : (
    <NotificationDropdownWithAgentInbox {...props} />
  );

const NotificationDropdownWithAgentInbox = (props: NotificationDropdownProps) => {
  const agentInbox = useAgentInbox();
  return <NotificationPanel {...props} agentInbox={agentInbox} />;
};

const NotificationPanel = ({
  notifications,
  onMarkAsRead,
  onMarkAllAsRead,
  onDismiss,
  updateNotificationReference,
  onClose,
  appUpdate,
  agentInbox,
}: NotificationPanelProps) => {
  const navigate = useNavigate();
  const [isApplyingUpdate, setIsApplyingUpdate] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);

  const { dek, keyId } = useE2ee();
  const importKeys = useMemo(() => ({ dek, keyId }), [dek, keyId]);
  const { processSingleItem } = useTelegramInbox(importKeys);

  // Ref so the async click handler sees a DEK that arrives while it waits.
  const importKeysRef = useRef(importKeys);
  useEffect(() => { importKeysRef.current = importKeys; }, [importKeys]);

  // Wait for the DEK by polling the ref (up to maxWaitMs)
  const waitForEncryption = async (maxWaitMs = 15000): Promise<boolean> => {
    const interval = 500;
    const maxAttempts = Math.ceil(maxWaitMs / interval);
    for (let i = 0; i < maxAttempts; i++) {
      if (importKeysRef.current.dek && importKeysRef.current.keyId) {
        return true;
      }
      await new Promise((r) => setTimeout(r, interval));
    }
    return false;
  };

  // Navigate based on notification reference type
  const handleNotificationClick = async (notification: Notification) => {

    if (!notification.reference_type || !notification.reference_id) {
      onClose();
      return;
    }

    // Previously processed notification (reference_type = 'note')
    // Open the note directly via event — do not use navigate
    if (notification.reference_type === 'note') {
      onClose();
      window.dispatchEvent(new CustomEvent('satset-notes-refresh', {
        detail: { noteId: notification.reference_id }
      }));
      return;
    }

    if (notification.reference_type === 'telegram_inbox') {
      setProcessingId(notification.id);

      // Tunggu DEK terbuka (max 15 detik, polling via ref)
      const ready = await waitForEncryption(15000);
      if (!ready) {
        setProcessingId(null);
        toast.error(TELEGRAM_IMPORT_LOCKED_MESSAGE);
        return;
      }

      try {
        const newNoteId = await processSingleItem(notification.reference_id);
        setProcessingId(null);

        if (newNoteId) {
          // CRITICAL: Close dropdown and dispatch refresh event IMMEDIATELY
          // before updateNotificationReference, because that call may fail
          // and we don't want it to block the note from opening.
          onClose();
          window.dispatchEvent(new CustomEvent('satset-notes-refresh', {
            detail: { noteId: newNoteId }
          }));

          // Update notification reference in background — non-blocking
          // If this fails, the notification will still work on next click
          // (it will re-process but the inbox item is already deleted)
          updateNotificationReference(notification.id, 'note', newNoteId, 'Catatan Telegram Tersimpan')
            .catch((err) => {
              if (import.meta.env.DEV) {
                 
                console.log('[WARN] Failed to update notification reference:', err);
              }
            });
        } else {
          toast.error('Pesan sudah diproses atau tidak ditemukan.');
        }
      } catch {
        setProcessingId(null);
        toast.error('Gagal memproses catatan Telegram. Silakan coba lagi.');
      }
      return;
    }

    // Close dropdown before navigating for others
    onClose();

    switch (notification.reference_type) {
      case 'achievement':
        navigate('/leaderboard');
        break;
      case 'thread':
      case 'reply':
        navigate(`/community/forum/t/${notification.reference_id}`);
        break;
      default:
        break;
    }
  };

  const handleMarkAllAsRead = async () => {
    await onMarkAllAsRead();
  };

  const handleApplyUpdate = () => {
    setIsApplyingUpdate(true);
    appUpdate?.onApply();
  };

  const hasUnread = notifications.some((n) => !n.is_read);
  const isEmpty = notifications.length === 0 && !appUpdate?.available && agentInbox.count === 0;

  return (
    <div>
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border">
        <h3 className="font-semibold text-sm">Notifikasi</h3>
        {hasUnread && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void handleMarkAllAsRead()}
            className="text-xs h-7 px-2"
          >
            <Check className="w-3 h-3 mr-1" />
            Tandai Semua Dibaca
          </Button>
        )}
      </div>

      {/* Notification List */}
      <div
        className="max-h-[400px] overflow-y-auto overscroll-contain"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {/* App Update notification */}
        {appUpdate?.available && (
          <div
            role="alert"
            className="flex items-center gap-3 px-4 py-3 border-b border-border bg-blue-50 dark:bg-blue-950/40"
          >
            <RefreshCw
              className={`h-5 w-5 text-blue-600 dark:text-blue-400 shrink-0 ${isApplyingUpdate ? 'animate-spin' : ''}`}
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-blue-800 dark:text-blue-200 leading-snug">
                {isApplyingUpdate ? 'Memperbarui...' : 'Versi baru tersedia!'}
              </p>
              {appUpdate.newVersion && !isApplyingUpdate && (
                <p className="text-xs text-blue-600/70 dark:text-blue-400/70 mt-0.5">
                  v{appUpdate.newVersion}
                </p>
              )}
            </div>
            <Button
              size="sm"
              onClick={handleApplyUpdate}
              disabled={isApplyingUpdate}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs px-3 py-1 h-auto shrink-0"
            >
              {isApplyingUpdate ? (
                <>
                  <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                  Updating
                </>
              ) : (
                'Update'
              )}
            </Button>
            {!isApplyingUpdate && (
              <button
                onClick={appUpdate.onDismiss}
                className="p-0.5 rounded-md text-blue-400 hover:text-blue-600 dark:text-blue-500 dark:hover:text-blue-300 transition-colors"
                aria-label="Tutup notifikasi update"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        )}

        {agentInbox.count > 0 && (
          <section aria-label="Inbox agen" className="border-b border-border">
            <div className="flex items-center gap-2 px-4 py-2">
              <Bot className="h-4 w-4 text-primary shrink-0" />
              <p className="flex-1 text-sm font-medium">Inbox agen ({agentInbox.count})</p>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void agentInbox.importAll()}
                disabled={agentInbox.importing}
                className="text-xs h-7 px-2"
              >
                {agentInbox.importing ? (
                  <>
                    <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                    Mengimpor
                  </>
                ) : (
                  'Impor ke catatan'
                )}
              </Button>
            </div>
            <ul role="list" className="divide-y divide-border">
              {agentInbox.items.map((item) => {
                const error = agentInbox.errors[item.id];
                return (
                  <li key={item.id} className="flex items-start gap-3 px-4 py-2">
                    <div className="flex-1 min-w-0">
                      <p className="text-sm leading-snug">Catatan terenkripsi dari agen</p>
                      <p className="text-xs text-foreground/60 mt-0.5">{formatAgentTime(item.created_at)}</p>
                      {error && (
                        <p role="alert" className="text-xs text-red-600 dark:text-red-400 mt-1 break-words">
                          Gagal saat {AGENT_STAGE_LABEL[error.stage]}: {error.reason}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => void agentInbox.discard(item.id)}
                      disabled={agentInbox.importing}
                      className="p-1 rounded-md text-foreground/50 hover:text-red-600 transition-colors shrink-0 disabled:opacity-50 disabled:pointer-events-none"
                      aria-label="Hapus catatan agen ini"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {isEmpty ? (
          <div className="flex flex-col items-center justify-center py-12 px-4 text-center">
            <Inbox className="w-12 h-12 text-foreground/30 mb-3" />
            <p className="text-sm text-foreground/60">Belum ada notifikasi</p>
          </div>
        ) : (
          notifications.length > 0 && (
            <ul role="list" className="divide-y divide-border relative">
              {processingId && (
                <div className="absolute inset-0 bg-background/50 z-10 flex items-center justify-center backdrop-blur-xs transition-all">
                  <div className="flex bg-background shadow-md border px-4 py-2 rounded-full items-center gap-2">
                    <Loader2 className="w-4 h-4 text-primary animate-spin" />
                    <span className="text-sm font-medium">Memproses...</span>
                  </div>
                </div>
              )}
              {notifications.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onMarkAsRead={onMarkAsRead}
                  onDismiss={onDismiss}
                  onClick={() => void handleNotificationClick(notification)}
                />
              ))}
            </ul>
          )
        )}
      </div>

      {notifications.length >= 20 && (
        <div className="p-3 border-t border-border text-center">
          <Link
            to="/app/notifications"
            className="text-xs text-primary hover:underline"
            onClick={onClose}
          >
            Lihat Semua Notifikasi
          </Link>
        </div>
      )}
    </div>
  );
};

export default NotificationDropdown;
