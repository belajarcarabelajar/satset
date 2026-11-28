/**
 * @file Pricing plans comparison page.
 *
 * @route /pricing
 * @access Public
 * @exports Pricing — Default page component showing plan tiers, feature comparison, and checkout flow.
 * @see src/components/pricing/ for the individual pricing sub-components.
 * @see src/hooks/useSubscription.ts for subscription state and plan constants.
 */
import { Button } from "@/components/ui/button";
import { ArrowLeft, ArrowRight, FileText, ChevronRight, Clock, Crown, CreditCard, User } from "lucide-react";
import { useState } from "react";
import { Helmet } from "react-helmet-async";
import { Link, useNavigate } from "react-router";
import { ComparisonTable } from "../components/pricing/ComparisonTable";
import { CompetitorComparison } from "../components/pricing/CompetitorComparison";
import { FAQSection } from "../components/pricing/FAQSection";
import { PricingCard } from "../components/pricing/PricingCard";
import {
  BillingCycle,
  Currency,
  PRICING_TIERS,
} from "../components/pricing/PricingData";
import { PricingToggle } from "../components/pricing/PricingToggle";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { useSubscription, PLAN_PRODUCTS } from "@/hooks/useSubscription";
import { useToast } from "@/hooks/use-toast";

import { useCurrencyRate } from "@/hooks/useCurrencyRate";

/**
 * Pricing page component.
 *
 * Renders the full public pricing view: billing-cycle toggle, currency
 * selector, plan cards, feature comparison table, competitor comparison,
 * and FAQ accordion. Authenticated users can initiate checkout or manage
 * their existing subscription directly from this page.
 *
 * @route /pricing
 * @returns The Pricing page UI.
 */
