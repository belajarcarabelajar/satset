/**
 * @file BlogErrorBoundary.tsx
 * @description React class-based error boundary for the blog section.
 * Catches any render-time errors in its subtree and displays a friendly
 * recovery UI with "Try Again" and "Go to Blog Home" options.
 *
 * Key exports:
 * - `BlogErrorBoundary` — error boundary class component
 *
 * Related modules:
 * - Blog route pages — wrap page-level content with this boundary
 */

import { Component, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router';

/** Props for {@link BlogErrorBoundary}. */
interface BlogErrorBoundaryProps {
  /** Child subtree to guard with the error boundary. */
  children: ReactNode;
}

/** Internal state for {@link BlogErrorBoundary}. */
interface BlogErrorBoundaryState {
  /** `true` when an uncaught render error has been caught. */
  hasError: boolean;
}

/**
 * Class-based error boundary for the blog section.
 *
 * When an error is caught, replaces the subtree with a friendly message and two
 * action buttons:
 * - **Try Again** — resets `hasError` so React re-mounts the subtree.
 * - **Go to Blog Home** — navigates to `/blog`.
 *
 * Errors are logged to the console in development mode only.
 */
export class BlogErrorBoundary extends Component<BlogErrorBoundaryProps, BlogErrorBoundaryState> {
  constructor(props: BlogErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): BlogErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    if (import.meta.env.DEV) {
      console.log('[ERROR] BlogErrorBoundary caught:', error);
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[400px] text-center px-4">
          <h2 className="text-2xl font-semibold mb-2">Something went wrong</h2>
          <p className="text-muted-foreground mb-6">
            We encountered an error loading this page. Please try again.
          </p>
          <div className="flex gap-3">
            <Button onClick={() => this.setState({ hasError: false })}>
              Try Again
            </Button>
            <Link to="/blog">
              <Button variant="outline">Go to Blog Home</Button>
            </Link>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
