"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Settings2 } from "lucide-react";
import { SongPicker } from "@/components/SongPicker";
import { SettingsControls } from "@/components/SettingsControls";
import { t, variantFor } from "@/lib/copy";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import type { Settings } from "@/lib/types";
export interface ControlBarProps {
  songs: { id: string; label: string }[];
  songId: string | null;
  settings: Settings;
  onSettingsChange(patch: Partial<Settings>): void;
  playing: boolean;
  canSave: boolean;
  onStartStop(): void;
  onSave(): void;
  onSongChange(id: string): void;
  onLoadFiles(files: File[]): void;
}
export function ControlBar(props: ControlBarProps) {
  const bp = useBreakpoint();
  const variant = variantFor(bp);
  const [settingsOpen, setSettingsOpen] = useState(false);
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
  const settings = (
    <SettingsControls
      settings={props.settings}
      onSettingsChange={props.onSettingsChange}
      variant={variant}
      layout="stacked"
    />
  );
  return (
    <>
      {bp === "desktop" ? (
        <header className="flex flex-wrap items-center gap-3 border-b bg-card px-4 py-2">
          <div className="shrink-0 text-base font-bold">🎤 Perfect Score</div>
          {picker}
          <SettingsControls
            settings={props.settings}
            onSettingsChange={props.onSettingsChange}
            variant={variant}
            layout="inline"
          />
          <div className="ml-auto flex gap-2">
            {start}
            {save}
          </div>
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
    </>
  );
}
