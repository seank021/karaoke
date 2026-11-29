import { applySidecar, parseSidecar, parseUltraStar } from "@/core/ultrastar";
import type { Song, TechniqueName } from "@/core/types";

const BASE = "/songs/fixture-technique";

export interface TechniqueTakeFiles {
  txt: string;
  json: string;
}

/** One entry of `fixture-technique/index.json`; paths are relative to that folder. */
export interface TechniquePairEntry {
  id: string;
  songId: string;
  title: string;
  language: string;
  singer: string;
  technique: TechniqueName;
  control: TechniqueTakeFiles;
  techniqueTake: TechniqueTakeFiles;
}

export interface TechniquePair {
  entry: TechniquePairEntry;
  control: Song;
  technique: Song;
}

export const TECHNIQUE_LABELS: Record<TechniqueName, string> = {
  mixed_voice: "Mixed voice",
  falsetto: "Falsetto",
  breathy: "Breathy",
  pharyngeal: "Pharyngeal",
  vibrato: "Vibrato",
  glissando: "Glissando",
};

export async function loadTechniqueIndex(): Promise<TechniquePairEntry[]> {
  const response = await fetch(`${BASE}/index.json`);
  if (!response.ok) throw new Error("Unable to load the technique index");
  const index = (await response.json()) as { pairs?: TechniquePairEntry[] };
  return index.pairs ?? [];
}

/** Samples the chart at 20 ms so the stage can draw the reference line when the sidecar has no F0 contour. */
export function contourFromNotes(song: Song): NonNullable<Song["pitchContour"]> {
  const contour: NonNullable<Song["pitchContour"]> = [];
  let index = 0;
  for (let t = 0; t <= song.duration; t += 0.02) {
    while (index < song.notes.length && song.notes[index].t1 <= t) index++;
    const note = song.notes[index];
    contour.push({ t, midi: note && note.t0 <= t && !note.free ? note.midi : null });
  }
  return contour;
}

async function loadTake(files: TechniqueTakeFiles): Promise<Song> {
  const [chart, sidecar] = await Promise.all([fetch(`${BASE}/${files.txt}`), fetch(`${BASE}/${files.json}`)]);
  if (!chart.ok || !sidecar.ok) throw new Error(`Unable to load ${files.txt}`);
  const song = applySidecar(parseUltraStar(await chart.text()), parseSidecar((await sidecar.json()) as unknown));
  if (!song.pitchContour?.length) song.pitchContour = contourFromNotes(song);
  return song;
}

/** Loads the control take and the technique take of a pair together. */
export async function loadTechniquePair(entry: TechniquePairEntry): Promise<TechniquePair> {
  const [control, technique] = await Promise.all([loadTake(entry.control), loadTake(entry.techniqueTake)]);
  return { entry, control, technique };
}
