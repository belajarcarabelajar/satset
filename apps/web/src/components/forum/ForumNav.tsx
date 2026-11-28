/**
 * @file ForumNav.tsx
 * @description Sidebar and mobile navigation for the community forum.
 * Fetches forum categories from Supabase and renders them as navigation
 * items. On desktop a sticky sidebar is shown; on mobile a horizontally
 * scrollable pill row is shown instead.
 *
 * Internally uses `useNavigate` / `useLocation` from React Router to
 * highlight the active route and navigate on button press.
 *
 * @module components/forum
 */

import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router';
import { Home, Edit, Trophy, Award } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { cn } from '@/lib/utils';

/** Shape of a forum category row returned by Supabase. */
interface ForumCategory {
  id: string;
  name: string;
  slug: string;
  color: string;
  icon: string;
  thread_count: number;
  sort_order: number;
}

/** Tailwind background-colour classes keyed by category colour name. */
const COLOR_DOTS: Record<string, string> = {
  orange: 'bg-orange-500',
  blue: 'bg-blue-500',
  red: 'bg-red-500',
  purple: 'bg-purple-500',
  green: 'bg-green-500',
  yellow: 'bg-yellow-500',
};

/**
 * Forum navigation component.
 *
 * Fetches `forum_categories` from Supabase on mount and renders:
 * - A sticky desktop sidebar with "Menu", "Kategori", and "Lainnya" sections.
 * - A horizontally-scrollable mobile pill row with category filters.
 *
 * Active route highlighting is derived from `location.pathname` and
 * `location.search`.
 */
const ForumNav = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [categories, setCategories] = useState<ForumCategory[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCategories = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('forum_categories')
        .select('id, name, slug, color, icon, thread_count, sort_order')
        .order('sort_order');

      if (error) throw error;
      setCategories(data || []);
    } catch (error) {
      if (import.meta.env.DEV) {
         
        console.log("[ERROR]", 'Error fetching categories:', error);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const isActive = (path: string) => {
    return location.pathname === path;
  };

  const isCategoryActive = (slug: string) => {
    return location.pathname === `/app/community/forum/c/${slug}`;
  };

  const handleNavigation = (path: string) => {
    navigate(path);
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden md:block w-64 shrink-0">
        <div className="sticky top-20 bg-card border border-border rounded-lg p-4 space-y-6">
          {/* Menu Section */}
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
              Menu
            </h3>
            <nav className="space-y-1">
              <button
                onClick={() => handleNavigation('/app/community/forum')}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                  isActive('/app/community/forum')
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-foreground/70 hover:text-foreground hover:bg-accent'
                )}
              >
                <Home className="w-4 h-4" />
                Semua Thread
              </button>
              <button
                onClick={() => handleNavigation('/app/community/forum?filter=mine')}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                  location.search.includes('filter=mine')
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-foreground/70 hover:text-foreground hover:bg-accent'
                )}
              >
                <Edit className="w-4 h-4" />
                Thread Saya
              </button>
            </nav>
          </div>

          {/* Categories Section */}
          {!loading && categories.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
                Kategori
              </h3>
              <nav className="space-y-1">
                {categories.map((category) => {
                  const dotColor = COLOR_DOTS[category.color] || COLOR_DOTS.orange;
                  return (
                    <button
                      key={category.id}
                      onClick={() => handleNavigation(`/app/community/forum/c/${category.slug}`)}
                      className={cn(
                        'w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                        isCategoryActive(category.slug)
                          ? 'bg-primary/10 text-primary font-medium'
                          : 'text-foreground/70 hover:text-foreground hover:bg-accent'
                      )}
                    >
                      <span className={cn('w-2 h-2 rounded-full shrink-0', dotColor)} />
                      <span className="flex-1 text-left truncate">{category.name}</span>
                      {category.thread_count > 0 && (
                        <span className="text-xs text-muted-foreground bg-muted px-1.5 py-0.5 rounded">
                          {category.thread_count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>
          )}

          {/* Other Section */}
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">
              Lainnya
            </h3>
            <nav className="space-y-1">
              <button
                onClick={() => handleNavigation('/app/community')}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                  isActive('/app/community') && !location.search.includes('tab=')
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-foreground/70 hover:text-foreground hover:bg-accent'
                )}
              >
                <Trophy className="w-4 h-4" />
                Community
              </button>
              <button
                onClick={() => handleNavigation('/app/community?tab=achievements')}
                className={cn(
                  'w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors',
                  location.search.includes('tab=achievements')
                    ? 'bg-primary/10 text-primary font-medium'
                    : 'text-foreground/70 hover:text-foreground hover:bg-accent'
                )}
              >
                <Award className="w-4 h-4" />
                Achievements
              </button>
            </nav>
          </div>
        </div>
      </aside>

      {/* Mobile Navigation - Horizontal Scrollable Pills */}
      <div className="md:hidden mb-4 -mx-4 px-4 overflow-x-auto">
        <div className="flex gap-2 min-w-max pb-2">
          <button
            onClick={() => handleNavigation('/app/community/forum')}
            className={cn(
              'px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors',
              isActive('/app/community/forum') && !location.search.includes('filter=')
                ? 'bg-primary text-primary-foreground'
                : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
            )}
          >
            Semua
          </button>
          {!loading && categories.map((category) => (
            <button
              key={category.id}
              onClick={() => handleNavigation(`/app/community/forum/c/${category.slug}`)}
              className={cn(
                'px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors flex items-center gap-2',
                isCategoryActive(category.slug)
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-secondary text-secondary-foreground hover:bg-secondary/80'
              )}
            >
              <span className={cn('w-2 h-2 rounded-full', COLOR_DOTS[category.color] || COLOR_DOTS.orange)} />
              {category.name}
            </button>
          ))}
        </div>
      </div>
    </>
  );
};

export default ForumNav;
