/**
 * @file Admin billing dashboard page.
 *
 * @route /app/admin/billing
 * @access Protected: authenticated users only; further restricted to the creator account named by the server (plan-status).
 * @exports AdminBilling — Default page component for monitoring subscriptions, customers, transactions, products, gifts, and discounts.
 * @see src/hooks/useCreemAdmin.ts for the underlying admin data hooks.
 * @see src/components/admin/tabs/ for the individual tab sub-components.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Shield,
  Users,
  CreditCard,
  Package,
  BarChart3,
  RefreshCw,
  Receipt,
  Gift,
  Percent,
} from "lucide-react";
import { Helmet } from "react-helmet-async";
import { Link } from "react-router";
import { useSupabaseAuth } from "@/hooks/useSupabaseAuth";
import { usePlanStatus } from "@/hooks/usePlanStatus";
import { useCreemAdmin } from "@/hooks/useCreemAdmin";
import { AdminOverviewTab } from "@/components/admin/tabs/AdminOverviewTab";
import { AdminSubscriptionsTab } from "@/components/admin/tabs/AdminSubscriptionsTab";
import { AdminCustomersTab } from "@/components/admin/tabs/AdminCustomersTab";
import { AdminTransactionsTab } from "@/components/admin/tabs/AdminTransactionsTab";
import { AdminProductsTab } from "@/components/admin/tabs/AdminProductsTab";
import { AdminGiftsTab } from "@/components/admin/tabs/AdminGiftsTab";
import { AdminDiscountsTab } from "@/components/admin/tabs/AdminDiscountsTab";

type Tab = "overview" | "subscriptions" | "customers" | "transactions" | "products" | "gifts" | "discounts";

/**
 * Admin billing dashboard component.
 *
 * Renders tabbed views for overview metrics, subscriptions, customers, transactions,
 * products, gifts, and discounts. Access is restricted to the creator account; unauthorised
 * users see a permission-denied message.
 *
 * @route /app/admin/billing
 * @returns The AdminBilling page UI.
 */
export default function AdminBilling() {
  const { user } = useSupabaseAuth();
  const planStatus = usePlanStatus();
  const { isLoading } = useCreemAdmin();

  const [tab, setTab] = useState<Tab>("overview");
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // A UX gate only. The server has no creem-admin handler yet (functions/api/functions/[[path]].ts
  // answers 404), so no admin data is served behind this gate.
  const isAdmin = !!user && planStatus.creator;

  if (user && planStatus.isLoading) {
    return <div className="min-h-screen" aria-busy="true" />;
  }

  // ─── Access Denied Guard ───
  if (!user || !isAdmin) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-linear-to-br from-red-50 to-orange-100 dark:from-gray-900 dark:to-gray-800">
        <Card className="max-w-md mx-4">
          <CardContent className="pt-6 text-center space-y-4">
            <Shield className="h-12 w-12 text-red-500 mx-auto" />
            <h2 className="text-xl font-bold">Access Denied</h2>
            <p className="text-muted-foreground">
              This page is restricted to administrators only.
            </p>
            <Link to="/app">
              <Button>Back to App</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ─── Tab Config ───
  const tabs: { key: Tab; label: string; icon: React.ReactNode }[] = [
    { key: "overview", label: "Overview", icon: <BarChart3 className="h-4 w-4" /> },
    { key: "subscriptions", label: "Subscriptions", icon: <CreditCard className="h-4 w-4" /> },
    { key: "discounts", label: "Discounts", icon: <Percent className="h-4 w-4" /> },
    { key: "gifts", label: "Gifts", icon: <Gift className="h-4 w-4" /> },
    { key: "customers", label: "Customers", icon: <Users className="h-4 w-4" /> },
    { key: "transactions", label: "Transactions", icon: <Receipt className="h-4 w-4" /> },
    { key: "products", label: "Products", icon: <Package className="h-4 w-4" /> },
  ];

  const handleRefresh = () => {
    setRefreshTrigger((prev) => prev + 1);
  };

  return (
    <>
      <Helmet>
        <title>Admin Billing — Satset Note-taking</title>
        <meta name="robots" content="noindex, nofollow" />
      </Helmet>

      <div className="min-h-screen bg-linear-to-br from-gray-50 to-slate-100 dark:from-gray-900 dark:to-gray-800 font-sans">
        {/* Header */}
        <header className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-xs border-b sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex justify-between items-center py-4">
            <div className="flex items-center gap-3">
              <Link to="/app">
                <Button variant="ghost" size="sm">
                  <ArrowLeft className="h-4 w-4" />
                </Button>
              </Link>
              <Shield className="h-5 w-5 text-red-500" />
              <h1 className="text-lg font-bold text-gray-900 dark:text-white">
                Admin Billing
              </h1>
              <Badge className="bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400">
                Admin
              </Badge>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleRefresh}
              disabled={isLoading}
              className="gap-2"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>
        </header>

        {/* Tab Navigation */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4">
          <div className="flex gap-1 bg-white/60 dark:bg-gray-800/60 rounded-lg p-1 overflow-x-auto">
            {tabs.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${tab === t.key
                  ? "bg-white dark:bg-gray-700 text-blue-600 dark:text-blue-400 shadow-xs"
                  : "text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white"
                  }`}
              >
                {t.icon} {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {tab === "overview" && <AdminOverviewTab refreshTrigger={refreshTrigger} />}
          {tab === "subscriptions" && <AdminSubscriptionsTab refreshTrigger={refreshTrigger} />}
          {tab === "customers" && <AdminCustomersTab refreshTrigger={refreshTrigger} />}
          {tab === "transactions" && <AdminTransactionsTab refreshTrigger={refreshTrigger} />}
          {tab === "products" && <AdminProductsTab refreshTrigger={refreshTrigger} />}
          {tab === "gifts" && <AdminGiftsTab refreshTrigger={refreshTrigger} />}
          {tab === "discounts" && <AdminDiscountsTab refreshTrigger={refreshTrigger} />}
        </div>
      </div>
    </>
  );
}
