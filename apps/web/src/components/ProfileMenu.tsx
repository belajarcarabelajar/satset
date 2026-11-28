/**
 * @file ProfileMenu.tsx
 * @description Avatar-triggered dropdown menu in the top-right corner of the
 * application toolbar.  Provides quick links to all major user-facing sections:
 * account settings, analytics, integrations, community, help, and legal pages,
 * as well as logout and force-update actions.
 *
 * Key exports:
 * - `ProfileMenu` (default) — avatar button + dropdown menu
 *
 * Related modules:
 * - `@/hooks/useSupabaseAuth` — current user and `signOut`
 * - `@/hooks/useSubscription` — `isTeam` flag for conditional Team Dashboard link
 * - `@/lib/appVersion` — `clearAllCachesAndReload` for force-update
 */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useSupabaseAuth } from '@/hooks/useSupabaseAuth';
import { useSubscription } from '@/hooks/useSubscription';
import { supabase } from '@/integrations/supabase/client';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Settings,
  LogOut,
  Info,
  BookOpen,
  BarChart3,
  Keyboard,
  Play,
  FileText,
  HelpCircle,
  Shield,
  History,
  Activity,
  Lock,
  Scale,
  Trophy,
  Users,
  Compass,
  RefreshCw,
  Crown,
  Newspaper,
} from 'lucide-react';
import { toast } from 'sonner';
import { clearAllCachesAndReload } from '@/lib/appVersion';

/** Props for {@link ProfileMenu}. */
interface ProfileMenuProps {
  /** Optional logout handler; if omitted, the component navigates to `/auth`. */
  onLogout?: () => void;
}

/**
 * Avatar button and dropdown navigation menu shown in the application toolbar.
 *
 * The avatar is resolved from (in priority order):
 * 1. Custom avatar stored in the `profiles` table
 * 2. `avatar_url` from Google OAuth user metadata
 * 3. `picture` field from Google OAuth
 * 4. Initials fallback (first character of display name)
 *
 * Real-time avatar updates are received via a Supabase Postgres channel
 * (`profile-avatar-toolbar`) so changes made in other tabs are immediately
 * reflected without a page reload.
 *
 * @param props - See {@link ProfileMenuProps}.
 */
