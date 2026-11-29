"use client";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { Settings } from "@/lib/types";
import { t, type Variant } from "@/lib/copy";
export interface SettingsControlsProps {
  settings: Settings;
  onSettingsChange(patch: Partial<Settings>): void;
  variant: Variant;
  layout: "inline" | "stacked";
}
export function SettingsControls({
  settings,
  onSettingsChange,
  variant,
  layout,
}: SettingsControlsProps) {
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
    trailing?: string,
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
      {trailing ? (
        <span className="w-12 text-right tabular-nums">{trailing}</span>
      ) : null}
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
        {sliderField(
          t("latency", variant),
          settings.latency * 1000,
          0,
          400,
          10,
          (ms) => onSettingsChange({ latency: ms / 1000 }),
          `${Math.round(settings.latency * 1000)}ms`,
        )}
      </div>
    </div>
  );
}
