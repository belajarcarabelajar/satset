/**
 * @file Usage limits and quota dashboard page, with the personal writing statistics below.
 *
 * @route /app/usage (also the target of the old /app/stats and /stats links)
 * @access Protected, requires authentication; inside the E2EE gate because the Statistik section reads notes.
 * @exports Usage: default page component, the "Penggunaan" section (usage against plan limits), then the "Statistik" section.
 * @see src/hooks/useSubscription.ts for USAGE_LIMITS constants and subscription tier resolution.
 */
import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router';
import { useAuth } from '@/hooks/useAuth';
import { useSubscription, USAGE_LIMITS } from '@/hooks/useSubscription';
import { api } from '@/api/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Button } from '@/components/ui/button';
import { ArrowLeft, Activity, RefreshCw, AlertCircle, Info, Zap } from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import PersonalStats from './usage/PersonalStats';

interface UserUsageData {
    metric_name: string;
    usage_count: number;
    period_type: string;
    reset_at: string;
}

/**
 * Usage dashboard page component.
 *
 * Fetches the user's current usage metrics (notes count, AI title generations,
 * AI labels, audio transcriptions, image OCR, and API calls) from the D1 API and
 * renders progress bars against the limits defined for the user's subscription
 * tier. Supports manual refresh.
 *
 * @route /app/usage
 * @returns The Usage page UI.
 */
