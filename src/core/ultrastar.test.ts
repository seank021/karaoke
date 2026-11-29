import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { applySidecar, parseSidecar, parseUltraStar } from "@/core/ultrastar";

describe("parseUltraStar", () => {
  it("parses and indexes the demo chart", () => {
    const path = fileURLToPath(
      new URL("../../public/songs/demo-twinkle/twinkle.txt", import.meta.url),
    );
    const song = parseUltraStar(readFileSync(path, "utf8"));

    expect(song.bpm).toBe(90);
    expect(song.parts).toHaveLength(1);
    expect(song.notes.length).toBeGreaterThan(0);
    expect(song.notes.map((note) => note.t0)).toEqual(
      [...song.notes].map((note) => note.t0).sort((a, b) => a - b),
    );
    song.notes.forEach((note, index) => expect(note.idx).toBe(index));
    expect(song.duration).toBe(song.notes.at(-1)?.t1);
  });

  it("parses multi-part charts and keeps merged views sorted", () => {
    const song = parseUltraStar(`#TITLE:Duet
#BPM:120
#P1:Lead
#P2:Harmony
P1
: 0 4 0 hello
- 8
: 12 4 2 there
P2
: 2 4 4 hello
- 10
: 14 4 5 there
E`);
    expect(song.parts.map((part) => part.name)).toEqual(["Lead", "Harmony"]);
    expect(song.parts.map((part) => part.notes.length)).toEqual([2, 2]);
    expect(song.notes.map((note) => note.t0)).toEqual(
      [...song.notes].map((note) => note.t0).sort((a, b) => a - b),
    );
    expect(song.notes.map((note) => note.part)).toEqual([0, 1, 0, 1]);
    expect(song.lines.map((line) => line[0].t0)).toEqual([0, 0.25, 1.5, 1.75]);
    song.lines.forEach((line, index) => line.forEach((note) => expect(note.line).toBe(index)));
  });

  it("validates and applies sidecar data without mutating the song", () => {
    const song = parseUltraStar("#BPM:120\n: 0 4 0 hey\nE");
    const sidecar = parseSidecar({
      pitchContour: [{ t: 0, midi: 60 }, { t: 0.1, midi: null }, { t: "bad", midi: 2 }],
      annotations: { chunks: [{ id: "c1", label: "line", t0: 0, t1: 1 }], riffs: [{ id: "r1", label: "riff", t0: 0, t1: 1, chunkIds: ["c1"] }] },
    });
    const updated = applySidecar(song, sidecar);
    expect(sidecar.pitchContour).toHaveLength(2);
    expect(updated).not.toBe(song);
    expect(updated.pitchContour).toEqual([{ t: 0, midi: 60 }, { t: 0.1, midi: null }]);
    expect(updated.annotations?.riffs?.[0].chunkIds).toEqual(["c1"]);
    expect(song.pitchContour).toBeUndefined();
    expect(parseSidecar(null)).toEqual({});
  });

  it("parses the duet and riff fixtures with their sidecars", () => {
    const duet = parseUltraStar(readFileSync(fileURLToPath(new URL("../../public/songs/fixture-duet/duet.txt", import.meta.url)), "utf8"));
    const duetData = parseSidecar(JSON.parse(readFileSync(fileURLToPath(new URL("../../public/songs/fixture-duet/duet.json", import.meta.url)), "utf8")));
    const riff = parseUltraStar(readFileSync(fileURLToPath(new URL("../../public/songs/fixture-riff/riff.txt", import.meta.url)), "utf8"));
    const riffData = parseSidecar(JSON.parse(readFileSync(fileURLToPath(new URL("../../public/songs/fixture-riff/riff.json", import.meta.url)), "utf8")));
    expect(duet.parts).toHaveLength(2);
    expect(applySidecar(duet, duetData).pitchContour?.length).toBeGreaterThan(100);
    expect(applySidecar(riff, riffData).annotations?.riffs?.length).toBeGreaterThan(0);
    expect(riff.parts).toHaveLength(1);
  });

  it("marks golden, freestyle, and rap notes", () => {
    const song = parseUltraStar(`#TITLE:Kinds
#BPM:120
* 0 4 0 gold
F 4 4 1 free
R 8 4 2 rap
E`);

    expect(song.notes[0]).toMatchObject({ golden: true, rap: false, free: false });
    expect(song.notes[1]).toMatchObject({ golden: false, rap: false, free: true });
    expect(song.notes[2]).toMatchObject({ golden: false, rap: true, free: false });
  });
});
