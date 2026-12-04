"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { AudioLines, Mic, Settings2, Timer } from "lucide-react";
import { SongPicker } from "@/components/SongPicker";
import { SettingsControls } from "@/components/SettingsControls";
import { CalibrateDialog } from "@/components/CalibrateDialog";
import { MicTestDialog } from "@/components/MicTestDialog";
import type { MicTestOptions } from "@/core/engine";
import { t, variantFor } from "@/lib/copy";
import type { CalibrationOptions } from "@/core/calibration";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import type { Settings } from "@/core/types";
import type { MicrophoneOption } from "@/hooks/useKaraoke";
import type { LatencySource } from "@/core/latency";
export interface ControlBarProps {
  songs: { id: string; label: string }[];
  songId: string | null;
  settings: Settings;
  onSettingsChange(patch: Partial<Settings>): void;
  playing: boolean;
  songDuration: number;
  canSave: boolean;
  onStartStop(): void;
  onSave(): void;
  onSongChange(id: string): void;
  onLoadFiles(files: File[]): void;
  onCalibrate(options: CalibrationOptions): Promise<number | null>;
  onTestMic(options: MicTestOptions): Promise<void>;
  onRecordMic(seconds: number, signal?: AbortSignal): Promise<Blob>;
  microphones: MicrophoneOption[];
  microphoneDeviceId: string;
  onMicrophoneChange(deviceId: string): void;
  latencySource: LatencySource;
  onReplayTake(file: File): void;
  hearReplayVoice: boolean;
  onHearReplayVoiceChange(enabled: boolean): void;
}
export function ControlBar(props: ControlBarProps) {
  const bp = useBreakpoint();
  const variant = variantFor(bp);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [calibrationOpen, setCalibrationOpen] = useState(false);
  const [micTestOpen, setMicTestOpen] = useState(false);
  const latencyText = t(
    props.latencySource === "calibrated" ? "latencyCalibrated" : "latencyEstimated",
    variant,
  ).replace("{N}", String(Math.round(props.settings.latency * 1000)));
  const start = (
    <Button className="h-11 min-w-24 sm:h-10" onClick={props.onStartStop}>
      {props.playing ? `■ ${t("stop", variant)}` : `▶ ${t("start", variant)}`}
    </Button>
  );
  const save = (
    <Button
      variant="outline"
      className="h-11 sm:h-10"
      disabled={!props.canSave}
      onClick={props.onSave}
    >
      {t("save", variant)}
    </Button>
  );
  const picker = (
    <SongPicker
      songs={props.songs}
      songId={props.songId}
      onSongChange={props.onSongChange}
      onLoadFiles={props.onLoadFiles}
      variant={variant}
    />
  );
  const desktopPicker = (
    <SongPicker
      songs={props.songs}
      songId={props.songId}
      onSongChange={props.onSongChange}
      onLoadFiles={props.onLoadFiles}
      variant={variant}
      layout="toolbar"
    />
  );
  const settings = (
    <SettingsControls
      settings={props.settings}
      onSettingsChange={props.onSettingsChange}
      variant={variant}
      layout="stacked"
      playing={props.playing}
      songDuration={props.songDuration}
      onCalibrate={() => setCalibrationOpen(true)}
      onTestMic={() => setMicTestOpen(true)}
      microphones={props.microphones}
      microphoneDeviceId={props.microphoneDeviceId}
      onMicrophoneChange={props.onMicrophoneChange}
      latencySource={props.latencySource}
      onReplayTake={(file) => {
        setSettingsOpen(false);
        props.onReplayTake(file);
      }}
      hearReplayVoice={props.hearReplayVoice}
      onHearReplayVoiceChange={props.onHearReplayVoiceChange}
    />
  );
  return (
    <>
      {bp === "desktop" ? (
        <header className="min-w-0">
          <div className="flex h-14 items-center gap-6 border-b bg-card px-6">
            <div className="flex shrink-0 items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Mic className="size-4" />
              </div>
              <span className="text-[15px] font-semibold tracking-tight">
                Perfect Score
              </span>
            </div>
            <div className="min-w-0 max-w-xl flex-1">{desktopPicker}</div>
            <div className="ml-auto flex items-center gap-2">
              {props.settings.inputMode === "mic" && (
                <Button
                  variant="ghost"
                  className="h-10 px-3 text-muted-foreground"
                  disabled={props.playing}
                  onClick={() => setMicTestOpen(true)}
                >
                  <AudioLines className="size-4" />
                  {t("testMic", variant)}
                </Button>
              )}
              {props.settings.inputMode === "mic" && (
                <div className="flex min-w-0 items-center gap-1">
                  <Button
                    variant="ghost"
                    className="h-10 shrink-0 px-3 text-muted-foreground"
                    disabled={props.playing}
                    onClick={() => setCalibrationOpen(true)}
                  >
                    <Timer className="size-4" />
                    {t("calibrate", variant)}
                  </Button>
                  <span className="whitespace-nowrap text-xs text-muted-foreground">
                    {latencyText}
                  </span>
                </div>
              )}
              <Button
                variant="outline"
                className="h-10 px-4"
                disabled={!props.canSave}
                onClick={props.onSave}
              >
                {t("save", variant)}
              </Button>
            </div>
          </div>
          <SettingsControls
            settings={props.settings}
            onSettingsChange={props.onSettingsChange}
            variant={variant}
            layout="toolbar"
            playing={props.playing}
            songDuration={props.songDuration}
            onCalibrate={() => setCalibrationOpen(true)}
            onTestMic={() => setMicTestOpen(true)}
            microphones={props.microphones}
            microphoneDeviceId={props.microphoneDeviceId}
            onMicrophoneChange={props.onMicrophoneChange}
            latencySource={props.latencySource}
            onReplayTake={props.onReplayTake}
            hearReplayVoice={props.hearReplayVoice}
            onHearReplayVoiceChange={props.onHearReplayVoiceChange}
          />
        </header>
      ) : bp === "tablet" ? (
        <header className="flex flex-wrap items-center gap-3 border-b bg-card px-4 py-2">
          <div className="text-base font-bold">🎤 Perfect Score</div>
          <div className="min-w-52 flex-1">{picker}</div>
          {start}
          <Button
            variant="outline"
            className="h-11 sm:h-10"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings2 className="size-4" />
            {t("settings", variant)}
          </Button>
        </header>
      ) : (
        <>
          <header className="flex items-center gap-2 border-b bg-card px-3 py-2">
            <div className="min-w-0 flex-1">{picker}</div>
            <Button
              variant="outline"
              size="icon"
              aria-label="Settings"
              className="size-11 shrink-0"
              onClick={() => setSettingsOpen(true)}
            >
              <Settings2 className="size-5" />
            </Button>
          </header>
          <div className="fixed inset-x-0 bottom-0 z-40 flex gap-2 border-t bg-background px-3 pt-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] shadow-lg">
            <Button className="h-12 flex-1" onClick={props.onStartStop}>
              {props.playing
                ? `■ ${t("stop", variant)}`
                : `▶ ${t("start", variant)}`}
            </Button>
            {save}
          </div>
        </>
      )}
      {bp !== "desktop" && (
        <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
          <SheetContent
            side={bp === "phone" ? "bottom" : "right"}
            className={
              bp === "phone"
                ? "max-h-[85dvh] overflow-y-auto rounded-t-xl"
                : "overflow-y-auto"
            }
          >
            <SheetHeader>
              <SheetTitle>{t("settings", variant)}</SheetTitle>
            </SheetHeader>
            <div className="px-4 pb-4">{settings}</div>
          </SheetContent>
        </Sheet>
      )}
      <MicTestDialog
        open={micTestOpen}
        variant={variant}
        onOpenChange={setMicTestOpen}
        onTestMic={props.onTestMic}
        onRecordMic={props.onRecordMic}
      />
      <CalibrateDialog
        open={calibrationOpen}
        variant={variant}
        onOpenChange={setCalibrationOpen}
        onCalibrate={props.onCalibrate}
      />
    </>
  );
}
