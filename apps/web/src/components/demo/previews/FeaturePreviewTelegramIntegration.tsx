/**
 * @file FeaturePreviewTelegramIntegration.tsx
 * @description Static, non-interactive preview of the Telegram bot integration.
 * Illustrates the flow: a user sends a message to the Satset Telegram bot, and
 * the message appears as a note in Satset. Includes a mock Telegram chat UI
 * and the resulting note card.
 *
 * @module components/demo/previews
 */

import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { MessageCircle, ArrowRight, FileText, Bell } from "lucide-react";

/**
 * Static preview of the Telegram integration feature.
 *
 * Renders a notification banner, a mock Telegram chat card showing a user
 * message and bot confirmation, an arrow, and a resulting Satset note card.
 * Not interactive — display only.
 */
const FeaturePreviewTelegramIntegration = () => {
  return (
    <div className="relative rounded-lg border overflow-hidden shadow-lg pointer-events-none select-none">
      <div className="absolute top-2 right-2 z-10">
        <Badge variant="secondary" className="text-xs">
          Telegram Integration Preview
        </Badge>
      </div>
      <div className="bg-background text-foreground min-h-[400px] md:min-h-[500px] p-6 md:p-8">
        {/* Header */}
        <div className="text-center mb-8 md:mb-12">
          <h3 className="text-xl md:text-2xl font-bold mb-2">
            Integrasi Telegram
          </h3>
          <p className="text-sm text-muted-foreground">
            Kirim catatan langsung dari aplikasi Telegram favorit Anda
          </p>
        </div>

        {/* Notification Banner */}
        <div className="mb-8 md:mb-10">
          <div className="bg-blue-500/10 border-2 border-blue-500/30 rounded-lg p-4 flex items-center gap-3">
            <Bell className="h-5 w-5 text-blue-500 shrink-0" />
            <div className="flex-1">
              <p className="text-sm font-medium">📨 3 pesan baru dari Telegram Inbox</p>
            </div>
            <Badge variant="secondary" className="bg-blue-500 text-white text-xs">
              Baru
            </Badge>
          </div>
        </div>

        {/* Integration Flow */}
        <div className="flex flex-col md:flex-row items-center justify-center gap-6 md:gap-8 mb-8">
          {/* Telegram Chat Mockup */}
          <Card className="w-full md:w-72 border-2">
            <CardContent className="p-4">
              {/* Telegram Header */}
              <div className="flex items-center gap-2 mb-4 pb-3 border-b">
                <div className="h-10 w-10 rounded-full bg-blue-500 flex items-center justify-center">
                  <MessageCircle className="h-5 w-5 text-white" />
                </div>
                <div>
                  <p className="font-semibold text-sm">Satset Bot</p>
                  <p className="text-xs text-muted-foreground">Online</p>
                </div>
              </div>

              {/* Chat Messages */}
              <div className="space-y-3">
                {/* User Message */}
                <div className="flex justify-end">
                  <div className="bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-4 py-2 max-w-[80%]">
                    <p className="text-sm">Kirim note cepat dari Telegram!</p>
                    <p className="text-xs opacity-70 mt-1">14:23</p>
                  </div>
                </div>

                {/* Bot Response */}
                <div className="flex justify-start">
                  <div className="bg-muted rounded-2xl rounded-tl-sm px-4 py-2 max-w-[80%]">
                    <p className="text-sm">✅ Note berhasil disimpan!</p>
                    <p className="text-xs text-muted-foreground mt-1">14:23</p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Arrow */}
          <div className="flex items-center justify-center">
            <ArrowRight className="h-8 w-8 text-primary rotate-90 md:rotate-0" />
          </div>

          {/* Satset Note Card */}
          <Card className="w-full md:w-72 border-2 border-primary/30">
            <CardContent className="p-4">
              <div className="flex items-center gap-2 mb-3">
                <FileText className="h-5 w-5 text-primary" />
                <h4 className="font-semibold text-sm">Note di Satset</h4>
              </div>

              <div className="space-y-3">
                <div className="p-3 rounded-lg border bg-muted/30">
                  <p className="text-sm font-medium mb-2">
                    Kirim note cepat dari Telegram!
                  </p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Dari: Telegram</span>
                    <Badge variant="outline" className="text-[10px]">
                      telegram
                    </Badge>
                  </div>
                </div>

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <div className="h-1.5 w-1.5 rounded-full bg-green-500"></div>
                  <span>Tersinkron otomatis</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Annotation */}
        <div className="flex items-center justify-center gap-2 text-sm font-medium bg-primary/10 px-4 py-3 rounded-lg border border-primary/20">
          <MessageCircle className="h-4 w-4 text-primary" />
          <span>📱 Kirim note langsung dari Telegram</span>
        </div>
      </div>
    </div>
  );
};

export default FeaturePreviewTelegramIntegration;
