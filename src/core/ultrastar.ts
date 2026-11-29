import type {
  Note,
  Part,
  Song,
  TechniqueData,
  TechniqueName,
  TechniqueSpan,
  TechniqueWord,
} from "@/core/types";

export function decodeSongText(bytes: Uint8Array | ArrayBuffer): string {
  const utf8 = new TextDecoder("utf-8").decode(bytes);
  const encoding = /#ENCODING:\s*([^\r\n]+)/i
    .exec(utf8)?.[1]
    ?.trim()
    .toLowerCase();
  if (encoding && encoding !== "utf8" && encoding !== "utf-8") {
    try {
      return new TextDecoder(
        encoding === "cp1252" ? "windows-1252" : encoding,
      ).decode(bytes);
    } catch {}
  }
  if (!utf8.includes("�")) return utf8;
  for (const fallback of ["euc-kr", "windows-1252"]) {
    try {
      return new TextDecoder(fallback).decode(bytes);
    } catch {}
  }
  return utf8;
}

export function parseUltraStar(text: string): Song {
  const header: Record<string, string> = {};
  const parts: Part[] = [];
  let currentPart: Part | null = null;
  let current: Note[] = [];
  let relative = false;
  let relativeOffset = 0;

  const flushLine = () => {
    if (current.length && currentPart) currentPart.lines.push(current);
    current = [];
  };
  const startPart = (id: string) => {
    flushLine();
    currentPart = { id, name: id, lines: [], notes: [] };
    parts.push(currentPart);
    relativeOffset = 0;
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^﻿/, "");
    if (!line.trim()) continue;
    if (line[0] === "#") {
      const separator = line.indexOf(":");
      if (separator > 0) {
        header[line.slice(1, separator).trim().toUpperCase()] = line
          .slice(separator + 1)
          .trim();
      }
      relative = /^(yes|true)$/i.test(header.RELATIVE || "");
      continue;
    }
    const type = line[0];
    if (type === "E") break;
    const partMarker = /^P\s*(\d+)/.exec(line);
    if (partMarker) {
      startPart(`P${partMarker[1]}`);
      continue;
    }
    if (!currentPart) startPart("P1");
    if (type === "-") {
      const parts = line.slice(1).trim().split(/\s+/).map(Number);
      flushLine();
      if (relative) {
        relativeOffset += parts.length > 1 ? parts[1] : parts[0];
      }
      continue;
    }
    if (type && ":*FRG".includes(type)) {
      const match = /^\s*(-?\d+)\s+(\d+)\s+(-?\d+)\s?(.*)$/.exec(
        line.slice(1),
      );
      if (!match) continue;
      const start = Number(match[1]) + relativeOffset;
      const length = Number(match[2]);
      const pitch = Number(match[3]);
      current.push({
        type,
        start,
        length,
        pitch,
        text: match[4] ?? "",
        t0: 0,
        t1: 0,
        midi: 0,
        line: 0,
        golden: false,
        rap: false,
        free: false,
        weight: 0,
        idx: 0,
        part: parts.length - 1,
      });
    }
  }
  flushLine();

  // Files without part markers still have the same single P1 chart as before.
  for (const part of parts) {
    const partName = header[part.id.toUpperCase()];
    if (partName) part.name = partName;
  }

  const numberValue = (value: string | undefined, fallback = 0): number =>
    value == null ? fallback : parseFloat(String(value).replace(",", "."));
  const bpm = numberValue(header.BPM);
  const gap = numberValue(header.GAP) / 1000;
  if (!bpm) throw new Error("UltraStar file has no #BPM");
  const beatSec = 60 / (bpm * 4);

  const mergedLines = parts.flatMap((part, partIndex) =>
    part.lines.map((line) => ({ part, partIndex, line })),
  );
  for (const { part, partIndex, line } of mergedLines) {
    line.forEach((note) => {
      note.t0 = gap + note.start * beatSec;
      note.t1 = gap + (note.start + note.length) * beatSec;
      note.midi = note.pitch + 60;
      note.part = partIndex;
      note.golden = note.type === "*" || note.type === "G";
      note.rap = note.type === "R" || note.type === "G";
      note.free = note.type === "F";
      note.weight = note.free ? 0 : note.length * (note.golden ? 2 : 1);
      part.notes.push(note);
    });
  }
  mergedLines.sort((a, b) => (a.line[0]?.t0 ?? 0) - (b.line[0]?.t0 ?? 0));
  const lines = mergedLines.map(({ line }, lineIndex) => {
    line.forEach((note) => (note.line = lineIndex));
    return line;
  });
  const notes = parts.flatMap((part) => part.notes).sort((a, b) => a.t0 - b.t0);
  notes.forEach((note, index) => (note.idx = index));

  return {
    header,
    title: header.TITLE || "Untitled",
    artist: header.ARTIST || "",
    bpm,
    gap,
    beatSec,
    audioFile: header.AUDIO || header.MP3 || null,
    parts,
    lines,
    notes,
    duration: notes.length ? notes[notes.length - 1].t1 : 0,
  };
}

export type SongSidecar = Pick<Song, "pitchContour" | "annotations" | "technique">;

const TECHNIQUES: readonly string[] = [
  "mixed_voice",
  "falsetto",
  "breathy",
  "pharyngeal",
  "vibrato",
  "glissando",
];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const isTime = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const text = (value: unknown, fallback = ""): string =>
  typeof value === "string" ? value : fallback;

