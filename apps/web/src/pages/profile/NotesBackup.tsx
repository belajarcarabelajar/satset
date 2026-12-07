import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { getFormattedDate, type Note } from '@/hooks/useNotes';
import { downloadBlob } from '@/lib/pake-utils';

const RULE = '='.repeat(60);
const THIN = '─'.repeat(60);
const DASH = '-'.repeat(40);

function noteBlock(note: Note, index: number, total: number): string {
  const labels = note.labels?.length ? [`Labels: ${note.labels.join(', ')}\n`] : [];
  const lines = [
    `\n${THIN}`,
    `NOTE ${String(index + 1)} of ${String(total)}`,
    `${THIN}\n`,
    `Title: ${note.title || 'Untitled Note'}\n`,
    ...labels,
    `Created: ${getFormattedDate(note.timestamp)}\n`,
    'Content:',
    DASH,
    note.content || '(Empty note)',
    DASH,
  ];
  return `${lines.join('\n')}\n`;
}

function backupText(notes: Note[]): string {
  const head = [
    RULE,
    '           SATSET NOTES BACKUP',
    RULE,
    '',
    `Backup Date: ${getFormattedDate(Date.now())}`,
    `Total Notes: ${String(notes.length)}`,
    RULE,
    '',
  ].join('\n');
  const body = notes.map((note, i) => noteBlock(note, i, notes.length)).join('');
  return `${head}\n${body}\n\n${RULE}\n           END OF BACKUP\n${RULE}\n`;
}

async function backupNotes(getAllNotes: () => Promise<Note[]>) {
  toast.info('Fetching all notes for complete backup...');
  const all = await getAllNotes();
  if (all.length === 0) {
    toast.error('No notes available to backup');
    return;
  }
  const active = all.filter((note) => !note.archived);
  if (active.length === 0) {
    toast.error('No active notes to backup');
    return;
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, -5);
  const blob = new Blob([backupText(active)], { type: 'text/plain;charset=utf-8' });
  downloadBlob(blob, `satset_notes_backup_${stamp}.txt`);
  toast.success(`Successfully backed up ${String(active.length)} notes`);
}

interface BackupProps {
  notes: Note[];
  getAllNotes: () => Promise<Note[]>;
}

export function BackupButton({ notes, getAllNotes }: BackupProps) {
  const [busy, setBusy] = useState(false);
  const start = () => {
    setBusy(true);
    backupNotes(getAllNotes)
      .catch((error: unknown) => {
        toast.error(`Failed to create backup: ${error instanceof Error ? error.message : String(error)}`);
      })
      .finally(() => {
        setBusy(false);
      });
  };
  return (
    <Button type="button" onClick={start} disabled={busy || notes.length === 0}>
      {busy ? 'Creating Backup...' : 'Download Backup'}
    </Button>
  );
}
