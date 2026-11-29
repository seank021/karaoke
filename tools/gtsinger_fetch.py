#!/usr/bin/env python3
"""Download a small subset of GTSinger (text annotations only, no audio).

GTSinger is licensed CC BY-NC-SA 4.0 (https://huggingface.co/datasets/AaronZ345/GTSinger).
Downloaded files go to tools/data/ (gitignored). Only .json, .TextGrid and .musicxml
files are fetched; WAV files are never requested.

Per language and technique it picks one song (the one with the fewest clips that has
both a control group and a technique group) and the first N clips of that song.

Usage:
  python tools/gtsinger_fetch.py --languages Korean,English --clips 1
  python tools/gtsinger_fetch.py --languages English --techniques Vibrato \
      --song "Vibrato=my love"
"""
import argparse
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

REPO = "AaronZ345/GTSinger"
API = f"https://huggingface.co/api/datasets/{REPO}/tree/main/"
RAW = f"https://huggingface.co/datasets/{REPO}/resolve/main/"
TEXT_EXTENSIONS = ("json", "TextGrid", "musicxml")
TECHNIQUE_DIRS = ["Breathy", "Glissando", "Mixed_Voice_and_Falsetto", "Pharyngeal", "Vibrato"]
USER_AGENT = "gtsinger-subset-fetch/1.0"


def request(url: str, retries: int = 4) -> bytes:
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(req, timeout=60) as response:
                return response.read()
        except (urllib.error.URLError, TimeoutError):
            if attempt == retries - 1:
                raise
            time.sleep(2 * (attempt + 1))
    raise RuntimeError("unreachable")


def list_dir(path: str, recursive: bool = False) -> list[dict]:
    url = API + urllib.parse.quote(path) + ("?recursive=true" if recursive else "")
    entries: list[dict] = []
    while url:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=60) as response:
            entries += json.load(response)
            link = response.headers.get("Link", "")
        url = link.split("<")[1].split(">")[0] if 'rel="next"' in link else ""
    return entries


def pick_song(language: str, technique_dir: str, override: str | None) -> tuple[str, str, dict[str, list[str]]]:
    """Return (singer, song, {group: [clip ids]}) for one technique directory."""
    for singer_entry in list_dir(language):
        singer = singer_entry["path"].split("/")[-1]
        base = f"{language}/{singer}/{technique_dir}"
        try:
            entries = list_dir(base, recursive=True)
        except urllib.error.HTTPError:
            continue
        songs: dict[str, dict[str, set[str]]] = {}
        for entry in entries:
            if entry["type"] != "file" or not entry["path"].endswith(".json"):
                continue
            rel = entry["path"][len(base) + 1:].split("/")
            if len(rel) != 3:
                continue
            song, group, name = rel
            if group == "Paired_Speech_Group" or group.endswith("_global"):
                continue
            songs.setdefault(song, {}).setdefault(group, set()).add(name[:-5])
        usable = {
            song: groups for song, groups in songs.items()
            if "Control_Group" in groups and len(groups) >= 2
        }
        if override:
            if override in usable:
                return singer, override, {g: sorted(c) for g, c in usable[override].items()}
            continue
        if usable:
            song = min(usable, key=lambda s: (sum(len(c) for c in usable[s].values()), s))
            return singer, song, {g: sorted(c) for g, c in usable[song].items()}
    raise SystemExit(f"No usable song in {language}/{technique_dir}" + (f" named {override!r}" if override else ""))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--languages", default="Korean,English")
    parser.add_argument("--techniques", default=",".join(TECHNIQUE_DIRS),
                        help="Technique directory names, comma separated")
    parser.add_argument("--clips", type=int, default=1, help="Clips to download per song")
    parser.add_argument("--song", action="append", default=[],
                        help='Override the song for a technique directory, e.g. --song "Vibrato=my love"')
    parser.add_argument("--out", default=str(Path(__file__).parent / "data"))
    args = parser.parse_args()

    overrides = dict(item.split("=", 1) for item in args.song)
    out = Path(args.out)
    total = 0
    for language in args.languages.split(","):
        for technique_dir in args.techniques.split(","):
            singer, song, groups = pick_song(language, technique_dir, overrides.get(technique_dir))
            clips = sorted(set.intersection(*(set(c) for c in groups.values())))[: args.clips]
            print(f"{language}/{singer}/{technique_dir}/{song}: groups={sorted(groups)} clips={clips}", flush=True)
            for group in groups:
                for clip in clips:
                    for ext in TEXT_EXTENSIONS:
                        rel = f"{language}/{singer}/{technique_dir}/{song}/{group}/{clip}.{ext}"
                        target = out / rel
                        if target.exists():
                            continue
                        target.parent.mkdir(parents=True, exist_ok=True)
                        try:
                            target.write_bytes(request(RAW + urllib.parse.quote(rel)))
                        except urllib.error.HTTPError as error:
                            if error.code != 404 or ext == "json":
                                raise
                            print(f"  warning: {rel} not found, skipped", file=sys.stderr)
                            continue
                        total += 1
    print(f"Downloaded {total} files to {out}")


if __name__ == "__main__":
    sys.exit(main())
