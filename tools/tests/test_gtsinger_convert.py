import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import gtsinger_convert as conv  # noqa: E402


def word(text, t0, t1, note, ns, ne, ph=None, vibrato=None):
    ph = ph or [text]
    return {
        "word": text, "start_time": t0, "end_time": t1,
        "ph": ph, "ph_start": [t0] * len(ph), "ph_end": [t1] * len(ph),
        "note": note, "note_start": ns, "note_end": ne,
        "vibrato": vibrato or ["0"] * len(ph),
    }


class BuildNotesTest(unittest.TestCase):
    def test_merges_same_pitch_and_drops_rests(self):
        words = [word("la", 0.0, 1.0, [0, 60, 60], [0.0, 0.1, 0.5], [0.1, 0.5, 1.0])]
        notes = conv.build_notes(words)
        self.assertEqual([(n["t0"], n["t1"], n["midi"], n["text"]) for n in notes], [(0.1, 1.0, 60, "la")])

    def test_splits_repeated_pitch_at_word_start_and_marks_melisma(self):
        words = [
            word("a", 0.0, 1.0, [60], [0.0], [2.0]),
            word("b", 1.0, 2.0, [60], [1.0], [2.0]),
            word("c", 2.0, 3.0, [62, 64], [2.0, 2.5], [2.5, 3.0]),
        ]
        notes = conv.build_notes(words)
        self.assertEqual([n["text"] for n in notes], ["a", "b", "c", "~"])
        self.assertEqual([n["midi"] for n in notes], [60, 60, 62, 64])

    def test_drops_notes_shorter_than_minimum(self):
        words = [word("x", 0.0, 1.0, [60, 62], [0.0, 0.5], [0.5, 0.52])]
        self.assertEqual([n["midi"] for n in conv.build_notes(words)], [60])


class UltraStarTest(unittest.TestCase):
    def test_beats_lines_and_pitch_offset(self):
        notes = [
            {"t0": 0.0, "t1": 0.5, "midi": 60, "text": "a"},
            {"t0": 2.0, "t1": 2.5, "midi": 64, "text": "b"},
        ]
        text = conv.to_ultrastar(notes, {"BPM": "1500"})
        self.assertEqual(text.splitlines(), ["#BPM:1500", ": 0 50 0 a", "- 50", ": 200 50 4 b", "E"])


class SpanTest(unittest.TestCase):
    def test_consecutive_flagged_phonemes_become_one_span(self):
        w = word("hello", 0.0, 1.0, [60], [0.0], [1.0], ph=["h", "e", "l", "o"], vibrato=["0", "1", "1", "0"])
        w["ph_start"], w["ph_end"] = [0.0, 0.2, 0.5, 0.8], [0.2, 0.5, 0.8, 1.0]
        words, spans = conv.build_words_and_spans([w])
        self.assertEqual(len(words), 1)
        self.assertEqual(spans, [{"technique": "vibrato", "word": 0, "phonemes": ["e", "l"], "t0": 0.2, "t1": 0.8}])


if __name__ == "__main__":
    unittest.main()
