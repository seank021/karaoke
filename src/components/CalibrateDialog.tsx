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
import { t, type Variant } from "@/lib/copy";
import type { CalibrationOptions } from "@/lib/calibration";
import type { Settings } from "@/lib/types";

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
  const [completedClicks, setCompletedClicks] = useState(0);
  const [resultMs, setResultMs] = useState(0);
  const active = useRef<AbortController | null>(null);

  const cancelActive = () => {
    active.current?.abort();
    active.current = null;
  };

  useEffect(() => () => cancelActive(), []);

  const close = () => {
    cancelActive();
    setState("intro");
    setCompletedClicks(0);
    onOpenChange(false);
  };

  const start = async () => {
    cancelActive();
    const controller = new AbortController();
    active.current = controller;
    setCompletedClicks(0);
    setState("listening");

    try {
      const result = await onCalibrate({
        signal: controller.signal,
        onClick: (index) => setCompletedClicks(index + 1),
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
        ? t("calibrationListeningTitle", variant)
        : state === "result"
          ? t("calibrationResultTitle", variant).replace(
              "{N}",
              String(resultMs),
            )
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
          {state === "result" && (
            <DialogDescription>
              {t("calibrationResultBody", variant)}
            </DialogDescription>
          )}
          {state === "failed" && (
            <DialogDescription>
              {t("calibrationFailedBody", variant)}
            </DialogDescription>
          )}
        </DialogHeader>

        {state === "listening" && (
          <div
            role="progressbar"
            aria-label={t("calibrationListeningTitle", variant)}
            aria-valuemin={0}
            aria-valuemax={4}
            aria-valuenow={completedClicks}
            className="flex justify-center gap-3 py-6"
          >
            {Array.from({ length: 4 }, (_, index) => (
              <span
                key={index}
                className={`size-3 rounded-full ${
                  index < completedClicks ? "bg-primary" : "bg-muted"
                }`}
              />
            ))}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          {state === "intro" && (
            <>
              <Button variant="ghost" onClick={close}>
                {t("calibrationCancel", variant)}
              </Button>
              <Button onClick={() => void start()}>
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
