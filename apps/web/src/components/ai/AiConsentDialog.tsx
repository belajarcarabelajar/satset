import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { securityClaims } from '@/content/securityClaims';

interface AiConsentDialogProps {
  open: boolean;
  /** Called once with the user's answer; closing the dialog any other way counts as a refusal. */
  onDecision: (agreed: boolean) => void;
  /** Defaults to the note consent; the photo consent passes its own title and text. */
  title?: string;
  description?: string;
}

/** Asks once per device before note content (or, with its own text, a photo) is sent to the AI provider. */
export function AiConsentDialog({
  open,
  onDecision,
  title = 'Kirim isi catatan ke penyedia AI?',
  description = securityClaims.limits.ai,
}: AiConsentDialogProps) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onDecision(false);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Batal</AlertDialogCancel>
          <AlertDialogAction onClick={() => onDecision(true)}>Setuju dan lanjutkan</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
