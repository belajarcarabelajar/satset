/**
 * @file FeaturePreviewAudioRecording.tsx
 * @description Static, non-interactive preview of the audio recording feature.
 * Renders a mock recorder panel with an animated waveform and control buttons
 * to illustrate the in-app recording experience on the demo/landing page.
 *
 * The component is wrapped with `pointer-events-none select-none` so it cannot
 * be accidentally interacted with.
 *
 * @module components/demo/previews
 */

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Mic, Square, Pause } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Static preview card illustrating the audio recording feature.
 *
 * Renders a blurred note-editor background with a centred recorder panel
 * showing an animated waveform, a timer mock, and Pause/Stop buttons.
 * Not interactive — display only.
 */
const FeaturePreviewAudioRecording = () => {
  return (
    <div className="relative rounded-lg border overflow-hidden shadow-lg pointer-events-none select-none">
      <div className="absolute top-2 right-2 z-10">
        <Badge variant="secondary" className="text-xs">
          Audio Recording Preview
        </Badge>
      </div>
      <div className="bg-background text-foreground h-[400px] md:h-[500px] flex items-center justify-center relative">
        {/* Blurred Background - Note Editor Mockup */}
        <div className="absolute inset-0 opacity-30 blur-xs p-6">
          <div className="border-b pb-4 mb-4">
            <input
              type="text"
              className="w-full bg-transparent border-none outline-hidden font-semibold text-lg"
              value="Catatan Meeting"
              readOnly
            />
          </div>
          <div className="text-sm text-muted-foreground space-y-2">
            <p>Diskusi dengan tim tentang...</p>
            <p>Action items yang perlu dilakukan...</p>
          </div>
        </div>

        {/* Audio Recorder Panel */}
        <div className="relative z-10 w-full max-w-md mx-auto px-4">
          <div className="bg-background border-2 border-primary/30 rounded-2xl shadow-2xl p-6 md:p-8 space-y-6">
            {/* Header */}
            <div className="text-center space-y-2">
              <div className="flex items-center justify-center gap-2">
                <div className="h-2 w-2 rounded-full bg-red-500 animate-pulse"></div>
                <span className="text-sm font-medium text-muted-foreground">Merekam...</span>
              </div>
              <div className="text-3xl md:text-4xl font-bold font-mono">00:42</div>
            </div>

            {/* Waveform Visualization */}
            <div className="flex items-center justify-center gap-1 h-20 md:h-24">
              {[...Array(24)].map((_, i) => {
                const heights = [8, 16, 24, 32, 40, 48, 40, 32, 24, 16, 20, 32, 40, 36, 28, 20, 16, 24, 32, 28, 20, 16, 12, 8];
                return (
                  <div
                    key={i}
                    className={cn(
                      "w-1 md:w-1.5 bg-primary rounded-full transition-all duration-150",
                      "animate-pulse"
                    )}
                    style={{
                      height: `${heights[i]}px`,
                      animationDelay: `${i * 50}ms`,
                    }}
                  />
                );
              })}
            </div>

            {/* Controls */}
            <div className="flex items-center justify-center gap-4">
              <Button
                size="icon"
                variant="outline"
                className="h-12 w-12 rounded-full"
              >
                <Pause className="h-5 w-5" />
              </Button>
              <Button
                size="icon"
                variant="destructive"
                className="h-16 w-16 rounded-full"
              >
                <Square className="h-6 w-6" />
              </Button>
            </div>

            {/* Info Text */}
            <p className="text-center text-xs text-muted-foreground">
              Tekan Stop untuk mengakhiri dan transkripsi otomatis
            </p>
          </div>

          {/* Annotation */}
          <div className="mt-6 flex items-center justify-center gap-2 text-sm font-medium bg-primary/10 px-4 py-3 rounded-lg border border-primary/20">
            <Mic className="h-4 w-4 text-primary" />
            <span>🎙️ Rekam catatan langsung dengan suara</span>
          </div>
        </div>

        {/* Floating Microphone Button (positioned) */}
        <div className="absolute bottom-6 right-6">
          <Button
            size="icon"
            className="h-14 w-14 rounded-full shadow-xl bg-primary hover:bg-primary/90"
          >
            <Mic className="h-6 w-6" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default FeaturePreviewAudioRecording;
