/**
 * @file Root application component with routing and global provider setup.
 *
 * This is the top-level React component that composes all global providers
 * (React Query with offline persistence, React Router, Helmet, Theme, Tooltip)
 * and defines every client-side route.
 *
 * Route structure:
 * - `/`                   → Home (public landing, eagerly loaded)
 * - `/auth`, `/auth/confirm` → Auth pages (lazily loaded)
 * - `/app/**`             → Protected app routes (lazily loaded, wrapped in ProtectedRoute)
 * - `/app/admin/**`       → Admin-only routes (lazily loaded, wrapped in ProtectedRoute)
 * - `/s/:token`           → Public shared note viewer (lazily loaded)
 * - `/blog/**`, `/about`, etc. → Public informational pages (lazily loaded)
 * - `*`                   → 404 NotFound fallback
 *
 * All routes except Home are code-split via `React.lazy` to minimise the
 * initial bundle. The `ProtectedRoute` component enforces authentication.
 *
 * @see src/components/ProtectedRoute.tsx for the auth guard.
 * @see src/lib/queryClient.ts for the React Query client and IndexedDB persister.
 * @see src/contexts/ThemeContext.tsx for dark/light theme management.
 */
import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { queryClient, persister } from '@/lib/queryClient';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router";
import { HelmetProvider } from "react-helmet-async";
import { ThemeProvider } from "@/contexts/ThemeContext";
import ProtectedRoute from "./components/ProtectedRoute";
import { useBfcacheRestore } from "@/hooks/useBfcacheRestore";

const CookiesBanner = lazy(() => import("./components/CookiesBanner"));

// Eager import: Home page is the entry point, loaded on first visit
import Home from "./pages/Home";

const NotFound = lazy(() => import("./pages/NotFound"));
// Passphrase setup, unlock, and migration before any route that reads notes.
const E2eeGate = lazy(() => import("./components/e2ee/E2eeGate").then((m) => ({ default: m.E2eeGate })));
const Auth = lazy(() => import("./pages/Auth"));
const AuthConfirm = lazy(() => import("./pages/AuthConfirm"));
const AuthReset = lazy(() => import("./pages/AuthReset"));

