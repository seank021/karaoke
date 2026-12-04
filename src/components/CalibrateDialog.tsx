"use client";

import { useEffect, useRef, useState } from "react";
import { VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { microphoneFailureMessage, t, type Variant } from "@/lib/copy";
import type { CalibrationMode, CalibrationOptions } from "@/core/calibration";
import type { Settings } from "@/core/types";

const BAR_COUNT = 40;
const QUIET_AFTER_MS = 3000;

type CalibrationState = "intro" | "listening" | "result" | "failed";

export interface CalibrateDialogProps {
  open: boolean;
  variant: Variant;
  onOpenChange(open: boolean): void;
  onCalibrate(options: CalibrationOptions): Promise<number | null>;
  onSettingsChange(patch: Partial<Settings>): void;
}

export function CalibrateDialog({
  open,
  variant,
  onOpenChange,
  onCalibrate,
  onSettingsChange,
}: CalibrateDialogProps) {
  const [state, setState] = useState<CalibrationState>("intro");
  const [streak, setStreak] = useState(0);
  const [pulse, setPulse] = useState(false);
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0));
  const [quiet, setQuiet] = useState(false);
  const loudAt = useRef(0);
  const [resultMs, setResultMs] = useState(0);
  const [mode, setMode] = useState<CalibrationMode>("loopback");
  const [failureMessage, setFailureMessage] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);

  const cancelActive = () => {
    active.current?.abort();
    active.current = null;
  };

  useEffect(() => () => cancelActive(), []);

  const close = () => {
    cancelActive();
    setState("intro");
    setStreak(0);
    setFailureMessage(null);
    onOpenChange(false);
  };

  const start = async (nextMode: CalibrationMode = mode) => {
    setMode(nextMode);
    cancelActive();
    const controller = new AbortController();
    active.current = controller;
    setStreak(0);
    setQuiet(false);
    setLevels(Array(BAR_COUNT).fill(0));
    setFailureMessage(null);
    loudAt.current = performance.now();
    setState("listening");

    try {
      const result = await onCalibrate({
        mode: nextMode,
        signal: controller.signal,
        onBeat: () => {
          setPulse(true);
          setTimeout(() => setPulse(false), 140);
        },
        onStreak: setStreak,
        onLevel: (rms) => {
          const level = Math.min(1, rms / 0.25) ** 0.6;
          if (level > 0.12) loudAt.current = performance.now();
          setQuiet(performance.now() - loudAt.current > QUIET_AFTER_MS);
          setLevels((prev) => [...prev.slice(1), level]);
        },
      });
      if (active.current !== controller) return;
      if (result == null) {
        setState("failed");
        return;
      }
      onSettingsChange({ latency: result });
      setResultMs(Math.round(result * 1000));
      setState("result");
    } catch (error) {
      if (
        active.current === controller &&
        !(error instanceof DOMException && error.name === "AbortError")
      ) {
        setFailureMessage(microphoneFailureMessage(error, variant));
        setState("failed");
      }
    } finally {
      if (active.current === controller) active.current = null;
    }
  };

  const title =
    state === "intro"
      ? t("calibrationIntroTitle", variant)
      : state === "listening"
        ? mode === "clap"
          ? "Follow this beat"
          : t("calibrationListeningTitle", variant)
        : state === "result"
          ? t("calibrationResultTitle", variant).replace(
              "{N}",
              String(resultMs),
            )
          : failureMessage
            ? t("micErrorTitle", variant)
            : t("calibrationFailedTitle", variant);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="gap-6 p-6 sm:max-w-sm"
      >
        <DialogHeader className="gap-3">
          <DialogTitle>{title}</DialogTitle>
          {state === "intro" && (
            <div className="space-y-2">
              <DialogDescription>
                {t("calibrationIntroBody", variant)}
              </DialogDescription>
              <DialogDescription>
                {t("calibrationIntroNote", variant)}
              </DialogDescription>
            </div>
          )}
          {state === "listening" && (
            <DialogDescription>
              {mode === "clap"
                ? t("calibrationClapBody", variant)
                : t("calibrationIntroBody", variant)}
            </DialogDescription>
          )}
          {state === "result" && (
            <DialogDescription>
              {t("calibrationResultBody", variant)}
            </DialogDescription>
          )}
          {state === "failed" && (
            <DialogDescription>
              {failureMessage ?? t("calibrationFailedBody", variant)}
            </DialogDescription>
          )}
        </DialogHeader>

        {state === "listening" && (
          <div className="flex flex-col items-center gap-5 py-2">
            <div
              className={`flex size-20 items-center justify-center rounded-full bg-primary/10 transition-transform duration-100 ${
                pulse ? "scale-110" : "scale-100"
              }`}
            >
              <div
                className={`size-8 rounded-full bg-primary transition-opacity duration-100 ${
                  pulse ? "opacity-100" : "opacity-40"
                }`}
              />
            </div>
            <div
              aria-hidden
              className="flex h-12 w-full items-center justify-center gap-[3px]"
            >
              {levels.map((level, index) => (
                <span
                  key={index}
                  className="w-1 rounded-full bg-foreground/70"
                  style={{ height: `${Math.max(4, level * 100)}%` }}
                />
              ))}
            </div>
            <div
              role="progressbar"
              aria-label={t("calibrationListeningTitle", variant)}
              aria-valuemin={0}
              aria-valuemax={4}
              aria-valuenow={streak}
              className="flex gap-3"
            >
              {Array.from({ length: 4 }, (_, index) => (
                <span
                  key={index}
                  className={`size-3 rounded-full transition-colors ${
                    index < streak ? "bg-primary" : "bg-muted"
                  }`}
                />
              ))}
            </div>
            <p className="text-center text-sm text-muted-foreground">
              {t("calibrationStreak", variant).replace("{N}", String(streak))}
            </p>
            <div className="h-14 w-full">
              {quiet && (
                <div
                  role="status"
                  className="flex items-center gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-sm"
                >
                  <VolumeX className="size-4 shrink-0 text-amber-500" />
                  {mode === "clap"
                    ? t("calibrationNoSoundClap", variant)
                    : t("calibrationNoSound", variant)}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          {state === "intro" && (
            <>
              <Button variant="ghost" onClick={close}>
                {t("calibrationCancel", variant)}
              </Button>
              <Button variant="ghost" onClick={() => void start("clap")}>
                {t("calibrationClap", variant)}
              </Button>
              <Button onClick={() => void start("loopback")}>
                {t("calibrationStart", variant)}
              </Button>
            </>
          )}
          {state === "listening" && (
            <Button variant="ghost" onClick={close}>
              {t("calibrationCancel", variant)}
            </Button>
          )}
          {state === "result" && (
            <>
              <Button variant="ghost" onClick={() => void start()}>
                {t("calibrationTryAgain", variant)}
              </Button>
              <Button onClick={close}>{t("calibrationDone", variant)}</Button>
            </>
          )}
          {state === "failed" && (
            <>
              <Button variant="ghost" onClick={close}>
                {t("calibrationCancel", variant)}
              </Button>
              <Button
                variant="ghost"
                onClick={() => void start(mode === "clap" ? "loopback" : "clap")}
              >
                {mode === "clap" ? "Use beeps instead" : t("calibrationClap", variant)}
              </Button>
              <Button onClick={() => void start()}>
                {t("calibrationTryAgain", variant)}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
