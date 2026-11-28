/**
 * @file ObsidianSyncCard.tsx
 * @description Informational card on the integrations page explaining how to
 * set up bidirectional Obsidian vault synchronisation using the Satset Sync
 * plugin. Links to the detailed installation guide page.
 *
 * Exported: {@link ObsidianSyncCard}
 *
 * @module components/integrations
 */

import { Link } from 'react-router';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Plug, ExternalLink } from 'lucide-react';

/**
 * Setup instructions card for Obsidian bidirectional sync.
 *
 * Explains the four-step process (generate API key → install plugin → paste
 * key → auto-sync) and provides a link to the full installation guide.
 */
export function ObsidianSyncCard() {
    return (
        <Card className="border-violet-200 dark:border-violet-800">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <Plug className="h-5 w-5 text-violet-600" />
                    Obsidian Sync
                </CardTitle>
                <CardDescription>
                    Sinkronkan catatan Satset Anda dengan vault Obsidian lokal menggunakan plugin Satset Sync.
                </CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    <div className="bg-violet-50 dark:bg-violet-950/30 rounded-lg p-4 border border-violet-200 dark:border-violet-800">
                        <h4 className="font-semibold text-sm mb-2">Cara kerja:</h4>
                        <ol className="text-sm text-gray-600 dark:text-gray-400 space-y-1 list-decimal list-inside">
                            <li>Generate API key di bawah</li>
                            <li>Install plugin "Satset Sync" di Obsidian</li>
                            <li>Tempelkan API key di pengaturan plugin</li>
                            <li>Catatan Anda akan tersinkronisasi secara otomatis!</li>
                        </ol>
                    </div>
                    <Link
                        to="/app/obsidian-sync"
                        className="inline-flex items-center gap-2 text-sm text-violet-600 hover:text-violet-700 dark:text-violet-400"
                    >
                        <ExternalLink className="h-4 w-4" />
                        Panduan Instalasi & Dokumentasi
                    </Link>
                </div>
            </CardContent>
        </Card>
    );
}