/** Returns undefined unless the value is a valid version-1 technique block. */
export function parseTechnique(input: unknown): TechniqueData | undefined {
  if (!isRecord(input) || input.version !== 1) return undefined;
  const take = input.take;
  const pair = input.pair;
  if (!isRecord(take) || !isRecord(pair) || !isRecord(pair.partner)) return undefined;
  if (typeof take.id !== "string" || !TECHNIQUES.includes(take.technique as string)) return undefined;
  if (take.group !== "control" && take.group !== "technique") return undefined;
  if (pair.role !== take.group) return undefined;
  if (typeof pair.partner.id !== "string" || typeof pair.partner.txt !== "string" || typeof pair.partner.json !== "string") {
    return undefined;
  }
  const style = isRecord(take.style) ? take.style : {};

  const words: TechniqueWord[] = (Array.isArray(input.words) ? input.words : []).flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.text !== "string" || !isTime(entry.t0) || !isTime(entry.t1)) return [];
    const phonemes = (Array.isArray(entry.phonemes) ? entry.phonemes : []).flatMap((ph) =>
      isRecord(ph) && typeof ph.text === "string" && isTime(ph.t0) && isTime(ph.t1)
        ? [{ text: ph.text, t0: ph.t0, t1: ph.t1 }]
        : [],
    );
    return [{ text: entry.text, t0: entry.t0, t1: entry.t1, silence: entry.silence === true, phonemes }];
  });
  const spans: TechniqueSpan[] = (Array.isArray(input.spans) ? input.spans : []).flatMap((entry) => {
    if (!isRecord(entry) || !TECHNIQUES.includes(entry.technique as string)) return [];
    if (!isTime(entry.t0) || !isTime(entry.t1) || entry.t1 < entry.t0) return [];
    if (typeof entry.word !== "number" || !Number.isInteger(entry.word)) return [];
    const phonemes = Array.isArray(entry.phonemes) ? entry.phonemes.filter((p): p is string => typeof p === "string") : [];
    return [{ technique: entry.technique as TechniqueName, word: entry.word, phonemes, t0: entry.t0, t1: entry.t1 }];
  });

  const license = isRecord(input.license)
    ? { name: text(input.license.name), url: text(input.license.url), source: text(input.license.source), citation: text(input.license.citation) }
    : undefined;
  return {
    version: 1,
    take: {
      id: take.id,
      songId: text(take.songId),
      title: text(take.title),
      clip: text(take.clip),
      singer: text(take.singer),
      language: text(take.language),
      technique: take.technique as TechniqueName,
      group: take.group,
      style: {
        singingMethod: text(style.singingMethod),
        pace: text(style.pace),
        range: text(style.range),
        emotion: text(style.emotion),
      },
      duration: isTime(take.duration) ? take.duration : 0,
    },
    pair: {
      role: pair.role as "control" | "technique",
      partner: { id: pair.partner.id, txt: pair.partner.txt, json: pair.partner.json },
    },
    words,
    spans,
    ...(license ? { license } : {}),
  };
}

export function parseSidecar(json: unknown): SongSidecar {
  if (!json || typeof json !== "object" || Array.isArray(json)) return {};
  const value = json as Record<string, unknown>;
  const result: SongSidecar = {};
  if (Array.isArray(value.pitchContour)) {
    const pitchContour = value.pitchContour.flatMap((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
      const row = entry as Record<string, unknown>;
      if (typeof row.t !== "number" || !Number.isFinite(row.t)) return [];
      if (row.midi !== null && (typeof row.midi !== "number" || !Number.isFinite(row.midi))) return [];
      return [{ t: row.t, midi: row.midi as number | null }];
    });
    result.pitchContour = pitchContour;
  }
  if (value.annotations && typeof value.annotations === "object" && !Array.isArray(value.annotations)) {
    const raw = value.annotations as Record<string, unknown>;
    const readRanges = <T extends { id: string; label: string; t0: number; t1: number }>(
      input: unknown,
      withChunks: boolean,
    ): T[] | undefined => {
      if (!Array.isArray(input)) return undefined;
      return input.flatMap((entry) => {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [];
        const row = entry as Record<string, unknown>;
        if (typeof row.id !== "string" || typeof row.label !== "string" ||
            typeof row.t0 !== "number" || !Number.isFinite(row.t0) ||
            typeof row.t1 !== "number" || !Number.isFinite(row.t1) || row.t1 < row.t0) return [];
        if (!withChunks) return [{ id: row.id, label: row.label, t0: row.t0, t1: row.t1 } as T];
        const chunkIds = Array.isArray(row.chunkIds) && row.chunkIds.every((id) => typeof id === "string")
          ? row.chunkIds as string[] : undefined;
        return [{ id: row.id, label: row.label, t0: row.t0, t1: row.t1, ...(chunkIds ? { chunkIds } : {}) } as T];
      });
    };
    const chunks = readRanges(raw.chunks, false);
    const riffs = readRanges(raw.riffs, true);
    result.annotations = {
      ...(chunks ? { chunks } : {}),
      ...(riffs ? { riffs } : {}),
    };
  }
  const technique = parseTechnique(value.technique);
  if (technique) result.technique = technique;
  return result;
}

export function applySidecar(song: Song, sidecar: SongSidecar): Song {
  return { ...song, ...sidecar };
}
