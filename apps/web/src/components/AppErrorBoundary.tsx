import { Component, ReactNode, ErrorInfo } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class AppErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // Logged in production too: the fallback screen hides the cause, and the console is the only place a user or developer can still see it.
    // eslint-disable-next-line no-console
    console.error('[AppErrorBoundary] Uncaught error:', error, errorInfo.componentStack);
  }

  handleReset = async () => {
    try {
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((r) => r.unregister()));
      }
      localStorage.removeItem('SATSET_OFFLINE_CACHE');
      sessionStorage.clear();
    } catch {
      // ignore
    }
    const currentUrl = new URL(window.location.href);
    currentUrl.searchParams.delete('_v');
    currentUrl.searchParams.set('_v', Date.now().toString());
    window.location.replace(currentUrl.toString());
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background p-4 text-foreground">
          <div className="max-w-md w-full p-6 bg-card rounded-xl border shadow-lg text-center space-y-4">
            <h1 className="text-xl font-bold text-destructive">Satset Note-taking Error</h1>
            <p className="text-sm text-muted-foreground">
              Terjadi kesalahan saat memuat aplikasi. Klik tombol di bawah untuk memulihkan sesi.
            </p>
            <button
              onClick={() => { void this.handleReset(); }}
              className="w-full py-2.5 px-4 bg-primary text-primary-foreground font-medium rounded-lg hover:bg-primary/90 transition-colors"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
