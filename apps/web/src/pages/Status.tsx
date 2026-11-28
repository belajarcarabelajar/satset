/**
 * @file System status health-check page.
 *
 * @route /status
 * @access Public
 * @exports Status — Default page component that actively probes all Satset services and displays their current health.
 */
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  ArrowLeft,
  Activity,
  CheckCircle,
  AlertCircle,
  Database,
  Shield,
  Globe,
  Loader2,
  RefreshCw,
  ExternalLink,
  type LucideIcon,
} from "lucide-react";
import { useNavigate } from "react-router";
import { Helmet } from "react-helmet-async";
import { Badge } from "@/components/ui/badge";
import { securityClaims } from "@/content/securityClaims";
import { useEffect, useState, useCallback } from "react";

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type ServiceStatusType = "operational" | "degraded" | "down" | "checking";

interface ServiceCheck {
  name: string;
  status: ServiceStatusType;
  icon: LucideIcon;
  description: string;
  detail: string;
}

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
const CHECK_TIMEOUT_MS = 10_000;

const CURRENT_VERSION = "v2.6.0";
const VERSION_DATE = "16 Februari 2026";

const INITIAL_SERVICES: ServiceCheck[] = [
  {
    name: "Web Application",
    status: "checking",
    icon: Globe,
    description: "Frontend (Vite + React + TypeScript)",
    detail: "",
  },
  {
    name: "Database & API",
    status: "checking",
    icon: Database,
    description: "Supabase PostgreSQL + REST API",
    detail: "",
  },
  {
    name: "Authentication",
    status: "checking",
    icon: Shield,
    description: "Supabase Auth",
    detail: "",
  },
];

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

const STATUS_COLORS: Record<ServiceStatusType, string> = {
  operational: "text-green-600 bg-green-100 dark:bg-green-900/30",
  degraded: "text-yellow-600 bg-yellow-100 dark:bg-yellow-900/30",
  down: "text-red-600 bg-red-100 dark:bg-red-900/30",
  checking: "text-gray-600 bg-gray-100 dark:bg-gray-900/30",
};

const STATUS_LABELS: Record<ServiceStatusType, string> = {
  operational: "Operational",
  degraded: "Degraded",
  down: "Down",
  checking: "Checking…",
};

function StatusIcon({ status }: { status: ServiceStatusType }) {
  switch (status) {
    case "operational":
      return <CheckCircle className="h-5 w-5 text-green-600" />;
    case "degraded":
      return <AlertCircle className="h-5 w-5 text-yellow-600" />;
    case "down":
      return <AlertCircle className="h-5 w-5 text-red-600" />;
    case "checking":
      return <Loader2 className="h-5 w-5 text-gray-400 animate-spin" />;
  }
}

/* ================================================================== */
/*  Component                                                          */
/* ================================================================== */

/**
 * System status page component.
 *
 * Periodically probes each service (web app, API, auth, storage, Edge
 * Functions) via HTTP and reports its status as operational, degraded, or
 * down. Requests time out after `CHECK_TIMEOUT_MS`. Users can trigger a
 * manual re-check with the refresh button.
 *
 * @route /status
 * @returns The Status page UI.
 */
