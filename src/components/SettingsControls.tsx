"use client";
import { useRef } from "react";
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { Settings } from "@/core/types";
import { t, type Variant } from "@/lib/copy";
import { AudioLines, RotateCcw, Timer } from "lucide-react";
import { clampLoop } from "@/core/loop";
import { DEFAULT_MIC_DEVICE_ID } from "@/core/microphone";
import type { MicrophoneOption } from "@/hooks/useKaraoke";
import type { LatencySource } from "@/core/latency";
export interface SettingsControlsProps {
  settings: Settings;
  onSettingsChange(patch: Partial<Settings>): void;
  variant: Variant;
  layout: "inline" | "stacked" | "toolbar";
  playing: boolean;
  songDuration: number;
  onCalibrate(): void;
  onTestMic(): void;
  microphones: MicrophoneOption[];
  microphoneDeviceId: string;
  onMicrophoneChange(deviceId: string): void;
  latencySource: LatencySource;
  onReplayTake(file: File): void;
  hearReplayVoice: boolean;
  onHearReplayVoiceChange(enabled: boolean): void;
}
export function SettingsControls({
  settings,
  onSettingsChange,
  variant,
  layout,
  playing,
  songDuration,
  onCalibrate,
  onTestMic,
  microphones,
  microphoneDeviceId,
  onMicrophoneChange,
  latencySource,
  onReplayTake,
  hearReplayVoice,
  onHearReplayVoiceChange,
}: SettingsControlsProps) {
  const replayInputRef = useRef<HTMLInputElement | null>(null);
  const replayFileInput = (
    <input
      ref={replayInputRef}
      type="file"
      accept=".zip,.json,application/zip,application/json"
      className="hidden"
      onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (file) onReplayTake(file);
      }}
    />
  );
  const latencyText = t(
    latencySource === "calibrated" ? "latencyCalibrated" : "latencyEstimated",
    variant,
  ).replace("{N}", String(Math.round(settings.latency * 1000)));
  const inputProfileOptions = [
    {
      value: "speakers",
      label: t("speakers", variant),
      description: t("speakersDescription", variant),
    },
    {
      value: "headphones",
      label: t("headphones", variant),
      description: t("headphonesDescription", variant),
    },
  ];
  const microphoneOptions = [
    { value: DEFAULT_MIC_DEVICE_ID, label: t("defaultMicrophone", variant) },
    ...(microphoneDeviceId !== DEFAULT_MIC_DEVICE_ID &&
    !microphones.some((device) => device.deviceId === microphoneDeviceId)
      ? [{ value: microphoneDeviceId, label: t("savedMicrophone", variant) }]
      : []),
    ...microphones.map((device, index) => ({
      value: device.deviceId,
      label: device.label || t("unnamedMicrophone", variant).replace("{N}", String(index + 1)),
    })),
  ];
  const formatTime = (seconds: number) => {
    const total = Math.floor(seconds);
    return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
  };
  const speedControl = (
    <div className="flex items-center gap-2">
      <span className="text-sm text-muted-foreground">{t("speed", variant)}</span>
      <ToggleGroup
        value={[String(settings.rate)]}
        onValueChange={(values) => {
          const value = values[0];
          if (value) onSettingsChange({ rate: Number(value) });
        }}
        disabled={playing}
        variant="outline"
        size="sm"
        spacing={0}
        aria-label={t("speed", variant)}
      >
        {[0.5, 0.75, 1].map((rate) => (
          <ToggleGroupItem key={rate} value={String(rate)} aria-label={`${rate}x`}>
            {rate}x
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
  const loopControl = (
    <div className={`${layout === "stacked" ? "grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3" : "flex items-center gap-3"} ${layout === "toolbar" ? "flex-1" : ""} min-w-0`}>
      <div className="flex items-center gap-2">
        <span className="text-sm text-muted-foreground whitespace-nowrap">{t("abLoop", variant)}</span>
        <Switch
          aria-label={t("abLoop", variant)}
          checked={settings.loop.enabled}
          onCheckedChange={(enabled) => onSettingsChange({
            loop: {
              ...settings.loop,
              enabled,
              ...(enabled && settings.loop.end <= settings.loop.start && songDuration > 0
                ? { start: 0, end: songDuration }
                : {}),
            },
          })}
        />
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="text-xs tabular-nums text-muted-foreground">{formatTime(settings.loop.start)}</span>
        <Slider
          aria-label={`${t("loopStart", variant)} – ${t("loopEnd", variant)}`}
          className="w-full py-3"
          value={[settings.loop.start, settings.loop.end]}
          min={0}
          max={Math.max(0, songDuration)}
          step={0.1}
          disabled={songDuration <= 0}
          onValueChange={(values) => {
            if (!Array.isArray(values) || values.length < 2) return;
            const range = clampLoop(values[0], values[1], songDuration);
            onSettingsChange({ loop: { ...settings.loop, ...range } });
          }}
        />
        <span className="text-xs tabular-nums text-muted-foreground">{formatTime(settings.loop.end)}</span>
      </div>
    </div>
  );
  if (layout === "toolbar") {
    const toolbarSelect = (
      title: string,
      width: string,
      value: string,
      options: { value: string; label: string; description?: string }[],
      onChange: (value: string) => void,
      disabled = false,
    ) => (
      <label className="flex h-8 min-w-0 items-center gap-2 text-xs text-muted-foreground whitespace-nowrap">
        <span>{title}</span>
        <Select
          value={value}
          items={options}
          disabled={disabled}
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
                <span className="flex min-w-0 flex-col items-start">
                  <span>{option.label}</span>
                  {option.description && (
                    <span className="text-xs font-normal text-muted-foreground">
                      {option.description}
                    </span>
                  )}
                </span>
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
      <div className="flex min-h-12 flex-wrap items-center gap-x-6 gap-y-2 border-b bg-muted/40 px-6 py-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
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
            t("microphoneDevice", variant),
            "w-48",
            microphoneDeviceId,
            microphoneOptions,
            onMicrophoneChange,
          )}
          {toolbarSelect(
            t("inputProfile", variant),
            "w-40",
            settings.inputProfile,
            inputProfileOptions,
            (value) =>
              onSettingsChange({ inputProfile: value as Settings["inputProfile"] }),
            playing,
          )}
          {speedControl}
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
        <div className="flex min-w-80 flex-1 items-center gap-3">
          {loopControl}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="h-5 w-px bg-border" />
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
          <div className="h-5 w-px bg-border" />
          <div className="flex items-center gap-3">
            {replayFileInput}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8"
              disabled={playing}
              onClick={() => replayInputRef.current?.click()}
            >
              <RotateCcw className="size-3.5" />
              {t("replayTake", variant)}
            </Button>
            <div className="flex h-8 items-center gap-2">
              <label
                htmlFor="hear-replay-voice"
                className="text-xs text-muted-foreground whitespace-nowrap"
              >
                {t("hearVoice", variant)}
              </label>
              <Switch
                id="hear-replay-voice"
                checked={hearReplayVoice}
                onCheckedChange={onHearReplayVoiceChange}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const stacked = layout === "stacked";
  const group = `flex ${stacked ? "w-full flex-col items-stretch gap-4" : "items-center gap-3"} `;
  const selectField = (
    title: string,
    value: string,
    options: { value: string; label: string; description?: string }[],
    onChange: (value: string) => void,
    disabled = false,
  ) => (
    <label
      className={`${stacked ? "grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-3" : "flex items-center gap-1.5"} min-w-0 text-sm text-muted-foreground`}
    >
      <span>{title}</span>
      <Select
        value={value}
        items={options}
        disabled={disabled}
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
              <span className="flex min-w-0 flex-col items-start">
                <span>{option.label}</span>
                {option.description && (
                  <span className="text-xs font-normal text-muted-foreground">
                    {option.description}
                  </span>
                )}
              </span>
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
        {selectField(
          t("microphoneDevice", variant),
          microphoneDeviceId,
          microphoneOptions,
          onMicrophoneChange,
        )}
        {selectField(
          t("inputProfile", variant),
          settings.inputProfile,
          inputProfileOptions,
          (value) =>
            onSettingsChange({ inputProfile: value as Settings["inputProfile"] }),
          playing,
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
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <Button
              variant="outline"
              className="h-11 min-w-0 sm:h-9"
              disabled={playing}
              onClick={onCalibrate}
            >
              <Timer className="size-3.5" />
              {t("calibrate", variant)}
            </Button>
            <span className="whitespace-nowrap text-xs text-muted-foreground">
              {latencyText}
            </span>
          </div>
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
      <div className={group}>{speedControl}</div>
      <div className={group}>{loopControl}</div>
      <div className={stacked ? "flex flex-col gap-3" : "flex items-center gap-3"}>
        {replayFileInput}
        <Button
          type="button"
          variant="outline"
          className={stacked ? "h-11 w-full sm:h-9" : "h-9"}
          disabled={playing}
          onClick={() => replayInputRef.current?.click()}
        >
          <RotateCcw className="size-3.5" />
          {t("replayTake", variant)}
        </Button>
        <div
          className={`${stacked ? "flex items-center justify-between" : "flex items-center gap-2"} min-h-11`}
        >
          <Label
            htmlFor="hear-replay-voice"
            className="text-sm text-muted-foreground whitespace-nowrap"
          >
            {t("hearVoice", variant)}
          </Label>
          <Switch
            id="hear-replay-voice"
            checked={hearReplayVoice}
            onCheckedChange={onHearReplayVoiceChange}
          />
        </div>
      </div>
    </div>
  );
}
