/**
 * @file Subscription checkout success landing page.
 *
 * @route /app/subscription/success
 * @access Protected — reached after a successful Creem checkout redirect.
 * @exports SubscriptionSuccess — Default page component shown after a successful subscription purchase.
 * @see supabase/functions/creem-webhook/ for the webhook that activates the subscription.
 * @see Billing.tsx for the main subscription management page.
 */
import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useSubscription } from "@/hooks/useSubscription";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CheckCircle, ArrowRight, Loader2 } from "lucide-react";

/**
 * Subscription checkout success page component.
 *
 * Polls the subscription state until the Creem webhook confirms activation,
 * then displays a success confirmation with the active plan name and a
 * call-to-action to begin using the app.
 *
 * @route /app/subscription/success
 * @returns The SubscriptionSuccess page UI.
 */
export default function SubscriptionSuccess() {
  const navigate = useNavigate();
  const { currentTier, isActive, isLoading, refetch } = useSubscription();

  // Poll for subscription update (webhook may take a moment)
  useEffect(() => {
    if (isActive) return;
    const interval = setInterval(() => {
      refetch();
    }, 3000);
    const timeout = setTimeout(() => clearInterval(interval), 30000);
    return () => {
      clearInterval(interval);
      clearTimeout(timeout);
    };
  }, [isActive, refetch]);

  return (
    <div className="flex items-center justify-center min-h-screen bg-background p-4">
      <Card className="max-w-lg w-full text-center">
        <CardHeader className="pb-4">
          {isLoading ? (
            <Loader2 className="h-16 w-16 animate-spin mx-auto text-primary" />
          ) : isActive ? (
            <CheckCircle className="h-16 w-16 mx-auto text-green-500" />
          ) : (
            <Loader2 className="h-16 w-16 animate-spin mx-auto text-muted-foreground" />
          )}
          <CardTitle className="text-2xl mt-4">
            {isActive ? "Pembayaran Berhasil! 🎉" : "Memproses Pembayaran..."}
          </CardTitle>
          <CardDescription className="text-base">
            {isActive
              ? `Selamat! Kamu sekarang di plan ${currentTier.toUpperCase()}.`
              : "Menunggu konfirmasi pembayaran. Ini biasanya membutuhkan beberapa detik."
            }
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isActive && (
            <div className="p-4 rounded-lg bg-green-500/10 border border-green-500/20">
              <p className="text-sm text-green-700 dark:text-green-400">
                Semua fitur <strong>{currentTier.toUpperCase()}</strong> sudah aktif dan siap digunakan.
              </p>
            </div>
          )}
          <div className="flex flex-col gap-3">
            <Button onClick={() => navigate("/app")} className="gap-2">
              <ArrowRight className="h-4 w-4" /> Mulai Mencatat
            </Button>
            <Button variant="outline" onClick={() => navigate("/app/subscription")}>
              Lihat Subscription
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
