"use client";

import { useCallback, useEffect, useState } from "react";
import { parseVariants } from "@/modes/variants";
import { KaraokeSession } from "@/core/session";
import { renderResultImage } from "@/core/render/resultImage";
import type { MicTestOptions } from "@/core/engine";
import type { CalibrationOptions } from "@/core/calibration";
import { decodeSongText, parseUltraStar } from "@/core/ultrastar";
import {
  DEFAULT_SETTINGS,
  type ResultData,
  type Settings,
  type Song,
  type SongEntry,
} from "@/core/types";

const DEMO_SONG_URL = "/songs/demo-twinkle/twinkle.txt";
const AUDIO_EXT = /\.(mp3|ogg|m4a|wav|opus|webm|flac)$/i;

const songLabel = (e: SongEntry) =>
  `${e.song.artist ? `${e.song.artist} – ` : ""}${e.song.title}${e.audioBuffer ? "" : " (synth guide)"}`;

/** Owns the karaoke session and all UI-facing state (songs, settings, results). */
export function useKaraoke() {
  const [entries, setEntries] = useState<SongEntry[]>([]);
  const [songId, setSongId] = useState<string | null>(null);
  const [settings, setSettingsState] = useState<Settings>(DEFAULT_SETTINGS);
  const [playing, setPlaying] = useState(false);
  const [result, setResult] = useState<ResultData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canSave, setCanSave] = useState(false);

  const [session] = useState(
    () =>
      new KaraokeSession({
        onFinish: (r) => {
          setResult(r);
          setCanSave(true);
        },
        onPlayingChange: (p) => {
          setPlaying(p);
          if (p) {
            setResult(null);
            setCanSave(false);
          }
        },
        onError: setError,
      }),
  );

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      setSettingsState((prev) => ({ ...prev, ...patch }));
      session.setSettings(patch);
    },
    [session],
  );

  const selectEntry = useCallback(
    (entry: SongEntry) => {
      session.loadSong(entry);
      setSongId(entry.id);
      setResult(null);
      setCanSave(false);
      // With a real backing track the synthesized guide is only a helper, so start it quieter.
      updateSettings({ guideVol: entry.audioBuffer ? 0.15 : 0.5 });
    },
    [session, updateSettings],
  );

  const addSong = useCallback(
    (song: Song, audioBuffer: AudioBuffer | null) => {
      const entry: SongEntry = { id: crypto.randomUUID(), song, audioBuffer };
      setEntries((prev) => [...prev, entry]);
      selectEntry(entry);
    },
    [selectEntry],
  );

  // Load the bundled demo song once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(DEMO_SONG_URL);
        const text = decodeSongText(new Uint8Array(await res.arrayBuffer()));
        if (!cancelled) addSong(parseUltraStar(text), null);
      } catch (e) {
        if (!cancelled) setError(`Could not load the demo song: ${e instanceof Error ? e.message : e}`);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [addSong]);

  const loadFiles = useCallback(
    async (files: File[]) => {
      const txts = files.filter((f) => /\.txt$/i.test(f.name));
      if (!txts.length) {
        setError("An UltraStar .txt file is required.");
        return;
      }
      const audios = files.filter((f) => AUDIO_EXT.test(f.name));
      for (const tf of txts) {
        try {
          const song = parseUltraStar(decodeSongText(new Uint8Array(await tf.arrayBuffer())));
          const af = audios.find((f) => f.name === song.audioFile) ?? (txts.length === 1 ? audios[0] : undefined);
          const buffer = af ? await session.decodeAudio(await af.arrayBuffer()) : null;
          addSong(song, buffer);
        } catch (e) {
          setError(`${tf.name}: ${e instanceof Error ? e.message : e}`);
        }
      }
    },
    [session, addSong],
  );

  const selectSong = useCallback(
    (id: string) => {
      const entry = entries.find((e) => e.id === id);
      if (entry) selectEntry(entry);
    },
    [entries, selectEntry],
  );

  const startStop = useCallback(() => {
    if (session.playing) session.stop(true);
    else void session.start();
  }, [session]);

  const calibrate = useCallback(
    (options: CalibrationOptions) => session.calibrate(options),
    [session],
  );

  const testMic = useCallback(
    (options: MicTestOptions) => session.testMic(options),
    [session],
  );
  const recordMic = useCallback(
    (seconds: number, signal?: AbortSignal) => session.recordMic(seconds, signal),
    [session],
  );

  const saveTake = useCallback(() => {
    const take = session.exportTake({
      route: window.location.pathname,
      variants: parseVariants(new URLSearchParams(window.location.search).get("v")),
    });
    if (!take) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(take.data)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = take.filename;
    a.click();
    URL.revokeObjectURL(url);
  }, [session]);

  const saveImage = useCallback(async () => {
    const rs = session.getRenderState();
    if (!rs || !result) return;
    const blob = await renderResultImage(rs, result);
    const slug = rs.song.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `perfect-score-${slug || "take"}-${result.score.toFixed(1)}.png`;
    a.click();
    URL.revokeObjectURL(url);
  }, [session, result]);

  // Space bar toggles start/stop (unless typing in a control).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" && e.target === document.body) {
        e.preventDefault();
        startStop();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [startStop]);

  return {
    session,
    songs: entries.map((e) => ({ id: e.id, label: songLabel(e) })),
    songId,
    settings,
    updateSettings,
    playing,
    result,
    closeResult: () => setResult(null),
    error,
    dismissError: () => setError(null),
    canSave,
    selectSong,
    loadFiles,
    startStop,
    calibrate,
    testMic,
    recordMic,
    saveTake,
    saveImage,
  };
}
