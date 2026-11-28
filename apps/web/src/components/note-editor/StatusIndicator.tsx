/**
 * @file StatusIndicator.tsx
 * @description Compact status badge shown in the note editor toolbar.
 * Derives a single {@link StatusType} from the various boolean loading/error
 * flags passed as props and renders the appropriate icon with an accessible
 * `aria-label` and `title` tooltip.
 *
 * Priority order (highest first): error → offline → generating-title →
 * generating-labels → saving → idle.
 *
 * @module components/note-editor
 */

import { CheckCircle2, Loader2, AlertCircle, CloudOff } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Discriminated union representing all possible editor status states.
 * Used internally to select the correct icon and label.
 */
type StatusType = 'idle' | 'saving' | 'generating-title' | 'generating-labels' | 'syncing' | 'error' | 'offline';

/** Props for the {@link StatusIndicator} component. */
interface StatusIndicatorProps {
  /** Whether an AI title is currently being generated. */
  isGeneratingTitle: boolean;
  /** Whether AI labels are currently being generated. */
  isGeneratingLabels: boolean;
  /** Whether a note save is currently in progress. */
  isSaving?: boolean;
  /** Whether the user is offline (no network connectivity). */
  isOffline?: boolean;
  /** Whether the last operation produced an error. */
  hasError?: boolean;
  /** Additional CSS class names for the outer container. */
  className?: string;
}

/**
 * StatusIndicator renders a small icon badge that reflects the current
 * operational state of the note editor: idle (✓), saving (spinner),
 * generating AI content (spinner), offline (cloud-off), or error (alert).
 */
const StatusIndicator = ({
  isGeneratingTitle,
  isGeneratingLabels,
  isSaving = false,
  isOffline = false,
  hasError = false,
  className
}: StatusIndicatorProps) => {
  const getStatus = (): { type: StatusType; label: string } => {
    if (hasError) {
      return { type: 'error', label: 'Error occurred' };
    }
    if (isOffline) {
      return { type: 'offline', label: 'Offline' };
    }
    if (isGeneratingTitle) {
      return { type: 'generating-title', label: 'Generating title...' };
    }
    if (isGeneratingLabels) {
      return { type: 'generating-labels', label: 'Generating labels...' };
    }
    if (isSaving) {
      return { type: 'syncing', label: 'Saving...' };
    }
    return { type: 'idle', label: 'All changes saved' };
  };

  const status = getStatus();

  const getIcon = () => {
    switch (status.type) {
      case 'error':
        return <AlertCircle className="h-4 w-4 text-red-500" />;
      case 'offline':
        return <CloudOff className="h-4 w-4 text-amber-500" />;
      case 'generating-title':
      case 'generating-labels':
      case 'syncing':
        return <Loader2 className="h-4 w-4 animate-spin text-blue-500" />;
      case 'idle':
      default:
        return <CheckCircle2 className="h-4 w-4 text-green-500" />;
    }
  };

  return (
    <div
      className={cn(
        "flex items-center px-1.5 py-1 rounded-md transition-all duration-200",
        "bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-700",
        className
      )}
      title={status.label}
      aria-label={status.label}
    >
      {getIcon()}
    </div>
  );
};

export default StatusIndicator;
