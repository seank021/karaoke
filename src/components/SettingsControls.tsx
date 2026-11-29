"use client";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { Settings } from "@/core/types";
import { t, type Variant } from "@/lib/copy";
import { AudioLines, Timer } from "lucide-react";
export interface SettingsControlsProps {
  settings: Settings;
  onSettingsChange(patch: Partial<Settings>): void;
  variant: Variant;
  layout: "inline" | "stacked" | "toolbar";
  playing: boolean;
  onCalibrate(): void;
  onTestMic(): void;
}
export function SettingsControls({
  settings,
  onSettingsChange,
  variant,
  layout,
  playing,
  onCalibrate,
  onTestMic,
}: SettingsControlsProps) {
  if (layout === "toolbar") {
    const toolbarSelect = (
      title: string,
      width: string,
      value: string,
      options: { value: string; label: string }[],
      onChange: (value: string) => void,
    ) => (
      <label className="flex h-8 min-w-0 items-center gap-2 text-xs text-muted-foreground whitespace-nowrap">
        <span>{title}</span>
        <Select
          value={value}
          items={options}
          onValueChange={(next) => {
            if (next) onChange(next);
          }}
        >
          <SelectTrigger className={`h-8 ${width} bg-background text-sm`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
    );
    const toolbarSlider = (
      title: string,
      value: number,
      min: number,
      max: number,
      step: number,
      onValue: (value: number) => void,
    ) => (
      <label className="flex h-8 min-w-0 items-center gap-2 text-xs text-muted-foreground whitespace-nowrap">
        <span>{title}</span>
        <Slider
          aria-label={title}
          className="flex h-8 items-center data-horizontal:w-28"
          value={[value]}
          min={min}
          max={max}
          step={step}
          onValueChange={(values) => {
            const next = Array.isArray(values) ? values[0] : values;
            if (typeof next === "number") onValue(next);
          }}
        />
      </label>
    );
    const groupLabel =
      "shrink-0 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80";

    return (
      <div className="flex min-h-12 flex-wrap items-center gap-6 border-b bg-muted/40 px-6 py-2 min-[1280px]:h-12 min-[1280px]:flex-nowrap min-[1280px]:py-0">
        <div className="flex items-center gap-3">
          <span className={groupLabel}>{t("performanceGroup", variant)}</span>
          {toolbarSelect(
            t("input", variant),
            "w-36",
            settings.inputMode,
            [
              { value: "mic", label: t("microphone", variant) },
              { value: "auto", label: t("demoSinger", variant) },
            ],
            (value) =>
              onSettingsChange({ inputMode: value as Settings["inputMode"] }),
          )}
          {toolbarSelect(
            t("difficulty", variant),
            "w-40",
            String(settings.tol),
            [
              { value: "1.5", label: t("difficultyEasy", variant) },
              { value: "0.75", label: t("difficultyNormal", variant) },
              { value: "0.35", label: t("difficultyHard", variant) },
            ],
            (value) => onSettingsChange({ tol: Number(value) }),
          )}
          <div className="flex h-8 items-center gap-2">
            <label
              htmlFor="ignore-octave"
              className="text-xs text-muted-foreground whitespace-nowrap"
            >
              {t("ignoreOctave", variant)}
            </label>
            <Switch
              id="ignore-octave"
              checked={settings.fold}
              onCheckedChange={(checked) =>
                onSettingsChange({ fold: checked })
              }
            />
          </div>
        </div>
        <div className="h-5 w-px shrink-0 bg-border" />
        <div className="flex items-center gap-3">
          <span className={groupLabel}>{t("mixGroup", variant)}</span>
          {toolbarSlider(
            t("guide", variant),
            settings.guideVol,
            0,
            1,
            0.05,
            (guideVol) => onSettingsChange({ guideVol }),
          )}
          {toolbarSlider(
            t("backing", variant),
            settings.musicVol,
            0,
            1,
            0.05,
            (musicVol) => onSettingsChange({ musicVol }),
          )}
        </div>
      </div>
    );
  }

  const stacked = layout === "stacked";
  const group = `flex ${stacked ? "w-full flex-col items-stretch gap-4" : "items-center gap-3"} `;
  const selectField = (
    title: string,
    value: string,
    options: { value: string; label: string }[],
    onChange: (value: string) => void,
  ) => (
    <label
      className={`${stacked ? "grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3" : "flex items-center gap-1.5"} min-w-0 text-sm text-muted-foreground`}
    >
      <span>{title}</span>
      <Select
        value={value}
        items={options}
        onValueChange={(next) => {
          if (next) onChange(next);
        }}
      >
        <SelectTrigger className="h-11 min-w-0 sm:h-9">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </label>
  );
  const sliderField = (
    title: string,
    value: number,
    min: number,
    max: number,
    step: number,
    onValue: (value: number) => void,
  ) => (
    <label
      className={`${stacked ? "grid grid-cols-[6rem_minmax(0,1fr)_3rem] items-center gap-3" : "flex items-center gap-2"} min-w-0 text-sm text-muted-foreground`}
    >
      <span>{title}</span>
      <Slider
        aria-label={title}
        className={stacked ? "w-full py-3" : "data-horizontal:w-24"}
        value={[value]}
        min={min}
        max={max}
        step={step}
        onValueChange={(values) => {
          const next = Array.isArray(values) ? values[0] : values;
          if (typeof next === "number") onValue(next);
        }}
      />
    </label>
  );
  return (
    <div className={group}>
      <div className={group}>
        {selectField(
          t("input", variant),
          settings.inputMode,
          [
            { value: "mic", label: t("microphone", variant) },
            { value: "auto", label: t("demoSinger", variant) },
          ],
          (value) =>
            onSettingsChange({ inputMode: value as Settings["inputMode"] }),
        )}
        {stacked && settings.inputMode === "mic" && (
          <Button
            variant="outline"
            className="h-11 w-full sm:h-9"
            disabled={playing}
            onClick={onTestMic}
          >
            <AudioLines className="size-3.5" />
            {t("testMic", variant)}
          </Button>
        )}
        {stacked && settings.inputMode === "mic" && (
          <Button
            variant="outline"
            className="h-11 w-full sm:h-9"
            disabled={playing}
            onClick={onCalibrate}
          >
            <Timer className="size-3.5" />
            {t("calibrate", variant)}
          </Button>
        )}
        {selectField(
          t("difficulty", variant),
          String(settings.tol),
          [
            { value: "1.5", label: t("difficultyEasy", variant) },
            { value: "0.75", label: t("difficultyNormal", variant) },
            { value: "0.35", label: t("difficultyHard", variant) },
          ],
          (value) => onSettingsChange({ tol: Number(value) }),
        )}
      </div>
      <div
        className={`${stacked ? "flex items-center justify-between" : "flex items-center gap-2"} min-h-11`}
      >
        <Label
          htmlFor="ignore-octave"
          className="text-sm text-muted-foreground"
        >
          {t("ignoreOctave", variant)}
        </Label>
        <Switch
          id="ignore-octave"
          checked={settings.fold}
          onCheckedChange={(checked) => onSettingsChange({ fold: checked })}
        />
      </div>
      <div className={group}>
        {sliderField(
          t("guide", variant),
          settings.guideVol,
          0,
          1,
          0.05,
          (guideVol) => onSettingsChange({ guideVol }),
        )}
        {sliderField(
          t("backing", variant),
          settings.musicVol,
          0,
          1,
          0.05,
          (musicVol) => onSettingsChange({ musicVol }),
        )}
      </div>
    </div>
  );
}
