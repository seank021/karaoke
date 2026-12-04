"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { DEFAULT_MIC_DEVICE_ID, normalizeMicrophoneDeviceId } from "@/core/microphone";
import {
  parseStoredPreferences,
  serializeStoredPreferences,
  SETTINGS_STORAGE_KEY,
} from "@/core/settingsStorage";
import {
  matchesTakeSong,
  parseTakeFile,
  replaySettingsFromTake,
} from "@/core/take";
import { t } from "@/lib/copy";
import {
  type CalibratedLatencies,
  DEFAULT_OUTPUT_DEVICE_ID,
  latencySetupKey,
  type LatencySource,
  outputDeviceIdentity,
  resolveLatency,
} from "@/core/latency";

const DEMO_SONG_URL = "/songs/demo-twinkle/twinkle.txt";
const AUDIO_EXT = /\.(mp3|ogg|m4a|wav|opus|webm|flac)$/i;

const songLabel = (e: SongEntry) =>
  `${e.song.artist ? `${e.song.artist} – ` : ""}${e.song.title}${e.audioBuffer ? "" : " (synth guide)"}`;

export interface MicrophoneOption {
  deviceId: string;
  label: string;
}

async function enumerateAudioDevices(
  sinkId?: string,
): Promise<{ microphones: MicrophoneOption[]; outputDeviceId: string }> {
  if (!navigator.mediaDevices?.enumerateDevices) {
    return { microphones: [], outputDeviceId: DEFAULT_OUTPUT_DEVICE_ID };
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  const seen = new Set<string>();
  const microphones = devices
    .filter((device) => device.kind === "audioinput")
    .filter((device) => {
      if (!device.deviceId || device.deviceId === DEFAULT_MIC_DEVICE_ID || seen.has(device.deviceId)) {
        return false;
      }
      seen.add(device.deviceId);
      return true;
    })
    .map((device) => ({ deviceId: device.deviceId, label: device.label }));
  return {
    microphones,
    outputDeviceId: outputDeviceIdentity(devices, sinkId),
  };
}

/** Owns the karaoke session and all UI-facing state (songs, settings, results). */
export function useKaraoke() {
  const [entries, setEntries] = useState<SongEntry[]>([]);
  const [songId, setSongId] = useState<string | null>(null);
  const [settings, setSettingsState] = useState<Settings>(() => ({
    ...DEFAULT_SETTINGS,
    loop: { ...DEFAULT_SETTINGS.loop },
  }));
  const [microphones, setMicrophones] = useState<MicrophoneOption[]>([]);
  const [microphoneDeviceId, setMicrophoneDeviceId] = useState(DEFAULT_MIC_DEVICE_ID);
  const [outputDeviceId, setOutputDeviceId] = useState(DEFAULT_OUTPUT_DEVICE_ID);
  const [devicesEnumerated, setDevicesEnumerated] = useState(false);
  const [deviceRevision, setDeviceRevision] = useState(0);
  const [latencyRevision, setLatencyRevision] = useState(0);
  const [storageReady, setStorageReady] = useState(false);
  const [calibratedLatencies, setCalibratedLatencies] = useState<CalibratedLatencies>({});
  const [legacyLatency, setLegacyLatency] = useState<number | null>(null);
  const [latencySource, setLatencySource] = useState<LatencySource>("estimated");
  const [playing, setPlaying] = useState(false);
  const [replaying, setReplaying] = useState(false);
  const [hearReplayVoice, setHearReplayVoice] = useState(true);
  const [result, setResult] = useState<ResultData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [canSave, setCanSave] = useState(false);
  const hasSavedGuideVolume = useRef(false);
  const wasPlayingRef = useRef(false);
  const savedSettingsBeforeReplayRef = useRef<Settings | null>(null);

  const [session] = useState(
    () =>
      new KaraokeSession({
        onFinish: (r, meta) => {
          setResult(r);
          setCanSave(!meta?.replaying);
        },
        onPlayingChange: (p) => {
          setPlaying(p);
          if (p) {
            setResult(null);
            setCanSave(false);
          }
        },
        onError: setError,
        onMicrophoneConnected: () => {
          setDeviceRevision((revision) => revision + 1);
        },
        onMicrophoneDeviceFallback: () => setMicrophoneDeviceId(DEFAULT_MIC_DEVICE_ID),
      }),
  );

  useEffect(() => {
    const wasPlaying = wasPlayingRef.current;
    wasPlayingRef.current = playing;
    if (!wasPlaying || playing || !replaying) return;
    queueMicrotask(() => {
      setReplaying(false);
      const saved = savedSettingsBeforeReplayRef.current;
      savedSettingsBeforeReplayRef.current = null;
      if (saved) {
        setSettingsState(saved);
        session.restoreSettingsAfterReplay(saved);
      }
    });
  }, [playing, replaying, session]);

  useEffect(() => () => session.release(), [session]);

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      if (patch.guideVol !== undefined) hasSavedGuideVolume.current = true;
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
      // A saved mix wins; first-time users get a quieter guide over a real backing track.
      if (!hasSavedGuideVolume.current) {
        const guideVol = entry.audioBuffer ? 0.15 : 0.5;
        setSettingsState((previous) => ({ ...previous, guideVol }));
        session.setSettings({ guideVol });
      }
    },
    [session],
  );

  // Browser storage is read only after hydration, so the server and first client render match.
  useEffect(() => {
    let cancelled = false;
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    } catch {
      // Privacy modes and sandboxed frames may make storage unavailable.
    }
    const loaded = parseStoredPreferences(raw);
    queueMicrotask(() => {
      if (cancelled) return;
      hasSavedGuideVolume.current = loaded.hasStoredSettings;
      setSettingsState(loaded.settings);
      session.setSettings(loaded.settings);
      setMicrophoneDeviceId(loaded.microphoneDeviceId);
      setCalibratedLatencies(loaded.calibratedLatencies);
      setLegacyLatency(loaded.legacyLatency);
      void session.setMicrophoneDevice(loaded.microphoneDeviceId);
      setStorageReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    if (!storageReady || replaying) return;
    try {
      window.localStorage.setItem(
        SETTINGS_STORAGE_KEY,
        serializeStoredPreferences(settings, microphoneDeviceId, calibratedLatencies),
      );
    } catch {
      // Settings remain usable for this tab when storage is unavailable.
    }
  }, [calibratedLatencies, settings, microphoneDeviceId, replaying, storageReady]);

  useEffect(() => {
    const mediaDevices = navigator.mediaDevices;
    let cancelled = false;
    const refresh = () => {
      void enumerateAudioDevices(session.engine.outputSinkId)
        .then((devices) => {
          if (cancelled) return;
          setMicrophones(devices.microphones);
          setOutputDeviceId(devices.outputDeviceId);
          setDevicesEnumerated(true);
        })
        .catch(() => {
          if (!cancelled) setDevicesEnumerated(true);
        });
    };
    refresh();
    mediaDevices?.addEventListener("devicechange", refresh);
    return () => {
      cancelled = true;
      mediaDevices?.removeEventListener("devicechange", refresh);
    };
  }, [deviceRevision, session]);

  useEffect(() => {
    if (!storageReady || !devicesEnumerated) return;
    let cancelled = false;
    const setup = {
      microphoneDeviceId,
      outputDeviceId,
      inputProfile: settings.inputProfile,
    };
    const key = latencySetupKey(setup);
    let available = calibratedLatencies;
    if (legacyLatency !== null && available[key] === undefined) {
      available = { ...available, [key]: legacyLatency };
    }
    const status = resolveLatency(available, setup, session.engine.estimatedLatency);
    queueMicrotask(() => {
      // A running context can expose a better estimate, but scoring must keep the
      // latency it started with. The playing-state change retries this when idle.
      if (cancelled || session.playing || replaying) return;
      if (available !== calibratedLatencies) {
        setCalibratedLatencies(available);
        setLegacyLatency(null);
      }
      setLatencySource(status.source);
      setSettingsState((previous) =>
        previous.latency === status.seconds
          ? previous
          : { ...previous, latency: status.seconds },
      );
      session.setSettings({ latency: status.seconds });
    });
    return () => {
      cancelled = true;
    };
  }, [
    calibratedLatencies,
    devicesEnumerated,
    legacyLatency,
    microphoneDeviceId,
    outputDeviceId,
    session,
    settings.inputProfile,
    storageReady,
    deviceRevision,
    latencyRevision,
    playing,
    replaying,
  ]);

  useEffect(() => {
    if (!storageReady || !devicesEnumerated || microphoneDeviceId === DEFAULT_MIC_DEVICE_ID) return;
    // Before permission is granted browsers may expose audio inputs without device IDs.
    // An empty filtered list therefore does not prove that the saved device disappeared.
    if (microphones.length === 0) return;
    if (microphones.some((device) => device.deviceId === microphoneDeviceId)) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      setMicrophoneDeviceId(DEFAULT_MIC_DEVICE_ID);
      void session.setMicrophoneDevice(DEFAULT_MIC_DEVICE_ID);
    });
    return () => {
      cancelled = true;
    };
  }, [devicesEnumerated, microphoneDeviceId, microphones, session, storageReady]);

  const selectMicrophone = useCallback(
    (deviceId: string) => {
      const next = normalizeMicrophoneDeviceId(deviceId);
      setMicrophoneDeviceId(next);
      void session.setMicrophoneDevice(next);
    },
    [session],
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
    else {
      const micName =
        microphoneDeviceId === DEFAULT_MIC_DEVICE_ID
          ? "System default"
          : microphones.find((m) => m.deviceId === microphoneDeviceId)?.label || microphoneDeviceId;
      void session.start({ micName }).then(() => {
        setLatencyRevision((revision) => revision + 1);
      });
    }
  }, [microphoneDeviceId, microphones, session]);

  const calibrate = useCallback(
    async (options: CalibrationOptions) => {
      const result = await session.calibrate(options);
      if (result === null) return null;
      const devices = await enumerateAudioDevices(session.engine.outputSinkId).catch(() => ({
        microphones,
        outputDeviceId,
      }));
      const activeMicrophone = session.engine.selectedMicrophoneDeviceId;
      setMicrophones(devices.microphones);
      setOutputDeviceId(devices.outputDeviceId);
      setMicrophoneDeviceId(activeMicrophone);
      const key = latencySetupKey({
        microphoneDeviceId: activeMicrophone,
        outputDeviceId: devices.outputDeviceId,
        inputProfile: settings.inputProfile,
      });
      setCalibratedLatencies((previous) => ({ ...previous, [key]: result }));
      setLegacyLatency(null);
      setLatencySource("calibrated");
      setSettingsState((previous) => ({ ...previous, latency: result }));
      session.setSettings({ latency: result });
      return result;
    },
    [microphones, outputDeviceId, session, settings.inputProfile],
  );

  const testMic = useCallback(
    (options: MicTestOptions) => session.testMic({
      ...options,
      onStarted: () => {
        options.onStarted?.();
        setLatencyRevision((revision) => revision + 1);
      },
    }),
    [session],
  );
  const recordMic = useCallback(
    (seconds: number, signal?: AbortSignal) => session.recordMic(seconds, signal),
    [session],
  );

  const saveTake = useCallback(async () => {
    const micName =
      microphoneDeviceId === DEFAULT_MIC_DEVICE_ID
        ? "System default"
        : microphones.find((m) => m.deviceId === microphoneDeviceId)?.label || microphoneDeviceId;
    const take = await session.exportTake({
      route: window.location.pathname,
      variants: parseVariants(new URLSearchParams(window.location.search).get("v")),
      micName,
    });
    if (!take) return;
    const url = URL.createObjectURL(take.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = take.filename;
    a.click();
    URL.revokeObjectURL(url);
  }, [microphoneDeviceId, microphones, session]);

  const replayTake = useCallback(
    async (file: File) => {
      if (session.playing) return;
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const parsed = parseTakeFile(file.name, bytes);
        if (parsed.kind === "no-audio") {
          setError(t("replayNoAudio", "long"));
          return;
        }
        const currentEntry = entries.find((e) => e.id === songId);
        const match =
          currentEntry && matchesTakeSong(currentEntry.song, parsed.data.song)
            ? currentEntry
            : entries.find((e) => matchesTakeSong(e.song, parsed.data.song));
        if (!match) {
          setError(t("replayWrongSong", "long").replace("{title}", parsed.data.song.title));
          return;
        }
        if (match.id !== songId) {
          selectEntry(match);
        }
        const voiceBuffer = await session.decodeAudio(parsed.audioBytes.slice().buffer);
        const saved: Settings = { ...settings, loop: { ...settings.loop } };
        savedSettingsBeforeReplayRef.current = saved;
        setReplaying(true);
        setSettingsState(replaySettingsFromTake(parsed.data, saved));
        await session.startReplay(parsed.data, voiceBuffer, hearReplayVoice);
        if (!session.playing) {
          setReplaying(false);
          savedSettingsBeforeReplayRef.current = null;
          setSettingsState(saved);
          session.restoreSettingsAfterReplay(saved);
        }
      } catch (e) {
        const saved = savedSettingsBeforeReplayRef.current;
        if (saved) {
          setReplaying(false);
          savedSettingsBeforeReplayRef.current = null;
          setSettingsState(saved);
          session.restoreSettingsAfterReplay(saved);
        }
        setError(
          t("replayInvalidFile", "long").replace(
            "{reason}",
            e instanceof Error ? e.message : String(e),
          ),
        );
      }
    },
    [entries, hearReplayVoice, selectEntry, session, settings, songId],
  );

  const updateHearReplayVoice = useCallback(
    (enabled: boolean) => {
      setHearReplayVoice(enabled);
      session.setHearReplayVoice(enabled);
    },
    [session],
  );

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
    microphones,
    microphoneDeviceId,
    latencySource,
    selectMicrophone,
    playing,
    replaying,
    hearReplayVoice,
    onHearReplayVoiceChange: updateHearReplayVoice,
    replayTake,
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
