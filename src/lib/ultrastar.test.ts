import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { parseUltraStar } from "@/lib/ultrastar";

describe("parseUltraStar", () => {
  it("parses and indexes the demo chart", () => {
    const path = fileURLToPath(
      new URL("../../public/songs/demo-twinkle/twinkle.txt", import.meta.url),
    );
    const song = parseUltraStar(readFileSync(path, "utf8"));

    expect(song.bpm).toBe(90);
    expect(song.notes.length).toBeGreaterThan(0);
    expect(song.notes.map((note) => note.t0)).toEqual(
      [...song.notes].map((note) => note.t0).sort((a, b) => a - b),
    );
    song.notes.forEach((note, index) => expect(note.idx).toBe(index));
    expect(song.duration).toBe(song.notes.at(-1)?.t1);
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
