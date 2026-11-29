import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { applySidecar, parseSidecar, parseTechnique, parseUltraStar } from "@/core/ultrastar";

const base = fileURLToPath(new URL("../../public/songs/fixture-technique/", import.meta.url));
const hasData = existsSync(`${base}index.json`);

const block = {
  version: 1,
  take: { id: "p/technique", technique: "vibrato", group: "technique", clip: "0000" },
  pair: { role: "technique", partner: { id: "p/control", txt: "control.txt", json: "control.json" } },
  words: [{ text: "a", t0: 0, t1: 1, silence: false, phonemes: [{ text: "a", t0: 0, t1: 1 }, { text: 1 }] }],
  spans: [
    { technique: "vibrato", word: 0, phonemes: ["a"], t0: 0, t1: 1 },
    { technique: "yodel", word: 0, phonemes: [], t0: 0, t1: 1 },
    { technique: "breathy", word: 0, phonemes: [], t0: 2, t1: 1 },
  ],
};

describe("parseTechnique", () => {
  it("keeps valid entries and drops malformed ones", () => {
    const data = parseTechnique(block);
    expect(data?.take.technique).toBe("vibrato");
    expect(data?.words[0].phonemes).toHaveLength(1);
    expect(data?.spans.map((span) => span.technique)).toEqual(["vibrato"]);
  });

  it("rejects unknown versions, techniques and mismatched roles", () => {
    expect(parseTechnique({ ...block, version: 2 })).toBeUndefined();
    expect(parseTechnique({ ...block, take: { ...block.take, technique: "yodel" } })).toBeUndefined();
    expect(parseTechnique({ ...block, pair: { ...block.pair, role: "control" } })).toBeUndefined();
    expect(parseTechnique(null)).toBeUndefined();
  });

  it("is applied through parseSidecar without touching other fields", () => {
    const song = applySidecar(parseUltraStar("#BPM:120\n: 0 4 0 hey\nE"), parseSidecar({ technique: block }));
    expect(song.technique?.pair.partner.json).toBe("control.json");
    expect(song.annotations).toBeUndefined();
  });
});

describe.skipIf(!hasData)("GTSinger fixtures (public/songs/fixture-technique)", () => {
  const manifest = hasData ? JSON.parse(readFileSync(`${base}index.json`, "utf8")) : { pairs: [] };
  const read = (path: string) => readFileSync(`${base}${path}`, "utf8");

  it("covers every technique in Korean and English", () => {
    for (const language of ["Korean", "English"]) {
      const found = new Set(manifest.pairs.filter((p: { language: string }) => p.language === language).map((p: { technique: string }) => p.technique));
      expect([...found].sort()).toEqual(["breathy", "falsetto", "glissando", "mixed_voice", "pharyngeal", "vibrato"]);
    }
  });

  it("parses every take and links control and technique takes to each other", () => {
    expect(manifest.pairs.length).toBeGreaterThan(0);
    for (const pair of manifest.pairs) {
      const takes = { control: pair.control, technique: pair.techniqueTake };
      for (const [role, files] of Object.entries(takes) as [string, { txt: string; json: string }][]) {
        const song = applySidecar(parseUltraStar(read(files.txt)), parseSidecar(JSON.parse(read(files.json))));
        expect(song.notes.length, `${files.txt} has notes`).toBeGreaterThan(0);
        expect(song.technique?.take.group).toBe(role);
        expect(song.technique?.take.technique).toBe(pair.technique);
        const partner = role === "control" ? pair.techniqueTake : pair.control;
        expect(`${pair.id}/${song.technique?.pair.partner.json}`).toBe(partner.json);
        expect(existsSync(`${base}${pair.id}/${song.technique?.pair.partner.txt}`)).toBe(true);
        song.technique?.spans.forEach((span) => expect(span.word).toBeLessThan(song.technique!.words.length));
      }
    }
  });
});
