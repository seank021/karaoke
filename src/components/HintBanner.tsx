"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { t, type Variant } from "@/lib/copy";
export interface HintBannerProps {
  variant: Variant;
}
export function HintBanner({ variant }: HintBannerProps) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;
  return (
    <div className="flex items-start gap-2 px-4 py-1 text-xs text-muted-foreground">
      <p className="min-w-0 flex-1">{t("hint", variant)}</p>
      <Button
        variant="ghost"
        size="icon-xs"
        aria-label={t("close", variant)}
        className="shrink-0"
        onClick={() => setVisible(false)}
      >
        ×
      </Button>
    </div>
  );
}
