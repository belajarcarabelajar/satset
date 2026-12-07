import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { Helmet } from 'react-helmet-async';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { useCloudNotes } from '@/hooks/useCloudNotes';
import { AccountSections, UsageCard } from './profile/AccountSections';
import { DeleteAccount } from './profile/DeleteAccount';
import { BackupButton } from './profile/NotesBackup';
import { ProfileInfoForm } from './profile/ProfileInfoForm';
import type { Reauth } from './profile/SectionParts';

const PAGE_URL = 'https://satset.belajarcarabelajar.com/profile';
const TITLE = 'Profile Settings - Satset Note-taking';
const DESCRIPTION =
  'Kelola pengaturan akun Satset Note-taking Anda: update profil, ubah password, backup catatan, dan lainnya.';
const IMAGE =
  'https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png';
// Open Graph and Twitter carry the same url, title, description and image.
const SHARED_META = [
  ['url', PAGE_URL],
  ['title', TITLE],
  ['description', DESCRIPTION],
  ['image', IMAGE],
];
const OPEN_GRAPH = [['type', 'website'], ...SHARED_META, ['locale', 'id_ID']];
const TWITTER = [['card', 'summary_large_image'], ...SHARED_META, ['creator', '@belajarcarabelajar']];

const NAV = [
  ['Profil', 'profile-info'],
  ['Penggunaan', 'usage-limits'],
  ['Email', 'email-settings'],
  ['Password', 'password-settings'],
  ['Backup', 'backup-notes'],
  ['Tema', 'theme-settings'],
  ['Integrasi', 'integrations'],
  ['Undangan', 'invite-user'],
  ['Billing', 'billing-subscription'],
];

function PageHead() {
  return (
    <Helmet>
      <title>{TITLE}</title>
      <meta name="description" content={DESCRIPTION} />
      <link rel="canonical" href={PAGE_URL} />
      <meta name="robots" content="noindex, nofollow" />
      {OPEN_GRAPH.map(([key, content]) => (
        <meta key={key} property={`og:${key}`} content={content} />
      ))}
      {TWITTER.map(([key, content]) => (
        <meta key={key} name={`twitter:${key}`} content={content} />
      ))}
    </Helmet>
  );
}

function QuickNav() {
  return (
    <div className="sticky top-0 z-10 bg-gray-50/95 dark:bg-gray-900/95 backdrop-blur-xs -mx-4 px-4 sm:static sm:bg-transparent sm:backdrop-blur-none sm:px-0 mb-4">
      <div className="relative">
        <nav className="flex gap-2 overflow-x-auto pb-2 pt-3 scrollbar-none">
          {NAV.map(([label, id]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="shrink-0 text-xs px-3 py-1.5 rounded-full border bg-white dark:bg-gray-800 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors whitespace-nowrap"
            >
              {label}
            </button>
          ))}
          <div className="w-4 shrink-0 sm:hidden"></div>
        </nav>
        <div className="absolute right-0 top-0 bottom-2 w-12 bg-linear-to-l from-gray-50 dark:from-gray-900 to-transparent pointer-events-none sm:hidden"></div>
      </div>
    </div>
  );
}

function PageHeader() {
  const navigate = useNavigate();
  return (
    <div className="flex items-center gap-4 mb-8 landscape:mb-4">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => {
          void navigate('/app');
        }}
        className="h-10 w-10"
      >
        <ArrowLeft className="h-4 w-4" />
      </Button>
      <div>
        <h1 className="text-3xl font-bold">Profile Settings</h1>
        <p className="text-gray-600 dark:text-gray-400">Manage your account settings and preferences</p>
      </div>
    </div>
  );
}

const Profile = () => {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();
  const { notes, getAllNotesForExport } = useCloudNotes();
  const [reauth, setReauth] = useState<Reauth>(null);
  useEffect(() => {
    if (!user && !isLoading) void navigate('/auth');
  }, [user, isLoading, navigate]);
  if (!user) return null;
  return (
    <>
      <PageHead />
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="container mx-auto px-4 py-8 landscape:py-4">
          <div className="max-w-2xl mx-auto">
            <PageHeader />
            <QuickNav />
            <div className="space-y-6">
              <ProfileInfoForm user={user} />
              <UsageCard />
              <AccountSections
                user={user}
                reauth={reauth}
                onReauth={setReauth}
                backup={<BackupButton notes={notes} getAllNotes={getAllNotesForExport} />}
              />
              <DeleteAccount user={user} reauth={reauth} onReauth={setReauth} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Profile;
