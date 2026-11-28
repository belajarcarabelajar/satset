/**
 * @file Integrations management page for Telegram, Obsidian Sync, and API keys.
 *
 * @route /app/integrations
 * @access Protected — requires authentication and a Pro or Team subscription for full access.
 * @exports Integrations — Default page component for configuring third-party integrations.
 * @see src/components/integrations/ for the individual integration card components.
 * @see src/hooks/useSubscription.ts for subscription-gating logic.
 */
import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { useSubscription } from '@/hooks/useSubscription';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ArrowLeft, CheckCircle, Lock, Sparkles } from 'lucide-react';
import { Helmet } from "react-helmet-async";
import { ObsidianSyncCard } from '@/components/integrations/ObsidianSyncCard';
import { TelegramIntegrationCard } from '@/components/integrations/TelegramIntegrationCard';
import { ApiKeysManager } from '@/components/integrations/ApiKeysManager';
import { AgentPairingCard } from '@/components/integrations/AgentPairingCard';

/**
 * Integrations page component.
 *
 * Provides configuration cards for Obsidian Sync, Telegram bot, and REST API
 * keys. Access to integration features is gated behind a Pro or Team
 * subscription; free users see an upgrade prompt.
 *
 * @route /app/integrations
 * @returns The Integrations page UI.
 */
const Integrations = () => {
    const { user, isLoading: authLoading } = useAuth();
    const navigate = useNavigate();
    const { isPro, isTeam, isLoading: subLoading } = useSubscription();
    const hasIntegrationAccess = isPro || isTeam;

    useEffect(() => {
        if (!user && !authLoading) {
            navigate('/auth');
        }
    }, [user, authLoading, navigate]);

    if (authLoading || subLoading) {
        return (
            <div className="flex items-center justify-center h-screen">
                <span className="text-lg">Loading...</span>
            </div>
        );
    }

    // Lock gate: only Pro or Team can access integrations
    if (!hasIntegrationAccess) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
                <div className="container mx-auto px-4 py-8">
                    <div className="max-w-2xl mx-auto">
                        <div className="flex items-center gap-4 mb-8">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => navigate('/app')}
                                className="h-10 w-10"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </Button>
                            <div>
                                <h1 className="text-3xl font-bold">Integrations</h1>
                                <p className="text-gray-600 dark:text-gray-400">
                                    Hubungkan Satset dengan alat eksternal
                                </p>
                            </div>
                        </div>

                        <Card className="border-violet-200 dark:border-violet-800">
                            <CardContent className="flex flex-col items-center text-center gap-5 py-14 px-8">
                                <div className="p-4 rounded-full bg-violet-100 dark:bg-violet-900/40">
                                    <Lock className="h-10 w-10 text-violet-600 dark:text-violet-400" />
                                </div>
                                <div className="space-y-2">
                                    <h2 className="text-xl font-bold">Fitur Khusus Pro &amp; Team</h2>
                                    <p className="text-sm text-muted-foreground max-w-sm">
                                        Integrasi eksternal (Obsidian Sync &amp; API Keys) hanya tersedia untuk pengguna dengan paket <strong>Pro</strong> atau <strong>Team</strong>.
                                    </p>
                                </div>
                                <div className="w-full max-w-xs space-y-2 text-left text-sm">
                                    <div className="flex items-center gap-2 text-muted-foreground">
                                        <CheckCircle className="h-4 w-4 text-violet-500 shrink-0" />
                                        <span>Sinkronisasi catatan ke Obsidian</span>
                                    </div>
                                    <div className="flex items-center gap-2 text-muted-foreground">
                                        <CheckCircle className="h-4 w-4 text-violet-500 shrink-0" />
                                        <span>Generate &amp; kelola API Keys</span>
                                    </div>
                                    <div className="flex items-center gap-2 text-muted-foreground">
                                        <CheckCircle className="h-4 w-4 text-violet-500 shrink-0" />
                                        <span>Integrasi Telegram Bot</span>
                                    </div>
                                </div>
                                <Button
                                    onClick={() => navigate('/pricing')}
                                    className="bg-violet-600 hover:bg-violet-700 text-white gap-2"
                                >
                                    <Sparkles className="h-4 w-4" />
                                    Upgrade ke Pro
                                </Button>
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        );
    }

    const siteUrl = "https://satset.belajarcarabelajar.com";
    const pageUrl = `${siteUrl}/integrations`;
    const title = "Integrations - Satset Note-taking";
    const description = "Manage external integrations for Satset Note-taking. Connect with Obsidian and other tools.";
    const imageUrl = "https://storage.googleapis.com/gpt-engineer-file-uploads/a0sdQp4s3gMMZYU4tiVFgibKXcv2/social-images/social-1763461850091-1f4dd.png";

    return (
        <>
            <Helmet>
                <title>{title}</title>
                <meta name="description" content={description} />
                <link rel="canonical" href={pageUrl} />
                <meta name="robots" content="noindex, nofollow" />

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
            </Helmet>
            <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
                <div className="container mx-auto px-4 py-8">
                    <div className="max-w-2xl mx-auto">
                        <div className="flex items-center gap-4 mb-8">
                            <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => navigate('/app')}
                                className="h-10 w-10"
                            >
                                <ArrowLeft className="h-4 w-4" />
                            </Button>
                            <div>
                                <h1 className="text-3xl font-bold">Integrations</h1>
                                <p className="text-gray-600 dark:text-gray-400">
                                    Hubungkan Satset dengan alat eksternal
                                </p>
                            </div>
                        </div>

                        <div className="space-y-6">
                            <ObsidianSyncCard />
                            <TelegramIntegrationCard />
                            <ApiKeysManager />
                            <AgentPairingCard hasPlanAccess={hasIntegrationAccess} />
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
};

export default Integrations;