const Status = () => {
  const navigate = useNavigate();

  const [services, setServices] = useState<ServiceCheck[]>(INITIAL_SERVICES);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [isChecking, setIsChecking] = useState(true);

  // --- SEO metadata ---
  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/status`;
  const title = "System Status — Satset Note-taking";
  const description =
    "Status layanan Satset Note-taking. Cek ketersediaan database, autentikasi, dan infrastruktur.";
  const imageUrl =
    "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

  /* ---------------------------------------------------------------- */
  /*  Health Checks                                                    */
  /* ---------------------------------------------------------------- */

  const runHealthChecks = useCallback(async () => {
    setIsChecking(true);

    const results: ServiceCheck[] = [
      {
        ...INITIAL_SERVICES[0],
        status: "operational",
        detail: "Halaman berhasil dimuat — frontend berfungsi.",
      },
      { ...INITIAL_SERVICES[1] },
      { ...INITIAL_SERVICES[2] },
    ];

    if (!SUPABASE_URL || !SUPABASE_KEY) {
      const msg = "Variabel environment Supabase belum dikonfigurasi.";
      results[1] = { ...results[1], status: "degraded", detail: msg };
      results[2] = { ...results[2], status: "degraded", detail: msg };
      setServices(results);
      setLastChecked(new Date());
      setIsChecking(false);
      return;
    }

    // --- Database & REST API ---
    try {
      const start = performance.now();
      const res = await fetchWithTimeout(
        `${SUPABASE_URL}/rest/v1/`,
        { method: "HEAD", headers: { apikey: SUPABASE_KEY } },
        CHECK_TIMEOUT_MS,
      );
      const latency = Math.round(performance.now() - start);
      results[1] = {
        ...results[1],
        status: "operational",
        detail: `Merespons dalam ${latency}ms (HTTP ${res.status}).`,
      };
    } catch (err) {
      results[1] = {
        ...results[1],
        status: "down",
        detail:
          err instanceof DOMException && err.name === "AbortError"
            ? `Timeout setelah ${CHECK_TIMEOUT_MS / 1000} detik.`
            : "Tidak dapat terhubung ke Supabase REST API.",
      };
    }

    // --- Authentication ---
    try {
      const start = performance.now();
      const res = await fetchWithTimeout(
        `${SUPABASE_URL}/auth/v1/settings`,
        { headers: { apikey: SUPABASE_KEY } },
        CHECK_TIMEOUT_MS,
      );
      const latency = Math.round(performance.now() - start);
      results[2] = {
        ...results[2],
        status: res.ok ? "operational" : "degraded",
        detail: res.ok
          ? `Merespons dalam ${latency}ms.`
          : `HTTP ${res.status} — layanan mungkin terganggu.`,
      };
    } catch (err) {
      results[2] = {
        ...results[2],
        status: "down",
        detail:
          err instanceof DOMException && err.name === "AbortError"
            ? `Timeout setelah ${CHECK_TIMEOUT_MS / 1000} detik.`
            : "Tidak dapat terhubung ke Supabase Auth.",
      };
    }

    setServices(results);
    setLastChecked(new Date());
    setIsChecking(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial health check on mount
    runHealthChecks();
  }, [runHealthChecks]);

  /* ---------------------------------------------------------------- */
  /*  Derived state                                                    */
  /* ---------------------------------------------------------------- */

  const operationalCount = services.filter(
    (s) => s.status === "operational",
  ).length;
  const allOperational = operationalCount === services.length && !isChecking;

  /* ---------------------------------------------------------------- */
  /*  Render                                                           */
  /* ---------------------------------------------------------------- */

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />
        <meta name="robots" content="index, follow" />

        {/* Open Graph */}
        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:image" content={imageUrl} />
        <meta property="og:locale" content="id_ID" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={pageUrl} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={imageUrl} />
        <meta name="twitter:creator" content="@belajarcarabelajar" />

        {/* Structured Data */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "WebPage",
            name: title,
            description,
            url: pageUrl,
            isPartOf: {
              "@type": "WebSite",
              name: "Satset Note-taking",
              url: siteUrl,
            },
            author: {
              "@type": "Person",
              name: "Iwan Kurniawan",
              url: "https://belajarcarabelajar.com",
            },
          })}
        </script>
      </Helmet>

      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="container mx-auto px-4 py-8">
          <div className="max-w-5xl mx-auto">
            {/* ========== Header ========== */}
            <div className="flex items-center gap-4 mb-8">
              <Button
                aria-label="Halaman sebelumnya"
                variant="ghost"
                size="icon"
                onClick={() => navigate(-1)}
                className="h-10 w-10"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div className="flex-1">
                <h1 className="text-3xl font-bold flex items-center gap-2">
                  <Activity className="h-8 w-8 text-green-600" />
                  System Status
                </h1>
                <p className="text-gray-600 dark:text-gray-400">
                  Health check langsung dari browser kamu ke layanan Satset
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={runHealthChecks}
                disabled={isChecking}
                className="flex items-center gap-2"
              >
                <RefreshCw
                  className={`h-4 w-4 ${isChecking ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
            </div>

            {/* ========== Overall Status ========== */}
            <Card
              className={`mb-8 ${isChecking
                ? "border-2 border-gray-300 dark:border-gray-600"
                : allOperational
                  ? "border-2 border-green-500"
                  : "border-2 border-yellow-500"
                }`}
            >
              <CardHeader>
                <div className="flex items-center gap-3">
                  {isChecking ? (
                    <Loader2 className="h-8 w-8 text-gray-400 animate-spin" />
                  ) : allOperational ? (
                    <CheckCircle className="h-8 w-8 text-green-600" />
                  ) : (
                    <AlertCircle className="h-8 w-8 text-yellow-600" />
                  )}
                  <div>
                    <CardTitle className="text-2xl">
                      {isChecking
                        ? "Memeriksa layanan…"
                        : allOperational
                          ? "Semua Layanan Beroperasi Normal"
                          : `${operationalCount}/${services.length} Layanan Operational`}
                    </CardTitle>
                    <CardDescription>
                      {lastChecked
                        ? `Terakhir dicek: ${lastChecked.toLocaleString("id-ID", {
                          dateStyle: "full",
                          timeStyle: "medium",
                        })}`
                        : "Memulai pengecekan…"}
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>
            </Card>

            {/* ========== Service List ========== */}
            <Card className="mb-8">
              <CardHeader>
                <CardTitle>Status Layanan</CardTitle>
                <CardDescription>
                  Pengecekan langsung dari browser ke endpoint Supabase. Hasil
                  dapat bervariasi berdasarkan jaringan kamu.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {services.map((service, index) => (
                    <div
                      key={index}
                      className="flex items-center justify-between p-4 border rounded-lg"
                    >
                      <div className="flex items-center gap-4 flex-1">
                        <service.icon className="h-6 w-6 text-gray-600 dark:text-gray-400" />
                        <div className="flex-1">
                          <h3 className="font-semibold">{service.name}</h3>
                          <p className="text-sm text-gray-600 dark:text-gray-400">
                            {service.description}
                          </p>
                          {service.detail && (
                            <p className="text-xs text-gray-500 mt-1">
                              {service.detail}
                            </p>
                          )}
                        </div>
                      </div>
                      <Badge
                        className={`${STATUS_COLORS[service.status]} flex items-center gap-1`}
                      >
                        <StatusIcon status={service.status} />
                        {STATUS_LABELS[service.status]}
                      </Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* ========== Current Version ========== */}
            <Card className="mb-8 border-2 border-blue-200 dark:border-blue-800">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-6 w-6 text-blue-600" />
                  Versi Saat Ini
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-3xl font-bold text-blue-600">
                      {CURRENT_VERSION}
                    </p>
                    <p className="text-sm text-gray-500 mt-1">
                      Dirilis {VERSION_DATE}
                    </p>
                  </div>
                  <Button
                    variant="outline"
                    onClick={() => navigate("/changelog")}
                    className="flex items-center gap-2"
                  >
                    Lihat Changelog
                    <ExternalLink className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* ========== Infrastructure ========== */}
            <Card className="mb-8">
              <CardHeader>
                <CardTitle>Infrastruktur</CardTitle>
                <CardDescription>
                  Teknologi dan layanan yang digunakan Satset Note-taking
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-2 gap-4 text-sm">
                  <div className="p-3 border rounded-lg">
                    <p className="font-semibold mb-1">Frontend</p>
                    <p className="text-gray-600 dark:text-gray-400">
                      Vite + React + TypeScript + Tailwind CSS
                    </p>
                  </div>
                  <div className="p-3 border rounded-lg">
                    <p className="font-semibold mb-1">Database</p>
                    <p className="text-gray-600 dark:text-gray-400">
                      Supabase (PostgreSQL)
                    </p>
                  </div>
                  <div className="p-3 border rounded-lg">
                    <p className="font-semibold mb-1">Authentication</p>
                    <p className="text-gray-600 dark:text-gray-400">
                      Supabase Auth (Email, OAuth)
                    </p>
                  </div>
                  <div className="p-3 border rounded-lg">
                    <p className="font-semibold mb-1">AI Provider</p>
                    <p className="text-gray-600 dark:text-gray-400">
                      Anthropic Claude API
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      {securityClaims.limits.aiPhoto}
                    </p>
                  </div>
                  <div className="p-3 border rounded-lg">
                    <p className="font-semibold mb-1">Supabase Region</p>
                    <p className="text-gray-600 dark:text-gray-400">
                      Asia Pacific (Singapore)
                    </p>
                  </div>
                  <div className="p-3 border rounded-lg">
                    <p className="font-semibold mb-1">Enkripsi</p>
                    <p className="text-gray-600 dark:text-gray-400">
                      {securityClaims.statusValue}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* ========== Disclaimer ========== */}
            <Card className="mb-8 bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 text-amber-600" />
                  Catatan Penting
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-gray-700 dark:text-gray-300 space-y-2">
                <p>
                  Halaman ini melakukan{" "}
                  <strong>client-side health check</strong> &mdash; pengecekan
                  langsung dari browser kamu ke endpoint Supabase. Ini bukan
                  pengganti monitoring server-side 24/7.
                </p>
                <p>
                  Hasil &quot;Operational&quot; berarti layanan bisa dijangkau
                  dari jaringan kamu saat ini. Jika kamu mengalami masalah
                  padahal semua terlihat hijau, kemungkinan penyebabnya spesifik
                  pada akun, data, atau koneksi jaringan kamu.
                </p>
              </CardContent>
            </Card>

            {/* ========== Having Issues ========== */}
            <Card className="mb-8">
              <CardHeader>
                <CardTitle>Mengalami Masalah?</CardTitle>
                <CardDescription>
                  Jika kamu mengalami kendala yang tidak tercakup di halaman ini
                </CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-600 dark:text-gray-400 mb-4">
                  Cek Pusat Bantuan untuk panduan troubleshooting, atau hubungi
                  support jika butuh bantuan lebih lanjut.
                </p>
                <div className="flex flex-wrap gap-3">
                  <Button variant="outline" onClick={() => navigate("/help")}>
                    Pusat Bantuan
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => navigate("/changelog")}
                  >
                    Changelog
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* ========== Back ========== */}
            <div className="flex justify-center">
              <Button onClick={() => navigate("/")} size="lg">
                Kembali ke Beranda
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Status;