const ProfileMenu = ({ onLogout }: ProfileMenuProps) => {
  const { user, signOut } = useSupabaseAuth();
  const { isTeam } = useSubscription();
  const navigate = useNavigate();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  // Fetch avatar and subscribe to real-time updates
  useEffect(() => {
    if (!user) return;

    // Avatar resolution cascade — try each source in priority order:
    // 1. Custom avatar uploaded to profiles table
    // 2. avatar_url from Google OAuth (user_metadata)
    // 3. picture field from Google OAuth (alternative)
    // 4. Fallback: show initials (no avatar)
    const resolveAvatar = (profileAvatarUrl?: string | null) => {
      if (profileAvatarUrl) {
        setAvatarUrl(profileAvatarUrl);
        return;
      }
      if (user.user_metadata?.avatar_url) {
        setAvatarUrl(user.user_metadata.avatar_url);
        return;
      }
      if (user.user_metadata?.picture) {
        setAvatarUrl(user.user_metadata.picture);
        return;
      }
      setAvatarUrl(null);
    };

    // Initial fetch
    const fetchAvatar = async () => {
      try {
        const { data } = await supabase
          .from('profiles')
          .select('avatar_url')
          .eq('id', user.id)
          .single();
        resolveAvatar(data?.avatar_url);
      } catch {
        resolveAvatar(null);
      }
    };

    fetchAvatar();

    // Real-time subscription: reflects avatar changes made in other tabs or
    // devices instantly. The channel is cleaned up on unmount via removeChannel.
    const channel = supabase
      .channel('profile-avatar-toolbar')
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'profiles',
          filter: `id=eq.${user.id}`,
        },
        (payload) => {
          resolveAvatar(payload.new?.avatar_url);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user]);

  const handleProfileClick = () => navigate('/app/profile');
  const handleStatsClick = () => navigate('/app/stats');
  const handleUsageClick = () => navigate('/app/usage');
  const handleLeaderboardClick = () => navigate('/app/leaderboard');
  const handleCommunityClick = () => navigate('/app/community');
  const handleTeamClick = () => navigate('/app/team');

  const handleShortcutsClick = () => navigate('/app/shortcuts');
  const handleDemoClick = () => navigate('/demo');
  const handleBlogClick = () => window.open('https://satset.belajarcarabelajar.com/blog', '_blank');

  const handleRestartTour = () => {
    window.dispatchEvent(new Event('satset-restart-tour'));
  };

  const handlePrinciplesClick = () => navigate('/satset-principles');
  const handleGuideClick = () => navigate('/beginner-guide');
  const handleHelpClick = () => navigate('/help');

  const handleChangelogClick = () => navigate('/changelog');
  const handleStatusClick = () => navigate('/status');
  const handleSecurityClick = () => navigate('/security');

  const handlePrivacyClick = () => navigate('/privacy');
  const handleTermsClick = () => navigate('/terms');
  const handleAboutClick = () => navigate('/about');

  // Phase 5: Force update — nuclear cache clear + reload
  const handleForceUpdate = async () => {
    toast.info('Memperbarui aplikasi...');
    await clearAllCachesAndReload();
  };

  const handleLogout = async () => {
    // The parent owns the whole logout (push, confirm, clear, signOut,
    // navigate); signing out here first would make its push fail.
    if (onLogout) {
      onLogout();
      return;
    }
    setIsLoggingOut(true);
    try {
      await signOut();
      navigate('/auth');
      toast.success('Logged out successfully');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      toast.error('Failed to logout: ' + message);
    } finally {
      setIsLoggingOut(false);
    }
  };

  const displayName = user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'User';
  const initials = displayName.charAt(0).toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="h-8 w-8 rounded-full overflow-hidden shrink-0 ring-offset-background transition-opacity hover:opacity-80 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          title="Profile Menu"
          aria-label="Profile Menu"
        >
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName}
              className="h-full w-full object-cover"
              referrerPolicy="no-referrer"
              onError={() => setAvatarUrl(null)}
              loading="lazy"
              width={32}
              height={32}
            />
          ) : (
            <div className="h-full w-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-semibold select-none">
              {initials}
            </div>
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56 max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-start gap-2 p-2">
          {/* Mini avatar in dropdown header */}
          <div className="h-8 w-8 rounded-full overflow-hidden shrink-0">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={displayName}
                className="h-full w-full object-cover"
                referrerPolicy="no-referrer"
                loading="lazy"
                width={32}
                height={32}
              />
            ) : (
              <div className="h-full w-full bg-primary text-primary-foreground flex items-center justify-center text-xs font-semibold select-none">
                {initials}
              </div>
            )}
          </div>
          <div className="flex flex-col space-y-1">
            <p className="text-sm font-medium leading-none truncate max-w-[160px]">{displayName}</p>
            <p className="text-xs leading-none text-muted-foreground truncate max-w-[160px]">
              {user?.email}
            </p>
          </div>
        </div>

        <DropdownMenuSeparator />

        {/* Account & Personal */}
        <DropdownMenuItem onClick={handleProfileClick}>
          <Settings className="mr-2 h-4 w-4" />
          Profile Settings
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleStatsClick}>
          <BarChart3 className="mr-2 h-4 w-4" />
          Personal Analytics
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleUsageClick}>
          <Activity className="mr-2 h-4 w-4" />
          Usage & Limits
        </DropdownMenuItem>

        {isTeam && (
          <DropdownMenuItem onClick={handleTeamClick}>
            <Crown className="mr-2 h-4 w-4 text-amber-500" />
            Team Dashboard
          </DropdownMenuItem>
        )}

        <DropdownMenuItem onClick={handleLeaderboardClick}>
          <Trophy className="mr-2 h-4 w-4" />
          Leaderboard
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleCommunityClick}>
          <Users className="mr-2 h-4 w-4" />
          Community
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {/* Tools & Features */}
        <DropdownMenuItem onClick={handleShortcutsClick}>
          <Keyboard className="mr-2 h-4 w-4" />
          Keyboard Shortcuts
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleDemoClick}>
          <Play className="mr-2 h-4 w-4" />
          Interactive Demo
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleRestartTour} className="hidden lg:flex">
          <Compass className="mr-2 h-4 w-4" />
          Mulai Tur Panduan
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {/* Information & Learning */}
        <DropdownMenuItem onClick={handleBlogClick}>
          <Newspaper className="mr-2 h-4 w-4" />
          Satset Blog
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleAboutClick}>
          <Info className="mr-2 h-4 w-4" />
          About Creator
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handlePrinciplesClick}>
          <FileText className="mr-2 h-4 w-4" />
          Satset Principles
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleGuideClick}>
          <BookOpen className="mr-2 h-4 w-4" />
          Panduan Pemula
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleHelpClick}>
          <HelpCircle className="mr-2 h-4 w-4" />
          Help Center
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {/* System & Updates */}
        <DropdownMenuItem onClick={handleSecurityClick}>
          <Shield className="mr-2 h-4 w-4" />
          Security
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleChangelogClick}>
          <History className="mr-2 h-4 w-4" />
          Changelog
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleStatusClick}>
          <Activity className="mr-2 h-4 w-4" />
          System Status
        </DropdownMenuItem>
        {/* Phase 5: Force app update — nuclear cache clear + SW unregister + reload */}
        <DropdownMenuItem onClick={handleForceUpdate}>
          <RefreshCw className="mr-2 h-4 w-4" />
          Paksa Pembaruan Aplikasi
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        {/* Legal */}
        <DropdownMenuItem onClick={handlePrivacyClick}>
          <Lock className="mr-2 h-4 w-4" />
          Privacy Policy
        </DropdownMenuItem>
        <DropdownMenuItem onClick={handleTermsClick}>
          <Scale className="mr-2 h-4 w-4" />
          Terms of Service
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <DropdownMenuItem
          onClick={handleLogout}
          disabled={isLoggingOut}
          className="text-red-600 focus:text-red-600"
        >
          <LogOut className="mr-2 h-4 w-4" />
          {isLoggingOut ? 'Logging out...' : 'Logout'}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default ProfileMenu;