const Pricing = () => {
  const [billingCycle, setBillingCycle] = useState<BillingCycle>("monthly");
  const [currency, setCurrency] = useState<Currency>("USD");
  const [loadingTier, setLoadingTier] = useState<string | null>(null);
  const [upgradingTier, setUpgradingTier] = useState<string | null>(null);
  const { user } = useSupabaseAuth();
  const navigate = useNavigate();
  const { toast } = useToast();

  // Fetch dynamic exchange rate
  const { rate: exchangeRate } = useCurrencyRate();

  const {
    currentTier,
    isActive,
    hasUsedTrial,
    createCheckout,
    changePlan,
  } = useSubscription({ mode: "live" });

  const isLoggedIn = !!user;

  const handleSubscribe = async (tierKey: string, units?: number) => {
    if (!isLoggedIn) {
      navigate("/auth");
      return;
    }
    const cycle = billingCycle === "annual" ? "yearly" : "monthly";
    const productId = PLAN_PRODUCTS[tierKey]?.[cycle];
    if (!productId) {
      toast({ title: "Error", description: "Product ID not found", variant: "destructive" });
      return;
    }
    setLoadingTier(tierKey);
    try {
      await createCheckout({ productId, units });
    } catch (err) {
      toast({ title: "Checkout Failed", description: err instanceof Error ? err.message : "Unknown", variant: "destructive" });
    } finally {
      setLoadingTier(null);
    }
  };

  const handleChangePlan = async (tierKey: string, units?: number) => {
    const cycle = billingCycle === "annual" ? "yearly" : "monthly";
    const productId = PLAN_PRODUCTS[tierKey]?.[cycle];
    if (!productId) return;
    setUpgradingTier(tierKey);
    try {
      await changePlan({ productId, units });
      toast({ title: "Plan Changed Successfully!", description: `You're now on ${tierKey.toUpperCase()}.` });
    } catch (err) {
      toast({ title: "Plan Change Failed", description: err instanceof Error ? err.message : "Unknown", variant: "destructive" });
    } finally {
      setUpgradingTier(null);
    }
  };

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/pricing`;
  const title = "Pricing & Plans — Satset Note-taking";
  const description =
    "Choose the right plan for your note-taking needs. Start for free, or upgrade to Pro for unlimited AI and Obsidian Sync.";

  const structuredData = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Satset Note-taking",
    applicationCategory: "ProductivityApplication",
    operatingSystem: "Web Browser",
    offers: PRICING_TIERS.map((tier) => ({
      "@type": "Offer",
      name: tier.name,
      description: tier.description,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: tier.price[billingCycle],
        priceCurrency: "USD",
        referenceQuantity: {
          "@type": "QuantitativeValue",
          value: 1,
          unitCode: billingCycle === "monthly" ? "MON" : "ANN",
        },
      },
    })),
    url: pageUrl,
  };

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:locale" content="en_US" />
        <meta property="og:image" content={`${siteUrl}/og-pricing.png`} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={pageUrl} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={`${siteUrl}/og-pricing.png`} />
        <script type="application/ld+json">{JSON.stringify(structuredData)}</script>
      </Helmet>

      <div className="min-h-screen bg-linear-to-br from-blue-50 to-indigo-100 dark:from-gray-900 dark:to-gray-800 font-sans">
        {/* Header */}
        <header className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-xs border-b sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex justify-between items-center py-4 sm:py-6">
              <Link to="/" className="flex items-center space-x-2">
                <FileText className="h-6 w-6 sm:h-8 sm:w-8 text-blue-600 shrink-0" />
                <h1 className="text-lg sm:text-2xl font-bold text-gray-900 dark:text-white">
                  <span className="sm:hidden">Satset</span>
                  <span className="hidden sm:inline">Satset Note-taking</span>
                </h1>
              </Link>
              <div className="flex items-center gap-2 sm:gap-4">
                <Link to="/blog" className="hidden sm:block">
                  <Button variant="ghost" size="sm" className="px-2 sm:px-4">
                    Blog
                  </Button>
                </Link>
                <Link to="/" className="hidden sm:block">
                  <Button variant="ghost" size="sm" className="gap-1">
                    <ArrowLeft className="h-4 w-4" />
                    <span>Home</span>
                  </Button>
                </Link>
                {isLoggedIn ? (
                  <Link to="/app">
                    <Button size="sm" className="gap-1">
                      <User className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Go to App</span>
                      <span className="sm:hidden">App</span>
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link to="/auth" className="hidden sm:inline-block">
                      <Button variant="outline" size="sm">Sign In</Button>
                    </Link>
                    <Link to="/app">
                      <Button size="sm">Get Started</Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* Breadcrumb */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3">
          <nav className="flex items-center text-sm text-gray-500 dark:text-gray-400">
            <Link to="/" className="hover:text-gray-900 dark:hover:text-white transition-colors">Home</Link>
            <ChevronRight className="h-4 w-4 mx-2" />
            <span className="font-medium text-gray-900 dark:text-white">Pricing</span>
          </nav>
        </div>

        {/* Early-Bird Urgency Banner */}
        <div className="flex justify-center px-4 sm:px-6 lg:px-8 mb-2">
          <div className="bg-linear-to-r from-amber-50 to-orange-50 dark:from-amber-900/20 dark:to-orange-900/20 border border-amber-200 dark:border-amber-700 rounded-xl px-5 py-3 inline-flex items-center gap-3">
            <Clock className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
            <p className="text-sm font-medium text-amber-800 dark:text-amber-300">
              <span className="font-bold">Early Adopter Pricing</span> — Lock in these rates before our public launch. Prices may increase for new users later.
            </p>
          </div>
        </div>

        {/* Hero */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-8 pb-6 sm:pb-10 text-center">
          <h2 className="text-3xl sm:text-5xl font-bold text-gray-900 dark:text-white mb-4">
            Simple Pricing, <span className="text-blue-600">Powerful Features</span>
          </h2>
          <p className="text-lg text-gray-600 dark:text-gray-300 max-w-2xl mx-auto mb-6">
            {isLoggedIn
              ? "Manage your subscription or upgrade to unlock more features."
              : (<>Start for free and scale as you grow. No hidden fees.<br className="hidden sm:block" />Join thousands of productive learners today.</>)
            }
          </p>

          <PricingToggle
            billingCycle={billingCycle}
            setBillingCycle={setBillingCycle}
            currency={currency}
            setCurrency={setCurrency}
          />
        </section>

        {/* Active Subscriber Banner */}
        {isLoggedIn && isActive && (
          <section className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pb-6">
            <Link to="/app/billing">
              <div className="bg-blue-50/80 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800 rounded-xl px-5 py-3.5 flex items-center justify-between hover:border-blue-300 dark:hover:border-blue-700 transition-colors group">
                <div className="flex items-center gap-3">
                  <div className="p-1.5 rounded-full bg-blue-100 dark:bg-blue-900/40">
                    <Crown className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-blue-900 dark:text-blue-100">
                      You're on the <span className="capitalize font-bold">{currentTier}</span> plan
                    </p>
                    <p className="text-xs text-blue-600/70 dark:text-blue-400/70">
                      Manage your subscription, billing, and payment details
                    </p>
                  </div>
                </div>
                <Button variant="outline" size="sm" className="gap-1.5 border-blue-300 dark:border-blue-700 group-hover:border-blue-400 dark:group-hover:border-blue-600 transition-colors">
                  <CreditCard className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Manage Billing</span>
                  <span className="sm:hidden">Billing</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Link>
          </section>
        )}

        {/* Pricing Cards */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
          <div className="grid md:grid-cols-3 gap-8 max-w-5xl mx-auto">
            {PRICING_TIERS.map((tier) => (
              <PricingCard
                key={tier.name}
                tier={tier}
                billingCycle={billingCycle}
                currency={currency}
                isLoggedIn={isLoggedIn}
                currentTier={currentTier}
                isSubscriptionActive={isActive}
                onSubscribe={handleSubscribe}
                onChangePlan={handleChangePlan}
                loadingTier={loadingTier}
                upgradingTier={upgradingTier}
                exchangeRate={exchangeRate}
                hasUsedTrial={hasUsedTrial}
              />
            ))}
          </div>
          {!isLoggedIn && (
            <p className="text-center text-xs text-gray-400 dark:text-gray-500 mt-6">
              After signing in, you can upgrade directly from your Profile → Subscription settings.
            </p>
          )}
        </section>

        {/* Feature Comparison Table */}
        <ComparisonTable />

        {/* Competitor Comparison */}
        <CompetitorComparison />

        {/* FAQ */}
        <FAQSection />

        {/* Bottom CTA */}
        <section className="bg-blue-600 dark:bg-blue-700">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="text-center">
              <h3 className="text-3xl font-bold text-white mb-4">
                {isLoggedIn ? "Ready to level up?" : "Ready to take better notes?"}
              </h3>
              <p className="text-xl text-blue-100 mb-8 max-w-2xl mx-auto">
                {isLoggedIn
                  ? "Upgrade your plan to unlock the full potential of Satset Note-taking."
                  : "Join the community of serious learners. Start your free account today and experience the difference."
                }
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
                {isLoggedIn ? (
                  <Link to="/app">
                    <Button size="lg" variant="secondary" className="w-full sm:w-auto">
                      Back to App
                    </Button>
                  </Link>
                ) : (
                  <>
                    <Link to="/auth">
                      <Button size="lg" variant="secondary" className="w-full sm:w-auto">
                        Get Started for Free
                      </Button>
                    </Link>
                    <Link to="/help">
                      <Button size="lg" variant="outline" className="w-full sm:w-auto bg-transparent border-white text-white hover:bg-white/10 hover:text-white">
                        Contact Sales
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Footer */}
        <footer className="bg-gray-900 text-white border-t border-gray-800">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <div className="flex flex-col md:flex-row justify-between items-center gap-6">
              <div className="flex items-center space-x-2">
                <FileText className="h-6 w-6" />
                <span className="text-lg font-semibold">Satset Note-taking</span>
              </div>
              <div className="flex flex-wrap justify-center gap-x-6 gap-y-2">
                <Link to="/" className="text-gray-400 hover:text-white transition-colors">Home</Link>
                <Link to="/blog" className="text-gray-400 hover:text-white transition-colors">Blog</Link>
                <Link to="/pricing" className="text-white font-medium transition-colors">Pricing</Link>
                <Link to="/demo" className="text-gray-400 hover:text-white transition-colors">Demo</Link>
                <Link to="/help" className="text-gray-400 hover:text-white transition-colors">Help Center</Link>
              </div>
              <p className="text-gray-400 text-sm">© {new Date().getFullYear()} Satset Note-taking.</p>
            </div>
          </div>
        </footer>
      </div>
    </>
  );
};

export default Pricing;
