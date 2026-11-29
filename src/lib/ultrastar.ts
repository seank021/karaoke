import type { Note, Song } from "@/lib/types";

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
  const lines: Note[][] = [];
  let current: Note[] = [];
  let relative = false;
  let relativeOffset = 0;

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
    if (type === "P") {
      if (/^P\s*2/.test(line)) break;
      continue;
    }
    if (type === "-") {
      const parts = line.slice(1).trim().split(/\s+/).map(Number);
      if (current.length) {
        lines.push(current);
        current = [];
      }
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
      });
    }
  }
  if (current.length) lines.push(current);

  const numberValue = (value: string | undefined, fallback = 0): number =>
    value == null ? fallback : parseFloat(String(value).replace(",", "."));
  const bpm = numberValue(header.BPM);
  const gap = numberValue(header.GAP) / 1000;
  if (!bpm) throw new Error("UltraStar file has no #BPM");
  const beatSec = 60 / (bpm * 4);

  const notes: Note[] = [];
  lines.forEach((songLine, lineIndex) => {
    songLine.forEach((note) => {
      note.t0 = gap + note.start * beatSec;
      note.t1 = gap + (note.start + note.length) * beatSec;
      note.midi = note.pitch + 60;
      note.line = lineIndex;
      note.golden = note.type === "*" || note.type === "G";
      note.rap = note.type === "R" || note.type === "G";
      note.free = note.type === "F";
      note.weight = note.free ? 0 : note.length * (note.golden ? 2 : 1);
      note.idx = notes.length;
      notes.push(note);
    });
  });
  notes.sort((a, b) => a.t0 - b.t0).forEach((note, index) => {
    note.idx = index;
  });

  return {
    header,
    title: header.TITLE || "Untitled",
    artist: header.ARTIST || "",
    bpm,
    gap,
    beatSec,
    audioFile: header.AUDIO || header.MP3 || null,
    lines,
    notes,
    duration: notes.length ? notes[notes.length - 1].t1 : 0,
  };
}
