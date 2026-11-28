/**
 * @file Billing and subscription management page.
 *
 * @route /app/billing
 * @access Protected — requires authentication.
 * @exports Billing — Default page component for managing the user's subscription plan and billing cycle.
 * @see src/components/pricing/SubscriptionManager.tsx for the subscription management UI.
 * @see src/hooks/useSubscription.ts for subscription state.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ArrowLeft,
  FileText,
  ChevronRight,
  CreditCard,
  Crown,
  Sparkles,
  Shield,
  HelpCircle,
  ExternalLink,
  ArrowRight,
} from "lucide-react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router";
import { SubscriptionManager } from "../components/pricing/SubscriptionManager";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { useSubscription } from "@/hooks/useSubscription";
import { useCurrencyRate } from "@/hooks/useCurrencyRate";
import { useState } from "react";
import type { BillingCycle, Currency } from "../components/pricing/PricingData";

/**
 * Billing and subscription management page component.
 *
 * Dedicated billing page for logged-in subscribers so they can manage their
 * plan without navigating through the public `/pricing` page. Supports
 * monthly/annual billing cycle selection and multi-currency display.
 *
 * @route /app/billing
 * @returns The Billing page UI.
 */
export default function Billing() {
  const { user } = useSupabaseAuth();
  const { subscription, isCreatorBypass } = useSubscription({ mode: "live" });

  const [billingCycle] = useState<BillingCycle>("monthly");
  const [currency] = useState<Currency>("USD");
  const { rate: exchangeRate } = useCurrencyRate();

  const isLoggedIn = !!user;
  const hasSubscription =
    (!!subscription &&
      subscription.status !== "canceled" &&
      subscription.status !== "inactive") ||
    isCreatorBypass;

  // Redirect unauthenticated users to auth
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800">
        <Card className="max-w-md mx-4">
          <CardContent className="pt-6 text-center space-y-4">
            <Shield className="h-12 w-12 text-blue-600 mx-auto" />
            <h2 className="text-xl font-bold">Sign in Required</h2>
            <p className="text-muted-foreground">
              Please sign in to manage your subscription and billing.
            </p>
            <div className="flex gap-3 justify-center">
              <Link to="/auth">
                <Button>Sign In</Button>
              </Link>
              <Link to="/pricing">
                <Button variant="outline">View Plans</Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/app/billing`;
  const title = "Billing & Subscription — Satset Note-taking";
  const description =
    "Manage your Satset Note-taking subscription, billing, and plan details.";

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 font-sans">
        {/* Header */}
        <header className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-xs border-b sticky top-0 z-50">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center py-4 sm:py-6">
              <Link to="/app" className="flex items-center space-x-2">
                <FileText className="h-6 w-6 sm:h-8 sm:w-8 text-blue-600 shrink-0" />
                <h1 className="text-lg sm:text-2xl font-bold text-gray-900 dark:text-white">
                  Satset Note-taking
                </h1>
              </Link>
              <div className="flex items-center gap-2 sm:gap-4">
                <Link to="/app">
                  <Button variant="ghost" size="sm" className="gap-1">
                    <ArrowLeft className="h-4 w-4" />
                    <span className="hidden sm:inline">Back to App</span>
                  </Button>
                </Link>
                <Link to="/pricing">
                  <Button variant="outline" size="sm" className="gap-1">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">View Plans</span>
                    <span className="sm:hidden">Plans</span>
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </header>

        {/* Breadcrumb */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <nav className="flex items-center text-sm text-gray-500 dark:text-gray-400">
            <Link
              to="/app"
              className="hover:text-gray-900 dark:hover:text-white transition-colors"
            >
              App
            </Link>
            <ChevronRight className="h-4 w-4 mx-2" />
            <span className="font-medium text-gray-900 dark:text-white">
              Billing & Subscription
            </span>
          </nav>
        </div>

        {/* Page Title */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-6">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2.5 rounded-full bg-blue-100 dark:bg-blue-900/30">
              <CreditCard className="h-6 w-6 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 dark:text-white">
                Billing & Subscription
              </h2>
              <p className="text-sm text-muted-foreground mt-0.5">
                Manage your plan, subscription status, and payment details
              </p>
            </div>
          </div>
        </section>

        {/* Subscription Manager Card */}
        {hasSubscription ? (
          <SubscriptionManager
            billingCycle={billingCycle}
            currency={currency}
            exchangeRate={exchangeRate}
          />
        ) : (
          /* Free Tier — Show upgrade prompt */
          <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-8">
            <Card className="border-dashed border-2 border-gray-300 dark:border-gray-600">
              <CardHeader className="text-center pb-2">
                <Crown className="h-12 w-12 text-gray-400 mx-auto mb-3" />
                <CardTitle className="text-xl">You're on the Free Plan</CardTitle>
              </CardHeader>
              <CardContent className="text-center space-y-4">
                <p className="text-muted-foreground max-w-md mx-auto">
                  Upgrade to <span className="font-semibold text-blue-600">Pro</span> or{" "}
                  <span className="font-semibold text-blue-600">Team</span> to unlock unlimited
                  AI features, Obsidian Sync, priority support, and more.
                </p>
                <Link to="/pricing">
                  <Button size="lg" className="gap-2">
                    <Sparkles className="h-4 w-4" />
                    View Plans & Upgrade
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </section>
        )}

        {/* Quick Links */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
            Quick Links
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Link to="/pricing">
              <Card className="hover:border-blue-300 dark:hover:border-blue-700 transition-colors cursor-pointer h-full">
                <CardContent className="pt-5 pb-4 flex items-start gap-3">
                  <Sparkles className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-sm">Compare Plans</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      See all features and pricing tiers
                    </p>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground ml-auto mt-1" />
                </CardContent>
              </Card>
            </Link>

            <Link to="/help">
              <Card className="hover:border-blue-300 dark:hover:border-blue-700 transition-colors cursor-pointer h-full">
                <CardContent className="pt-5 pb-4 flex items-start gap-3">
                  <HelpCircle className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-sm">Help Center</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Billing FAQs and support
                    </p>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground ml-auto mt-1" />
                </CardContent>
              </Card>
            </Link>

            <Link to="/app/profile">
              <Card className="hover:border-blue-300 dark:hover:border-blue-700 transition-colors cursor-pointer h-full">
                <CardContent className="pt-5 pb-4 flex items-start gap-3">
                  <Shield className="h-5 w-5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="font-medium text-sm">Account Settings</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Profile, security, and preferences
                    </p>
                  </div>
                  <ExternalLink className="h-3.5 w-3.5 text-muted-foreground ml-auto mt-1" />
                </CardContent>
              </Card>
            </Link>
          </div>
        </section>

        {/* Footer */}
        <footer className="bg-gray-900 text-white border-t border-gray-800">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4">
              <div className="flex items-center space-x-2">
                <FileText className="h-5 w-5" />
                <span className="text-sm font-semibold">Satset Note-taking</span>
              </div>
              <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
                <Link to="/app" className="text-gray-400 hover:text-white transition-colors">App</Link>
                <Link to="/pricing" className="text-gray-400 hover:text-white transition-colors">Pricing</Link>
                <Link to="/help" className="text-gray-400 hover:text-white transition-colors">Help</Link>
                <Link to="/terms" className="text-gray-400 hover:text-white transition-colors">Terms</Link>
              </div>
              <p className="text-gray-400 text-xs">
                © {new Date().getFullYear()} Satset Note-taking.
              </p>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
}
