import { applySidecar, parseSidecar, parseUltraStar } from "@/core/ultrastar";
import type { Song } from "@/core/types";

export async function loadFixture(directory: "fixture-duet" | "fixture-riff", file: "duet" | "riff"): Promise<Song> {
  const [chartResponse, sidecarResponse] = await Promise.all([
    fetch(`/songs/${directory}/${file}.txt`),
    fetch(`/songs/${directory}/${file}.json`),
  ]);
  if (!chartResponse.ok || !sidecarResponse.ok) {
    throw new Error(`Unable to load ${directory} fixture`);
  }
  const [chartText, sidecarJson] = await Promise.all([
    chartResponse.text(),
    sidecarResponse.json() as Promise<unknown>,
  ]);
  return applySidecar(parseUltraStar(chartText), parseSidecar(sidecarJson));
}
