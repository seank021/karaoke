# GTSinger fixtures: license and attribution

The files in this folder (`*.txt`, `*.json`) are **adapted material** from the GTSinger corpus,
licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/).

- **Source:** https://huggingface.co/datasets/AaronZ345/GTSinger
- **Citation:** Yu Zhang et al., "GTSinger: A Global Multi-Technique Singing Corpus with Realistic
  Music Scores for All Singing Tasks", NeurIPS 2024 Datasets & Benchmarks, arXiv:2409.13832.
- **Changes made:** one clip per song was converted by `tools/gtsinger_convert.py` from the
  dataset's per-take JSON into an UltraStar chart (`.txt`) and a technique sidecar (`.json`).
  Notes, syllables and timings were derived from the dataset's alignments and score; no audio is
  included.
- **Terms:** non-commercial use only; attribution required; any redistribution or adaptation of these
  files must use the same CC BY-NC-SA 4.0 license. This license applies to the files in this folder
  only, not to the rest of the repository.
- **Songs:** the titles, lyrics and melodies belong to their original rights holders. The dataset
  license does not grant rights to them.
