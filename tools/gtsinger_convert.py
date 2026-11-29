#!/usr/bin/env python3
"""Convert downloaded GTSinger clips into UltraStar .txt charts plus technique sidecar JSON.

Input layout (from tools/gtsinger_fetch.py):
  <data>/<Language>/<Singer>/<TechniqueDir>/<Song>/<Group>/<clip>.json  (+ .musicxml)

Output layout:
  <out>/index.json                          manifest of all converted pairs
  <out>/<pair-id>/control.txt|json          control take
  <out>/<pair-id>/technique.txt|json        technique take (linked to the control take)

Sidecar format: docs/technique-sidecar.md. GTSinger is CC BY-NC-SA 4.0, so the output stays
gitignored (public/songs/gtsinger/) and must not be committed.

Usage:
  python tools/gtsinger_convert.py --data tools/data --out public/songs/gtsinger
"""
import argparse
import difflib
import hashlib
import json
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

SCHEMA = "karaoke-technique"
VERSION = 1
BPM = 1500  # 1 UltraStar beat = 60 / (BPM * 4) = 10 ms
BEAT_SEC = 60 / (BPM * 4)
LINE_BREAK_GAP = 0.6  # seconds of silence that start a new lyric line
MIN_NOTE = 0.05  # notes shorter than this (seconds) are dropped as annotation noise
MERGE_GAP = 0.03  # same-pitch segments closer than this are one note
SPLIT_MIN = 0.08  # a note is split at a word start only if both halves are at least this long
CC = "https://creativecommons.org/licenses/by-nc-sa/4.0/"
SOURCE = "https://huggingface.co/datasets/AaronZ345/GTSinger"
CITATION = "Zhang et al., GTSinger, NeurIPS 2024 Datasets & Benchmarks, arXiv:2409.13832"

FLAG_KEYS = {
    "mix": "mixed_voice",
    "falsetto": "falsetto",
    "breathy": "breathy",
    "pharyngeal": "pharyngeal",
    "vibrato": "vibrato",
    "glissando": "glissando",
}
GROUP_TECHNIQUE = {
    "Mixed_Voice_Group": "mixed_voice",
    "Falsetto_Group": "falsetto",
    "Breathy_Group": "breathy",
    "Pharyngeal_Group": "pharyngeal",
    "Vibrato_Group": "vibrato",
    "Glissando_Group": "glissando",
}
LANGUAGE_CODE = {"Korean": "ko", "English": "en"}
NOTE_STEPS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}


def slugify(text: str) -> str:
    ascii_slug = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")
    if ascii_slug and ascii_slug.isascii() and len(ascii_slug) >= 3:
        return ascii_slug[:32]
    return "s" + hashlib.sha1(text.encode("utf-8")).hexdigest()[:6]


def is_silence(word: str) -> bool:
    return word.startswith("<") and word.endswith(">")


def r3(value: float) -> float:
    return round(float(value), 3)


# --- notes ---------------------------------------------------------------------------------

def build_notes(words: list[dict]) -> list[dict]:
    """Merge the per-word note segments into one list of sung notes with a syllable each."""
    segments = []
    for word in words:
        for pitch, start, end in zip(word["note"], word["note_start"], word["note_end"]):
            if pitch > 0 and end > start:
                segments.append([float(start), float(end), int(pitch)])
    segments.sort()

    merged: list[list] = []
    for start, end, pitch in segments:
        if merged and merged[-1][2] == pitch and start - merged[-1][1] <= MERGE_GAP:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end, pitch])

    # Split a held note where a new syllable starts in the middle of it (repeated pitch).
    starts = [float(w["start_time"]) for w in words if not is_silence(w["word"])]
    split: list[list] = []
    for start, end, pitch in merged:
        cuts = [b for b in starts if start + SPLIT_MIN <= b <= end - SPLIT_MIN]
        edges = [start, *cuts, end]
        for a, b in zip(edges, edges[1:]):
            split.append([a, b, pitch])
    notes = [{"t0": a, "t1": b, "midi": p, "text": ""} for a, b, p in split if b - a >= MIN_NOTE]

    # Syllables: each sung word takes the unused note it overlaps most; extra notes get "~".
    used: set[int] = set()
    for word in words:
        if is_silence(word["word"]):
            continue
        w0, w1 = float(word["start_time"]), float(word["end_time"])
        best, best_overlap = -1, 0.0
        for index, note in enumerate(notes):
            if index in used:
                continue
            overlap = min(w1, note["t1"]) - max(w0, note["t0"])
            if overlap > best_overlap:
                best, best_overlap = index, overlap
        if best >= 0:
            notes[best]["text"] = word["word"]
            used.add(best)
    for note in notes:
        note["text"] = note["text"] or "~"
    return notes


