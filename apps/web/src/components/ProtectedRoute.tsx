/**
 * @file ProtectedRoute.tsx
 * @description Route-level authentication guard.  Checks the active Supabase
 * session and redirects unauthenticated users to `/auth`, preserving the
 * originally requested path in router state so they can be redirected back
 * after a successful login.
 *
 * Key exports:
 * - `ProtectedRoute` (default) — wraps any route that requires authentication
 *
 * Related modules:
 * - `@/integrations/supabase/client` — Supabase client for session checks
 * - `src/App.tsx` — where protected routes are declared
 */

import { Navigate, useLocation } from "react-router";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";

/** Props for {@link ProtectedRoute}. */
interface ProtectedRouteProps {
  /** The route content to render when the user is authenticated. */
  children: React.ReactNode;
}

/**
 * Auth guard component for protected routes.
 * Checks Supabase session and redirects unauthenticated users to /auth.
 * Preserves the intended destination so users can be redirected back after login.
 */
const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { user, isLoading } = useSupabaseAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!user) {
    // Redirect to /auth with the intended destination preserved
    return <Navigate to="/auth" state={{ from: location.pathname }} replace />;
  }

  return <>{children}</>;
};

export default ProtectedRoute;
