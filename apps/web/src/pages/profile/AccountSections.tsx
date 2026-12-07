import type { ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { Activity, CreditCard, Download, MessageCircle, Palette, Plug, Trophy, UserPlus, type LucideIcon } from 'lucide-react';
import { ThemeToggle } from '@/components/ThemeToggle';
import { Accordion } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { InviteForm } from './InviteForm';
import type { User } from '@/api/types';
import { AccordionSection } from './SectionParts';
import { SecurityForms } from './SecurityForms';

interface LinkProps {
  to: string;
  icon: LucideIcon;
  label: string;
  className: string;
  outline?: boolean;
}

function LinkButton({ to, icon: Icon, label, className, outline = false }: LinkProps) {
  const navigate = useNavigate();
  return (
    <Button
      type="button"
      variant={outline ? 'outline' : 'default'}
      className={className}
      onClick={() => {
        void navigate(to);
      }}
    >
      <Icon className="h-4 w-4 mr-2" />
      {label}
    </Button>
  );
}

interface Section {
  id: string;
  icon: LucideIcon;
  iconClass: string;
  itemClass: string;
  title: string;
  subtitle: string;
  text: string;
  body: ReactNode;
}

// The accordion items after backup, in page order; each is a short text and one control.
const SECTIONS: Section[] = [
  {
    id: 'leaderboard',
    icon: Trophy,
    iconClass: 'text-amber-600',
    itemClass: 'bg-linear-to-r from-amber-50 to-orange-50 dark:from-amber-950/30 dark:to-orange-950/30 border-amber-200 dark:border-amber-800',
    title: 'Leaderboard',
    subtitle: 'Rankings & Achievements',
    text: 'Lihat ranking kamu di antara penulis Satset lainnya, kumpulkan achievement badges, dan selesaikan tantangan mingguan untuk mendapatkan XP.',
    body: <LinkButton to="/app/leaderboard" icon={Trophy} label="Buka Leaderboard" className="bg-amber-600 hover:bg-amber-700 text-white" />,
  },
  {
    id: 'forum',
    icon: MessageCircle,
    iconClass: 'text-blue-600',
    itemClass: 'bg-linear-to-r from-blue-50 to-cyan-50 dark:from-blue-950/30 dark:to-cyan-950/30 border-blue-200 dark:border-blue-800',
    title: 'Forum Komunitas',
    subtitle: 'Diskusi & Tanya Jawab',
    text: 'Bergabung dengan komunitas Satset untuk diskusi, tanya jawab, dan berbagi ide tentang produktivitas dan note-taking.',
    body: <LinkButton to="/app/community/forum" icon={MessageCircle} label="Buka Forum" className="bg-blue-600 hover:bg-blue-700 text-white" />,
  },
  {
    id: 'theme-settings',
    icon: Palette,
    iconClass: 'text-indigo-600',
    itemClass: 'bg-linear-to-r from-indigo-50 to-violet-50 dark:from-indigo-950/30 dark:to-violet-950/30 border-indigo-200 dark:border-indigo-800',
    title: 'Tema Tampilan',
    subtitle: 'Dark / Light Mode',
    text: 'Pilih antara mode terang, gelap, atau ikuti pengaturan sistem operasi kamu secara otomatis.',
    body: <ThemeToggle />,
  },
  {
    id: 'integrations',
    icon: Plug,
    iconClass: 'text-violet-600',
    itemClass: 'bg-card border-violet-200 dark:border-violet-800',
    title: 'External Integrations',
    subtitle: 'Obsidian, Telegram & API',
    text: 'Sinkronkan catatan ke Obsidian, kirim catatan via Telegram, atau hubungkan alat eksternal menggunakan API keys. Diperlukan paket Pro atau Team.',
    body: (
      <LinkButton
        to="/app/integrations"
        icon={Plug}
        label="Manage Integrations"
        outline
        className="border-violet-300 text-violet-700 hover:bg-violet-50 dark:border-violet-700 dark:text-violet-300 dark:hover:bg-violet-950"
      />
    ),
  },
  {
    id: 'invite-user',
    icon: UserPlus,
    iconClass: 'text-green-600',
    itemClass: 'bg-card border-green-200 dark:border-green-800',
    title: 'Undang Pengguna',
    subtitle: 'Kirim undangan teman',
    text: 'Masukkan email teman Anda. Mereka akan menerima email undangan untuk membuat akun.',
    body: <InviteForm />,
  },
  {
    id: 'billing-subscription',
    icon: CreditCard,
    iconClass: 'text-emerald-600',
    itemClass: 'bg-linear-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/30 dark:to-teal-950/30 border-emerald-200 dark:border-emerald-800',
    title: 'Billing & Subscription',
    subtitle: 'Manage plan & payment',
    text: 'Kelola paket langganan, status pembayaran, dan detail billing akun Anda.',
    body: <LinkButton to="/app/billing" icon={CreditCard} label="Buka Billing" className="bg-emerald-600 hover:bg-emerald-700 text-white" />,
  },
];

const OPEN_SECTIONS = ['email-settings', 'password-settings', 'encryption-settings', 'backup-notes', ...SECTIONS.map((s) => s.id)];

export function UsageCard() {
  return (
    <Card id="usage-limits">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Activity className="h-5 w-5" />
          Penggunaan & Limit
        </CardTitle>
        <CardDescription>Lacak penggunaan fitur dan kuota paket Anda saat ini</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">
          Pantau pemakaian generasi AI, transkripsi suara, dan sisa limit langganan Anda.
        </p>
        <LinkButton to="/app/usage" icon={Activity} label="Buka Halaman Penggunaan" outline className="w-full sm:w-auto" />
      </CardContent>
    </Card>
  );
}

export function AccountSections({ user, backup }: { user: User; backup: ReactNode }) {
  return (
    <Accordion type="multiple" defaultValue={OPEN_SECTIONS} className="w-full space-y-4">
      <SecurityForms user={user} />
      <AccordionSection
        id="backup-notes"
        icon={Download}
        iconClass="text-blue-600"
        itemClass="bg-linear-to-r from-blue-50 to-cyan-50 dark:from-blue-950/30 dark:to-cyan-950/30 border-blue-200 dark:border-blue-800"
        title="Backup Notes"
        subtitle="Download all notes"
      >
        <p className="text-sm text-gray-600 dark:text-gray-400">
          Export all your active notes to a plain text file. The backup includes note titles, content, labels, and
          creation dates.
        </p>
        {backup}
      </AccordionSection>
      {SECTIONS.map(({ text, body, ...section }) => (
        <AccordionSection key={section.id} {...section}>
          <p className="text-sm text-gray-600 dark:text-gray-400">{text}</p>
          {body}
        </AccordionSection>
      ))}
    </Accordion>
  );
}