const Usage = () => {
    const { user, isLoading: authLoading } = useAuth();
    const { currentTier, isLoading: subLoading, isPro, isTeam, isCreatorBypass } = useSubscription();
    const navigate = useNavigate();

    const [usageData, setUsageData] = useState<Record<string, UserUsageData>>({});
    const [totalNotes, setTotalNotes] = useState<number>(0);
    const [isLoading, setIsLoading] = useState(true);

    const fetchUsage = useCallback(async () => {
        if (!user?.id) return;
        setIsLoading(true);
        try {
            const { data, error } = await api
                .from('user_usage')
                .select('*')
                .eq('user_id', user.id);

            if (error) {
                console.log('Error fetching usage:', error);
                return;
            }

            const usageMap: Record<string, UserUsageData> = {};
            data?.forEach((item) => {
                usageMap[item.metric_name] = item;
            });
            setUsageData(usageMap);

            // Fetch note limits
            const { count: noteCount, error: countError } = await api
                .from('notes')
                .select('*', { count: 'exact', head: true })
                .eq('user_id', user.id);

            if (!countError && noteCount !== null) {
                setTotalNotes(noteCount);
            }
        } catch (err) {
            console.log('Unexpected error fetching usage', err);
        } finally {
            setIsLoading(false);
        }
    }, [user]);

    useEffect(() => {
        if (!user && !authLoading) {
            navigate('/auth');
            return;
        }

        if (user && !subLoading) {
            fetchUsage();
        }
    }, [user, authLoading, subLoading, navigate, fetchUsage]);

    if (authLoading || subLoading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <span className="text-lg flex items-center gap-2">
                    <RefreshCw className="animate-spin w-5 h-5" /> Loading...
                </span>
            </div>
        );
    }

    const baseLimits = USAGE_LIMITS[currentTier] || USAGE_LIMITS['free'];

    // Apply creator bypass to show unlimited for all limits
    const limits = { ...baseLimits };
    if (isCreatorBypass) {
        for (const key in limits) {
            limits[key] = { ...limits[key], limit: -1 };
        }
    }

    // Identify display name for tier
    const tierName = isCreatorBypass ? 'Creator (Unlimited)' : isTeam ? 'Team' : isPro ? 'Pro' : 'Free';

    // Format date helper
    const formatResetDate = (dateString?: string) => {
        if (!dateString) return 'N/A';
        const date = new Date(dateString);
        // if future is more than 50 years, consider it 'Never' or 'Lifetime'
        if (date.getFullYear() > 2080) return 'Lifetime';
        return new Intl.DateTimeFormat('id-ID', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        }).format(date);
    };

    return (
        <>
            <Helmet>
                <title>Penggunaan & Statistik - Satset Note-taking</title>
                <meta name="robots" content="noindex, nofollow" />
            </Helmet>

            <div className="min-h-screen bg-gray-50 dark:bg-gray-900 pb-12">
                <div className="container mx-auto px-4 py-8 landscape:py-4">
                    <div className="max-w-3xl mx-auto">
                        {/* Header */}
                        <div className="flex items-center justify-between mb-8 landscape:mb-4">
                            <div className="flex items-center gap-4">
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => navigate('/app/profile')}
                                    className="h-10 w-10"
                                >
                                    <ArrowLeft className="h-4 w-4" />
                                </Button>
                                <div>
                                    <h1 className="text-3xl font-bold flex items-center gap-2">
                                        <Activity className="w-8 h-8 text-primary" />
                                        Penggunaan & Statistik
                                    </h1>
                                    <p className="text-gray-600 dark:text-gray-400">
                                        Lacak penggunaan fitur, limit paket, dan statistik menulis Anda
                                    </p>
                                </div>
                            </div>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={fetchUsage}
                                className="hidden sm:flex gap-2"
                                disabled={isLoading}
                            >
                                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
                                Refresh
                            </Button>
                        </div>

                        <div className="space-y-8">
                            <section aria-labelledby="usage-penggunaan" className="space-y-4">
                                <h2 id="usage-penggunaan" className="text-2xl font-semibold">Penggunaan</h2>

                                {/* Current Plan Card */}
                                <Card className="mb-8 border-primary/20 shadow-xs bg-linear-to-br from-white to-primary/5 dark:from-gray-800 dark:to-primary/10">
                                    <CardContent className="p-6">
                                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                                            <div>
                                                <h3 className="text-lg font-semibold text-muted-foreground mb-1">Paket Aktif Saat Ini</h3>
                                                <div className="flex items-center gap-2">
                                                    <Zap className="w-6 h-6 text-yellow-500 fill-yellow-500" />
                                                    <span className="text-3xl font-bold">{tierName} Plan</span>
                                                </div>
                                            </div>
                                            {tierName === 'Free' && (
                                                <Button onClick={() => navigate('/pricing')} className="shrink-0">
                                                    Upgrade Paket
                                                </Button>
                                            )}
                                        </div>
                                    </CardContent>
                                </Card>

                                {/* Usage Details Grid */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    {Object.entries(limits).map(([metricKey, limitData]) => {
                                        let currentCount: number;
                                        let resetAt = undefined;

                                        if (metricKey === 'note_limit') {
                                            currentCount = totalNotes;
                                        } else {
                                            const dbData = usageData[metricKey];
                                            currentCount = dbData ? Number(dbData.usage_count) : 0;
                                            resetAt = dbData?.reset_at;
                                        }

                                        const maxLimit = limitData.limit;

                                        const isUnlimited = maxLimit === -1;
                                        // Calculate percentage
                                        let percentage = 0;
                                        if (!isUnlimited) {
                                            percentage = Math.min((currentCount / maxLimit) * 100, 100);
                                        }

                                        // Determine status color
                                        let statusColor = "bg-primary";
                                        if (!isUnlimited) {
                                            if (percentage >= 100) statusColor = "bg-destructive";
                                            else if (percentage >= 80) statusColor = "bg-yellow-500";
                                        }

                                        return (
                                            <Card key={metricKey} className="overflow-hidden shadow-xs hover:shadow-md transition-shadow">
                                                <CardHeader className="pb-3 bg-gray-50/50 dark:bg-gray-800/50">
                                                    <CardTitle className="text-base flex justify-between items-center">
                                                        <span className="font-medium">{limitData.label}</span>
                                                        {isUnlimited ? (
                                                            <span className="text-sm font-bold text-green-600 dark:text-green-400 bg-green-100 dark:bg-green-900/30 px-2 py-0.5 rounded-full">
                                                                Unlimited
                                                            </span>
                                                        ) : (
                                                            <span className="text-sm text-muted-foreground">
                                                                {currentCount} / {maxLimit}
                                                            </span>
                                                        )}
                                                    </CardTitle>
                                                    <CardDescription className="text-xs">
                                                        {limitData.period === 'daily' ? 'Di-reset setiap hari' : limitData.period === 'monthly' ? 'Di-reset setiap bulan' : 'Siklus khusus'}
                                                    </CardDescription>
                                                </CardHeader>
                                                <CardContent className="pt-4 pb-2">
                                                    {!isUnlimited ? (
                                                        <div className="space-y-2">
                                                            <Progress value={percentage} className="h-2" indicatorClassName={statusColor} />
                                                            {percentage >= 100 && (
                                                                <p className="text-xs text-destructive flex items-center gap-1 mt-2">
                                                                    <AlertCircle className="w-3 h-3" /> Limit telah tercapai
                                                                </p>
                                                            )}
                                                        </div>
                                                    ) : (
                                                        <div className="flex items-center gap-2 text-sm text-muted-foreground bg-gray-50 dark:bg-gray-800/50 p-3 rounded-md border border-dashed">
                                                            <Info className="w-4 h-4 text-primary" />
                                                            Tanpa batasan pemakaian
                                                        </div>
                                                    )}
                                                </CardContent>

                                                {resetAt && !isUnlimited && (
                                                    <CardFooter className="pt-0 pb-4">
                                                        <p className="text-xs text-muted-foreground w-full text-right mt-1">
                                                            Reset pada: <span className="font-medium">{formatResetDate(resetAt)}</span>
                                                        </p>
                                                    </CardFooter>
                                                )}
                                            </Card>
                                        );
                                    })}
                                </div>
                            </section>

                            <section aria-labelledby="usage-statistik" className="space-y-4">
                                <h2 id="usage-statistik" className="text-2xl font-semibold">Statistik</h2>
                                <PersonalStats />
                            </section>
                        </div>

                    </div>
                </div>
            </div>
        </>
    );
};

export default Usage;
