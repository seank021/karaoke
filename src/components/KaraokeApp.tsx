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
import { Play, Square } from "lucide-react";
import { HIGH_LATENCY_SECONDS } from "@/core/latency";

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
        songDuration={k.session.song?.song.duration ?? 0}
        canSave={k.canSave}
        onStartStop={k.startStop}
        onSave={k.saveTake}
        onSongChange={k.selectSong}
        onLoadFiles={k.loadFiles}
        onCalibrate={k.calibrate}
        onTestMic={k.testMic}
        onRecordMic={k.recordMic}
        microphones={k.microphones}
        microphoneDeviceId={k.microphoneDeviceId}
        onMicrophoneChange={k.selectMicrophone}
        latencySource={k.latencySource}
        onReplayTake={k.replayTake}
        hearReplayVoice={k.hearReplayVoice}
        onHearReplayVoiceChange={k.onHearReplayVoiceChange}
      />

      {k.settings.inputMode === "mic" && k.settings.latency > HIGH_LATENCY_SECONDS && (
        <div
          role="status"
          className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-center text-xs text-amber-100"
        >
          {t("highLatencyWarning", variant)}
        </div>
      )}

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
          {bp === "desktop" && (
            <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
              <div className="pointer-events-auto rounded-full border bg-card/80 p-2 shadow-sm backdrop-blur">
                <Button
                  size="icon"
                  aria-label={k.playing ? t("stop", variant) : t("start", variant)}
                  title={k.playing ? t("stop", variant) : t("start", variant)}
                  disabled={!k.playing && !k.songId}
                  className={`size-14 rounded-full ${
                    k.playing
                      ? "bg-destructive/15 text-destructive hover:bg-destructive/25"
                      : ""
                  }`}
                  onClick={k.startStop}
                >
                  {k.playing ? (
                    <Square className="size-6 fill-current" />
                  ) : (
                    <Play className="size-6 fill-current" />
                  )}
                </Button>
              </div>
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
        onSaveImage={k.saveImage}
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