// Lazy imports: code-split heavy or infrequently accessed pages to reduce initial bundle
const Index = lazy(() => import("./pages/Index"));
const Profile = lazy(() => import("./pages/Profile"));
const About = lazy(() => import("./pages/About"));
const SatsetPrinciples = lazy(() => import("./pages/SatsetPrinciples"));
const BeginnerGuide = lazy(() => import("./pages/BeginnerGuide"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const HelpCenter = lazy(() => import("./pages/HelpCenter"));
const Security = lazy(() => import("./pages/Security"));
const Changelog = lazy(() => import("./pages/Changelog"));
const Status = lazy(() => import("./pages/Status"));
const Stats = lazy(() => import("./pages/Stats"));
const Shortcuts = lazy(() => import("./pages/Shortcuts"));
const Demo = lazy(() => import("./pages/Demo"));
const SharedNoteView = lazy(() => import("./pages/SharedNoteView"));
const Integrations = lazy(() => import("./pages/Integrations"));
const ObsidianSync = lazy(() => import("./pages/ObsidianSync"));
const AgenAiGuide = lazy(() => import("./pages/AgenAiGuide"));
const ReportSecurity = lazy(() => import("./pages/ReportSecurity"));
const Leaderboard = lazy(() => import("./pages/Community"));
const NotificationsPage = lazy(() => import("./pages/Notifications"));
const Pricing = lazy(() => import("./pages/Pricing"));
const ForumHome = lazy(() => import("./pages/forum/ForumHome"));
const ForumCategory = lazy(() => import("./pages/forum/ForumCategory"));
const ForumNewThread = lazy(() => import("./pages/forum/ForumNewThread"));
const ForumThread = lazy(() => import("./pages/forum/ForumThread"));
const ForumSearchResults = lazy(() => import("./pages/forum/ForumSearchResults"));

// Subscription & Billing pages
const SubscriptionSuccess = lazy(() => import("./pages/SubscriptionSuccess"));
const Billing = lazy(() => import("./pages/Billing"));
const Usage = lazy(() => import("./pages/Usage"));

// Admin pages
const AdminBilling = lazy(() => import("./pages/AdminBilling"));
const TeamDashboard = lazy(() => import("./pages/TeamDashboard"));

// Blog pages (public)
const BlogHome = lazy(() => import("./pages/blog/BlogHome"));
const BlogPost = lazy(() => import("./pages/blog/BlogPost"));
const BlogCategoryPage = lazy(() => import("./pages/blog/BlogCategory"));
const BlogTagPage = lazy(() => import("./pages/blog/BlogTag"));

// Blog admin pages (protected)
const BlogAdminDashboard = lazy(() => import("./pages/admin/blog/BlogAdminDashboard"));
const BlogEditor = lazy(() => import("./pages/admin/blog/BlogEditor"));
const BlogTrash = lazy(() => import("./pages/admin/blog/BlogTrash"));

// Centralized queryClient is imported from src/lib/queryClient.ts

/**
 * Inner routing component.
 *
 * Wrapped in a `Suspense` boundary so that lazily-loaded page chunks show a
 * spinner while downloading. Renders the full `Routes` tree and the global
 * `CookiesBanner` overlay.
 */
const AppContent = () => {
  // Re-initialize after Back/Forward Cache restore: invalidate stale React
  // Query data and restart `api.auth` auto-refresh so the UI reflects the
  // latest server state instead of a frozen bfcache snapshot.
  useBfcacheRestore();

  return (
    <>
      <Suspense fallback={
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
        </div>
      }>
        <Routes>
          <Route path="/auth" element={<Auth />} />
          <Route path="/auth/confirm" element={<AuthConfirm />} />
          <Route path="/auth/reset" element={<AuthReset />} />

          {/* Public Landing Page */}
          <Route path="/" element={<Home />} />

          {/* App Routes (Protected — requires authentication) */}
          {/* One gate for every route that reads notes, so moving between them keeps the unlock and a running migration */}
          <Route element={<ProtectedRoute><E2eeGate><Outlet /></E2eeGate></ProtectedRoute>}>
            <Route path="/app" element={<Index />} />
            <Route path="/app/profile" element={<Profile />} />
            <Route path="/app/stats" element={<Stats />} />
            <Route path="/app/leaderboard" element={<Leaderboard />} />
            {/* The agent card reads the DEK to create and open the agent inbox key */}
            <Route path="/app/integrations" element={<Integrations />} />
          </Route>
          <Route path="/app/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
          <Route path="/app/community" element={<ProtectedRoute><ForumHome /></ProtectedRoute>} />
          <Route path="/app/community/forum" element={<ProtectedRoute><ForumHome /></ProtectedRoute>} />
          <Route path="/app/community/forum/new" element={<ProtectedRoute><ForumNewThread /></ProtectedRoute>} />
          <Route path="/app/community/forum/c/:categorySlug" element={<ProtectedRoute><ForumCategory /></ProtectedRoute>} />
          <Route path="/app/community/forum/t/:threadId" element={<ProtectedRoute><ForumThread /></ProtectedRoute>} />
          <Route path="/app/community/forum/search" element={<ProtectedRoute><ForumSearchResults /></ProtectedRoute>} />
          <Route path="/app/obsidian-sync" element={<ProtectedRoute><ObsidianSync /></ProtectedRoute>} />
          <Route path="/app/shortcuts" element={<ProtectedRoute><Shortcuts /></ProtectedRoute>} />

          {/* Billing & Subscription Routes (Protected) */}
          <Route path="/app/billing" element={<ProtectedRoute><Billing /></ProtectedRoute>} />
          <Route path="/app/subscription" element={<ProtectedRoute><Navigate to="/app/billing" replace /></ProtectedRoute>} />
          <Route path="/app/subscription/success" element={<ProtectedRoute><SubscriptionSuccess /></ProtectedRoute>} />
          <Route path="/app/usage" element={<ProtectedRoute><Usage /></ProtectedRoute>} />

          {/* Admin Routes (Protected) */}
          <Route path="/app/admin/billing" element={<ProtectedRoute><AdminBilling /></ProtectedRoute>} />
          <Route path="/app/admin/blog" element={<ProtectedRoute><BlogAdminDashboard /></ProtectedRoute>} />
          <Route path="/app/admin/blog/new" element={<ProtectedRoute><BlogEditor /></ProtectedRoute>} />
          <Route path="/app/admin/blog/edit/:id" element={<ProtectedRoute><BlogEditor /></ProtectedRoute>} />
          <Route path="/app/admin/blog/trash" element={<ProtectedRoute><BlogTrash /></ProtectedRoute>} />
          <Route path="/app/team" element={<ProtectedRoute><TeamDashboard /></ProtectedRoute>} />

          {/* Redirects for SEO & Backward Compatibility */}
          <Route path="/obsidian-sync" element={<Navigate to="/app/obsidian-sync" replace />} />
          <Route path="/profile" element={<Navigate to="/app/profile" replace />} />
          <Route path="/notifications" element={<Navigate to="/app/notifications" replace />} />
          <Route path="/leaderboard" element={<Navigate to="/app/leaderboard" replace />} />
          <Route path="/stats" element={<Navigate to="/app/stats" replace />} />
          <Route path="/shortcuts" element={<Navigate to="/app/shortcuts" replace />} />
          <Route path="/community" element={<Navigate to="/app/community" replace />} />
          <Route path="/billing" element={<Navigate to="/app/billing" replace />} />

          {/* Public Pages */}
          <Route path="/s/:token" element={<SharedNoteView />} />
          <Route path="/blog" element={<BlogHome />} />
          <Route path="/blog/:slug" element={<BlogPost />} />
          <Route path="/blog/category/:slug" element={<BlogCategoryPage />} />
          <Route path="/blog/tag/:slug" element={<BlogTagPage />} />
          <Route path="/about" element={<About />} />
          <Route path="/satset-principles" element={<SatsetPrinciples />} />
          <Route path="/beginner-guide" element={<BeginnerGuide />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/security" element={<Security />} />
          <Route path="/report-security" element={<ReportSecurity />} />
          <Route path="/help" element={<HelpCenter />} />
          <Route path="/panduan/agen-ai" element={<AgenAiGuide />} />
          <Route path="/changelog" element={<Changelog />} />
          <Route path="/status" element={<Status />} />
          <Route path="/demo" element={<Demo />} />
          <Route path="/pricing" element={<Pricing />} />

          {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
          <Route path="*" element={<NotFound />} />
        </Routes>
        <CookiesBanner />
      </Suspense>
    </>
  );
};

/**
 * Root application component.
 *
 * Composes global providers in order:
 * 1. `HelmetProvider` — manages `<head>` tags via react-helmet-async.
 * 2. `ThemeProvider` — light/dark theme via CSS custom properties.
 * 3. `PersistQueryClientProvider` — React Query with IndexedDB persistence for offline support.
 * 4. `TooltipProvider` — Radix UI tooltip context.
 * 5. `BrowserRouter` → `AppContent` — client-side routing.
 *
 * @returns The fully-configured React application tree.
 */
import { AppErrorBoundary } from "@/components/AppErrorBoundary";

const App = () => (
  <AppErrorBoundary>
    <HelmetProvider>
      <ThemeProvider>
        <PersistQueryClientProvider client={queryClient} persistOptions={{ persister }}>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <AppContent />
            </BrowserRouter>
          </TooltipProvider>
        </PersistQueryClientProvider>
      </ThemeProvider>
    </HelmetProvider>
  </AppErrorBoundary>
);

export default App;
