import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { User } from '@/api/types';
import { ReauthDialog } from '@/components/ReauthDialog';
import { AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { FormFieldError } from '@/components/ui/form-field-error';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type Reauth = null | { action: 'email'; newEmail: string } | { action: 'delete' };

export interface ReauthProps {
  user: User;
  reauth: Reauth;
  onReauth: (next: Reauth) => void;
}

interface IdentityProps {
  open: boolean;
  user: User;
  actionLabel: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function ConfirmIdentity({ open, user, actionLabel, onClose, onSuccess }: IdentityProps) {
  return (
    <ReauthDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      userEmail={user.email ?? ''}
      actionLabel={actionLabel}
      description={`Please enter your password to confirm you want to ${actionLabel.toLowerCase()}.`}
      onSuccess={onSuccess}
    />
  );
}

interface SectionProps {
  id: string;
  icon: LucideIcon;
  iconClass?: string;
  itemClass?: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}

export function AccordionSection(props: SectionProps) {
  const { id, icon: Icon, iconClass = '', itemClass = 'bg-card', title, subtitle, children } = props;
  return (
    <AccordionItem value={id} className={`border rounded-lg px-4 ${itemClass}`}>
      <AccordionTrigger className="hover:no-underline py-4">
        <div className="flex items-center gap-2">
          <Icon className={`h-5 w-5 ${iconClass}`} />
          <div className="text-left">
            <div className="font-semibold">{title}</div>
            <div className="text-xs text-muted-foreground font-normal">{subtitle}</div>
          </div>
        </div>
      </AccordionTrigger>
      <AccordionContent className="pb-4 pt-1">
        <div id={id} className="space-y-4">
          {children}
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  error?: string | null;
  type?: string;
  required?: boolean;
  hint?: ReactNode;
  children?: ReactNode;
}

export function Field(props: FieldProps) {
  const { id, label, value, onChange, placeholder, error, type = 'text', required = true, hint, children } = props;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        {hint}
      </div>
      <Input
        id={id}
        type={type}
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
        }}
        placeholder={placeholder}
        className={error ? 'border-destructive' : ''}
        required={required}
      />
      <FormFieldError error={error} />
      {children}
    </div>
  );
}
