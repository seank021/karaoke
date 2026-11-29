"use client";

import { useState } from "react";
import { ControlBar } from "@/components/ControlBar";
import { HintBanner } from "@/components/HintBanner";
import { OverviewCanvas } from "@/components/OverviewCanvas";
import { ResultsDialog } from "@/components/ResultsDialog";
import { StageCanvas } from "@/components/StageCanvas";
import { Button } from "@/components/ui/button";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { useKaraoke } from "@/hooks/useKaraoke";
import { t, variantFor } from "@/lib/copy";
import { Play } from "lucide-react";

/** Top-level screen: control bar, stage, hint and results dialog. */
export function KaraokeApp() {
  const k = useKaraoke();
  const bp = useBreakpoint();
  const variant = variantFor(bp);
  const [dragging, setDragging] = useState(false);

  return (
    <div className="flex h-dvh flex-col">
      <ControlBar
        songs={k.songs}
        songId={k.songId}
        settings={k.settings}
        onSettingsChange={k.updateSettings}
        playing={k.playing}
        canSave={k.canSave}
        onStartStop={k.startStop}
        onSave={k.saveTake}
        onSongChange={k.selectSong}
        onLoadFiles={k.loadFiles}
        onCalibrate={k.calibrate}
      />

      <main
        className={`relative flex min-h-0 flex-1 flex-col pb-[calc(env(safe-area-inset-bottom)+4.5rem)] sm:pb-0 ${
          dragging ? "ring-2 ring-inset ring-primary" : ""
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void k.loadFiles([...e.dataTransfer.files]);
        }}
      >
        <div className="relative min-h-[280px] flex-1">
          <StageCanvas session={k.session} />
          {bp === "desktop" && !k.playing && k.songId && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Button
                className="pointer-events-auto h-14 min-w-40 gap-2 px-8 text-base font-medium"
                onClick={k.startStop}
              >
                <Play className="size-5 fill-current" />
                {t("start", variant)}
              </Button>
            </div>
          )}
        </div>
        <HintBanner variant={variant} />
        <p className="hidden px-4 pb-2 text-center text-xs text-muted-foreground max-sm:portrait:block">
          Rotate your phone for a bigger stage.
        </p>
      </main>

      <ResultsDialog
        open={k.result != null}
        result={k.result}
        onAgain={k.startStop}
        onClose={k.closeResult}
      >
        <OverviewCanvas session={k.session} />
      </ResultsDialog>

      {k.error && (
        <div
          role="alert"
          className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-50 flex items-center justify-between gap-3 rounded-lg border bg-card p-3 text-sm shadow-lg sm:inset-x-auto sm:right-4 sm:bottom-4 sm:max-w-sm"
        >
          <span>{k.error}</span>
          <Button size="sm" variant="outline" onClick={k.dismissError}>
            OK
          </Button>
        </div>
      )}
    </div>
  );
}
