"use client";
import type { ReactNode } from "react";
import { ImageDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatSummary, t, variantFor } from "@/lib/copy";
import { useBreakpoint } from "@/hooks/useBreakpoint";
import { COLORS } from "@/lib/theme";
import type { ResultData } from "@/core/types";
export interface ResultsDialogProps {
  open: boolean;
  result: ResultData | null;
  onAgain(): void;
  onSaveImage(): void;
  onClose(): void;
  children: ReactNode;
}
export function ResultsDialog({
  open,
  result,
  onAgain,
  onSaveImage,
  onClose,
  children,
}: ResultsDialogProps) {
  const bp = useBreakpoint();
  const variant = variantFor(bp);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-h-[calc(100dvh-1rem)] max-w-[calc(100vw-1rem)] grid-rows-[auto_1fr] overflow-x-hidden overflow-y-auto p-4 sm:max-w-3xl sm:p-6"
      >
        <div className="text-center">
          <DialogTitle className="text-xs tracking-[0.3em] text-muted-foreground">
            {t("score", variant)}
          </DialogTitle>
          <div className="mt-1 text-5xl font-extrabold tabular-nums text-[var(--color-gold,#ffcc33)] sm:text-7xl">
            {result ? result.score.toFixed(1) : "0.0"}
          </div>
          <p className="mt-2 text-sm">
            {result ? formatSummary(result.summary, variant) : ""}
          </p>
        </div>
        <div className="min-h-0">
          {children}
          <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            {(
              [
                ["onPitch", COLORS.ok],
                ["tooHigh", COLORS.hi],
                ["tooLow", COLORS.lo],
                ["targetNote", "rgba(255,255,255,.45)"],
              ] as const
            ).map(([key, color]) => (
              <span key={key} className="inline-flex items-center gap-1.5">
                <i
                  className="inline-block h-2 w-3 rounded-sm"
                  style={{ backgroundColor: color }}
                />
                {t(key, variant)}
              </span>
            ))}
          </div>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Button className="h-11 w-full sm:w-auto" onClick={onAgain}>
              {t("singAgain", variant)}
            </Button>
            <Button
              variant="outline"
              className="h-11 w-full sm:w-auto"
              onClick={onSaveImage}
            >
              <ImageDown className="size-4" />
              {t("saveImage", variant)}
            </Button>
            <Button
              variant="outline"
              className="h-11 w-full sm:w-auto"
              onClick={onClose}
            >
              {t("close", variant)}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