def to_ultrastar(notes: list[dict], header: dict[str, str]) -> str:
    lines = [f"#{key}:{value}" for key, value in header.items()]
    previous_end_beat = None
    previous_end_sec = None
    for note in notes:
        start = round(note["t0"] / BEAT_SEC)
        end = round(note["t1"] / BEAT_SEC)
        if previous_end_beat is not None and start < previous_end_beat:
            start = previous_end_beat
        if end <= start:
            continue
        if previous_end_sec is not None and note["t0"] - previous_end_sec >= LINE_BREAK_GAP:
            lines.append(f"- {previous_end_beat}")
        lines.append(f": {start} {end - start} {note['midi'] - 60} {note['text']}")
        previous_end_beat, previous_end_sec = end, note["t1"]
    lines.append("E")
    return "\n".join(lines) + "\n"


# --- technique spans -----------------------------------------------------------------------

def build_words_and_spans(words: list[dict]) -> tuple[list[dict], list[dict]]:
    out_words, spans = [], []
    for word_index, word in enumerate(words):
        phonemes = [
            {"text": ph, "t0": r3(s), "t1": r3(e)}
            for ph, s, e in zip(word["ph"], word["ph_start"], word["ph_end"])
        ]
        out_words.append({
            "text": word["word"],
            "t0": r3(word["start_time"]),
            "t1": r3(word["end_time"]),
            "silence": is_silence(word["word"]),
            "phonemes": phonemes,
        })
        for key, technique in FLAG_KEYS.items():
            flags = word.get(key, [])
            run: list[int] = []
            for index, flag in enumerate([*flags, "0"]):
                if flag != "0" and index < len(phonemes):
                    run.append(index)
                    continue
                if run:
                    first, last = phonemes[run[0]], phonemes[run[-1]]
                    spans.append({
                        "technique": technique,
                        "word": word_index,
                        "phonemes": [phonemes[i]["text"] for i in run],
                        "t0": first["t0"],
                        "t1": last["t1"],
                    })
                    run = []
    spans.sort(key=lambda s: (s["t0"], s["technique"]))
    return out_words, spans


# --- MusicXML cross-check ------------------------------------------------------------------

def musicxml_pitches(path: Path) -> list[int]:
    pitches = []
    for note in ET.parse(path).getroot().iter("note"):
        pitch = note.find("pitch")
        if pitch is None:
            continue
        step = pitch.findtext("step", "C")
        alter = int(float(pitch.findtext("alter", "0")))
        octave = int(pitch.findtext("octave", "4"))
        pitches.append(12 * (octave + 1) + NOTE_STEPS[step] + alter)
    return pitches


def collapse(values: list[int]) -> list[int]:
    return [v for i, v in enumerate(values) if i == 0 or v != values[i - 1]]


def musicxml_match(notes: list[dict], path: Path) -> float | None:
    if not path.exists():
        return None
    expected = collapse(musicxml_pitches(path))
    actual = collapse([n["midi"] for n in notes])
    if not expected or not actual:
        return None
    return round(difflib.SequenceMatcher(None, expected, actual).ratio(), 3)


# --- conversion ----------------------------------------------------------------------------

def convert_take(json_path: Path, role: str, ctx: dict) -> dict:
    words = json.loads(json_path.read_text(encoding="utf-8"))
    notes = build_notes(words)
    if not notes:
        raise ValueError(f"{json_path}: no sung notes")
    style = {
        "singingMethod": words[0].get("singing_method", ""),
        "pace": words[0].get("pace", ""),
        "range": words[0].get("range", ""),
        "emotion": words[0].get("emotion", ""),
    }
    header = {
        "TITLE": ctx["song"],
        "ARTIST": ctx["singer"],
        "LANGUAGE": ctx["language"],
        "BPM": str(BPM),
        "GAP": "0",
        "COMMENT": f"GTSinger {ctx['technique']} {role} take, clip {ctx['clip']}. "
                   f"CC BY-NC-SA 4.0 ({CC}). {CITATION}. Converted; not for redistribution outside the license.",
    }
    out_words, spans = build_words_and_spans(words)
    check = musicxml_match(notes, json_path.with_suffix(".musicxml"))
    return {
        "notes": notes,
        "txt": to_ultrastar(notes, header),
        "words": out_words,
        "spans": spans,
        "style": style,
        "musicxmlMatch": check,
        "duration": r3(max(w["t1"] for w in out_words)),
    }


