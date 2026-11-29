"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Play, Square } from "lucide-react";
import { OverviewCanvas } from "@/components/OverviewCanvas";
import { ResultsDialog } from "@/components/ResultsDialog";
import { StageCanvas } from "@/components/StageCanvas";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { renderResultImage } from "@/core/render/resultImage";
import { KaraokeSession } from "@/core/session";
import { DEFAULT_SETTINGS, type ResultData, type Settings, type TechniqueName } from "@/core/types";
import { useVariants } from "@/modes/variants";
import {
  loadTechniqueIndex,
  loadTechniquePair,
  TECHNIQUE_LABELS,
  type TechniquePair,
  type TechniquePairEntry,
} from "./loadTechniquePair";

type Take = "control" | "technique";

const LANGUAGE_ORDER = ["Korean", "English"];

function TechniqueContent() {
  const variants = useVariants();
  const [entries, setEntries] = useState<TechniquePairEntry[]>([]);
  const [technique, setTechnique] = useState<TechniqueName | null>(null);
  const [pairId, setPairId] = useState<string | null>(null);
  const [pair, setPair] = useState<TechniquePair | null>(null);
  const [take, setTake] = useState<Take>("technique");
  const [settings, setSettings] = useState<Settings>({ ...DEFAULT_SETTINGS });
  const [playing, setPlaying] = useState(false);
  const [result, setResult] = useState<ResultData | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [session] = useState(
    () =>
      new KaraokeSession({
        onFinish: setResult,
        onPlayingChange: (value) => {
          setPlaying(value);
          if (value) setResult(null);
        },
        onError: setError,
      }),
  );

  useEffect(() => {
    loadTechniqueIndex()
      .then((pairs) => {
        setEntries(pairs);
        const first = pairs[0];
        if (first) {
          setTechnique(first.technique);
          setPairId(first.id);
        }
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Unable to load the technique index"));
  }, []);

  const techniques = useMemo(
    () => [...new Set(entries.map((entry) => entry.technique))],
    [entries],
  );
  const songChoices = useMemo(
    () =>
      entries
        .filter((entry) => entry.technique === technique)
        .sort((a, b) => LANGUAGE_ORDER.indexOf(a.language) - LANGUAGE_ORDER.indexOf(b.language)),
    [entries, technique],
  );

  // Both takes of the selected pair are fetched together.
  useEffect(() => {
    const entry = entries.find((candidate) => candidate.id === pairId);
    if (!entry) return;
    let cancelled = false;
    loadTechniquePair(entry)
      .then((loaded) => {
        if (!cancelled) setPair(loaded);
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(e instanceof Error ? e.message : "Unable to load the pair");
      });
    return () => {
      cancelled = true;
    };
  }, [entries, pairId]);

  useEffect(() => {
    if (!pair) return;
    const song = take === "control" ? pair.control : pair.technique;
    session.loadSong({ id: `${pair.entry.id}/${take}`, song, audioBuffer: null });
  }, [session, pair, take]);

  useEffect(() => () => session.stop(false), [session]);

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      setSettings((previous) => ({ ...previous, ...patch }));
      session.setSettings(patch);
    },
    [session],
  );

  const startStop = useCallback(() => {
    if (session.playing) session.stop(true);
    else void session.start();
  }, [session]);

  const saveImage = useCallback(async () => {
    const rs = session.getRenderState();
    if (!rs || !result) return;
    const url = URL.createObjectURL(await renderResultImage(rs, result));
    const a = document.createElement("a");
    a.href = url;
    a.download = `technique-${pairId ?? "take"}-${take}-${result.score.toFixed(1)}.png`;
    a.click();
    URL.revokeObjectURL(url);
  }, [session, result, pairId, take]);

  const selectTechnique = (next: TechniqueName) => {
    if (playing) session.stop(false);
    setTechnique(next);
    const first = entries.find((entry) => entry.technique === next);
    if (first) setPairId(first.id);
  };

  const selectPair = (id: string) => {
    if (playing) session.stop(false);
    setPairId(id);
  };

  const selectTake = (next: Take) => {
    if (playing) session.stop(false);
    setTake(next);
  };

  const song = pair ? (take === "control" ? pair.control : pair.technique) : null;
  const spans = song?.technique?.spans ?? [];

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex flex-wrap items-end gap-x-6 gap-y-3 border-b px-6 py-4">
        <div className="mr-auto">
          <Link className="text-sm text-muted-foreground hover:text-foreground" href="/">← All modes</Link>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">Technique mode</h1>
          <p className="text-xs text-muted-foreground">Variants: {variants.length ? variants.join(", ") : "default"}</p>
        </div>
        <div className="grid gap-1.5">
          <Label>Technique</Label>
          <Select
            value={technique ?? ""}
            items={techniques.map((name) => ({ value: name, label: TECHNIQUE_LABELS[name] }))}
            onValueChange={(value) => value && selectTechnique(value as TechniqueName)}
          >
            <SelectTrigger aria-label="Technique" className="h-9 w-44">
              <SelectValue placeholder="Technique" />
            </SelectTrigger>
            <SelectContent>
              {techniques.map((name) => (
                <SelectItem key={name} value={name}>{TECHNIQUE_LABELS[name]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label>Song</Label>
          <Select
            value={pairId ?? ""}
            items={songChoices.map((entry) => ({ value: entry.id, label: `${entry.title} (${entry.language})` }))}
            onValueChange={(value) => value && selectPair(value)}
          >
            <SelectTrigger aria-label="Song" className="h-9 w-64">
              <SelectValue placeholder="Song" />
            </SelectTrigger>
            <SelectContent>
              {songChoices.map((entry) => (
                <SelectItem key={entry.id} value={entry.id}>{entry.title} ({entry.language})</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label>Take</Label>
          <ToggleGroup
            value={[take]}
            onValueChange={(value) => value[0] && selectTake(value[0] as Take)}
            variant="outline"
            aria-label="Take"
          >
            <ToggleGroupItem value="control">Control</ToggleGroupItem>
            <ToggleGroupItem value="technique">Technique</ToggleGroupItem>
          </ToggleGroup>
        </div>
        <div className="flex items-center gap-2 pb-2">
          <Switch
            id="technique-demo"
            checked={settings.inputMode === "auto"}
            onCheckedChange={(checked) => updateSettings({ inputMode: checked ? "auto" : "mic" })}
          />
          <Label htmlFor="technique-demo">Demo singer</Label>
        </div>
      </header>

      <main className="relative flex min-h-0 flex-1 flex-col">
        <div className="relative min-h-[280px] flex-1">
          <StageCanvas session={session} />
          <div className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
            <div className="pointer-events-auto rounded-full border bg-card/80 p-2 shadow-sm backdrop-blur">
              <Button
                size="icon"
                aria-label={playing ? "Stop" : "Start"}
                disabled={!song}
                className={`size-14 rounded-full ${playing ? "bg-destructive/15 text-destructive hover:bg-destructive/25" : ""}`}
                onClick={startStop}
              >
                {playing ? <Square className="size-6 fill-current" /> : <Play className="size-6 fill-current" />}
              </Button>
            </div>
          </div>
        </div>
        <p className="px-6 pb-3 text-center text-xs text-muted-foreground">
          {song
            ? `${song.technique?.take.singer ?? ""} · ${take === "control" ? "natural singing" : TECHNIQUE_LABELS[pair!.entry.technique]} · ${song.notes.length} notes${take === "technique" ? ` · ${spans.length} labelled spans` : ""}`
            : "Loading pair…"}
        </p>
      </main>

      <ResultsDialog
        open={result != null}
        result={result}
        onAgain={startStop}
        onSaveImage={saveImage}
        onClose={() => setResult(null)}
      >
        <OverviewCanvas session={session} />
      </ResultsDialog>

      {error && (
        <div role="alert" className="fixed right-4 bottom-4 z-50 flex max-w-sm items-center justify-between gap-3 rounded-lg border bg-card p-3 text-sm shadow-lg">
          <span>{error}</span>
          <Button size="sm" variant="outline" onClick={() => setError(null)}>OK</Button>
        </div>
      )}
    </div>
  );
}

export default function TechniqueMode() {
  return <Suspense fallback={<main className="p-10 text-muted-foreground">Loading variants…</main>}><TechniqueContent /></Suspense>;
}
