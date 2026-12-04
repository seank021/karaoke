"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { microphoneFailureMessage, t, type Variant } from "@/lib/copy";
import type { MicTestOptions } from "@/core/engine";
import { hzToMidi, midiName } from "@/core/pitch";

const BAR_COUNT = 40;
const RECORD_SECONDS = 4;
const QUIET_AFTER_MS = 3000;

type Phase = "listening" | "recording" | "playing";

export interface MicTestDialogProps {
  open: boolean;
  variant: Variant;
  onOpenChange(open: boolean): void;
  onTestMic(options: MicTestOptions): Promise<void>;
  onRecordMic(seconds: number, signal?: AbortSignal): Promise<Blob>;
}

/** Zoom-style mic check: live level meter, detected note, and a record-and-play-back loop. */
export function MicTestDialog({
  open,
  variant,
  onOpenChange,
  onTestMic,
  onRecordMic,
}: MicTestDialogProps) {
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0));
  const [note, setNote] = useState<string | null>(null);
  const [quiet, setQuiet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("listening");
  const loudAt = useRef(0);
  const recording = useRef<AbortController | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);

  const stopPlayback = () => {
    recording.current?.abort();
    recording.current = null;
    if (audio.current) {
      audio.current.pause();
      URL.revokeObjectURL(audio.current.src);
      audio.current = null;
    }
  };

  // Listen to the mic while the dialog is open.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    loudAt.current = performance.now();
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      setError(null);
      setPhase("listening");
      setLevels(Array(BAR_COUNT).fill(0));
      setNote(null);
    });
    onTestMic({
      signal: controller.signal,
      onFrame: ({ rms, freq, voiced }) => {
        const level = Math.min(1, rms / 0.25) ** 0.6;
        if (level > 0.12) loudAt.current = performance.now();
        setQuiet(performance.now() - loudAt.current > QUIET_AFTER_MS);
        setLevels((prev) => [...prev.slice(1), level]);
        setNote(voiced && freq != null ? midiName(hzToMidi(freq)) : null);
      },
    }).catch((e: unknown) => {
      if (!controller.signal.aborted) {
        setError(microphoneFailureMessage(e, variant));
      }
    });
    return () => {
      controller.abort();
      stopPlayback();
    };
  }, [open, onTestMic, variant]);

  const recordAndPlay = async () => {
    stopPlayback();
    const controller = new AbortController();
    recording.current = controller;
    setError(null);
    setPhase("recording");
    try {
      const blob = await onRecordMic(RECORD_SECONDS, controller.signal);
      if (recording.current !== controller) return;
      const el = new Audio(URL.createObjectURL(blob));
      audio.current = el;
      el.onended = () => {
        stopPlayback();
        setPhase("listening");
      };
      setPhase("playing");
      await el.play();
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setError(microphoneFailureMessage(e, variant));
      }
      setPhase("listening");
    }
  };

  const busy = phase !== "listening";
  const heard = levels.slice(-5).some((l) => l > 0.12);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="gap-6 p-6 sm:max-w-sm">
        <DialogHeader className="gap-3">
          <DialogTitle>{t("micTestTitle", variant)}</DialogTitle>
          <DialogDescription>{t("micTestBody", variant)}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4 py-2">
          <div
            aria-hidden
            className="flex h-16 w-full items-center justify-center gap-[3px]"
          >
            {levels.map((level, index) => (
              <span
                key={index}
                className="w-1 rounded-full bg-foreground/70"
                style={{ height: `${Math.max(4, level * 100)}%` }}
              />
            ))}
          </div>
          <div className="flex h-10 items-baseline gap-2">
            <span className="text-xs tracking-widest text-muted-foreground uppercase">
              {t("micTestNote", variant)}
            </span>
            <span className="min-w-12 text-center text-3xl font-semibold tabular-nums">
              {note ?? "–"}
            </span>
          </div>
          <p
            role="status"
            className={`min-h-10 text-center text-sm ${
              error ? "text-destructive" : "text-muted-foreground"
            }`}
          >
            {error ??
              (phase === "recording"
                ? t("micTestRecording", variant)
                : phase === "playing"
                  ? t("micTestPlaying", variant)
                  : quiet
                    ? t("micTestQuiet", variant)
                    : heard
                      ? t("micTestHearing", variant)
                      : "")}
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            disabled={phase === "recording"}
            onClick={() => void recordAndPlay()}
          >
            {t("micTestRecord", variant)}
          </Button>
          <Button onClick={() => onOpenChange(false)}>
            {t("calibrationDone", variant)}
          </Button>
        </div>
        {busy && <span className="sr-only">{phase}</span>}
      </DialogContent>
    </Dialog>
  );
}