def sidecar(ctx: dict, role: str, take: dict, partner_role: str) -> dict:
    return {
        "technique": {
            "schema": SCHEMA,
            "version": VERSION,
            "take": {
                "id": f"{ctx['pair_id']}/{role}",
                "songId": ctx["song_id"],
                "title": ctx["song"],
                "clip": ctx["clip"],
                "singer": ctx["singer"],
                "language": ctx["language"],
                "technique": ctx["technique"],
                "group": role,
                "style": take["style"],
                "duration": take["duration"],
            },
            "pair": {
                "role": role,
                "partner": {
                    "id": f"{ctx['pair_id']}/{partner_role}",
                    "txt": f"{partner_role}.txt",
                    "json": f"{partner_role}.json",
                },
            },
            "words": take["words"],
            "spans": take["spans"],
            "license": {"name": "CC BY-NC-SA 4.0", "url": CC, "source": SOURCE, "citation": CITATION},
        }
    }


def find_pairs(data: Path):
    for control in sorted(data.glob("*/*/*/*/Control_Group/*.json")):
        song_dir = control.parent.parent
        for group_dir in sorted(song_dir.iterdir()):
            technique = GROUP_TECHNIQUE.get(group_dir.name)
            partner = group_dir / control.name
            if technique and partner.exists():
                language, singer = song_dir.parents[2].name, song_dir.parents[1].name
                yield {
                    "language": language,
                    "singer": singer,
                    "song": song_dir.name,
                    "technique": technique,
                    "clip": control.stem,
                    "control_json": control,
                    "technique_json": partner,
                }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--data", default=str(Path(__file__).parent / "data"))
    parser.add_argument("--out", default=str(Path(__file__).parent.parent / "public" / "songs" / "gtsinger"))
    args = parser.parse_args()
    data, out = Path(args.data), Path(args.out)

    manifest = []
    for pair in find_pairs(data):
        code = LANGUAGE_CODE.get(pair["language"], pair["language"][:2].lower())
        song_id = f"{code}-{slugify(pair['song'])}"
        pair_id = f"{code}-{pair['technique'].replace('_', '-')}-{slugify(pair['song'])}-{pair['clip']}"
        ctx = {**pair, "song_id": song_id, "pair_id": pair_id}
        control = convert_take(pair["control_json"], "control", ctx)
        technique = convert_take(pair["technique_json"], "technique", ctx)
        folder = out / pair_id
        folder.mkdir(parents=True, exist_ok=True)
        for role, take, partner in (("control", control, "technique"), ("technique", technique, "control")):
            (folder / f"{role}.txt").write_text(take["txt"], encoding="utf-8")
            (folder / f"{role}.json").write_text(
                json.dumps(sidecar(ctx, role, take, partner), ensure_ascii=False, indent=1) + "\n",
                encoding="utf-8",
            )
        for role, take in (("control", control), ("technique", technique)):
            match = take["musicxmlMatch"]
            if match is not None and match < 0.7:
                print(f"warning: {pair_id}/{role}: MusicXML pitch match {match}", file=sys.stderr)
        manifest.append({
            "id": pair_id,
            "songId": song_id,
            "title": pair["song"],
            "language": pair["language"],
            "singer": pair["singer"],
            "technique": pair["technique"],
            "clip": pair["clip"],
            "control": {"txt": f"{pair_id}/control.txt", "json": f"{pair_id}/control.json",
                        "notes": len(control["notes"]), "musicxmlMatch": control["musicxmlMatch"]},
            "technique_take": {"txt": f"{pair_id}/technique.txt", "json": f"{pair_id}/technique.json",
                               "notes": len(technique["notes"]), "musicxmlMatch": technique["musicxmlMatch"]},
        })
        print(f"{pair_id}: control {len(control['notes'])} notes, technique {len(technique['notes'])} notes, "
              f"spans {len(technique['spans'])}")

    if not manifest:
        raise SystemExit(f"No Control_Group/technique pairs found under {data}. Run tools/gtsinger_fetch.py first.")
    for entry in manifest:
        entry["techniqueTake"] = entry.pop("technique_take")
    out.mkdir(parents=True, exist_ok=True)
    (out / "index.json").write_text(
        json.dumps({
            "schema": SCHEMA,
            "version": VERSION,
            "license": {"name": "CC BY-NC-SA 4.0", "url": CC, "source": SOURCE, "citation": CITATION},
            "pairs": manifest,
        }, ensure_ascii=False, indent=1) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(manifest)} pairs to {out}")


if __name__ == "__main__":
    main()
