// Parser for the UltraStar .txt karaoke format (used by UltraStar Deluxe, Vocaluxe,
// Performous, AllKaraoke, USDB). Spec: https://usdx.eu/format/
//
//   #TITLE:..  #ARTIST:..  #MP3:song.mp3  #BPM:300  #GAP:12000 (ms)
//   : start length pitch text     normal note   (start/length in beats)
//   * ...                          golden note (double points)
//   F ...                          freestyle (not scored)
//   R / G ...                      rap / golden rap (only timing scored)
//   - start                        line break
//   E                              end
//
// One beat = 60 / (BPM * 4) seconds. Pitch 0 = C4 (MIDI 60).

export function decodeSongText(bytes) {
  // Most charts are UTF-8; older ones are CP1252, Korean ones sometimes EUC-KR.
  const utf8 = new TextDecoder('utf-8').decode(bytes);
  const enc = /#ENCODING:\s*([^\r\n]+)/i.exec(utf8)?.[1]?.trim().toLowerCase();
  if (enc && enc !== 'utf8' && enc !== 'utf-8') {
    try { return new TextDecoder(enc === 'cp1252' ? 'windows-1252' : enc).decode(bytes); } catch {}
  }
  if (!utf8.includes('�')) return utf8;
  for (const e of ['euc-kr', 'windows-1252']) {
    try { return new TextDecoder(e).decode(bytes); } catch {}
  }
  return utf8;
}

export function parseUltraStar(text) {
  const header = {};
  const lines = [];
  let cur = [];
  let relative = false;
  let relOffset = 0;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^﻿/, '');
    if (!line.trim()) continue;
    if (line[0] === '#') {
      const i = line.indexOf(':');
      if (i > 0) header[line.slice(1, i).trim().toUpperCase()] = line.slice(i + 1).trim();
      relative = /^(yes|true)$/i.test(header.RELATIVE || '');
      continue;
    }
    const type = line[0];
    if (type === 'E') break;
    if (type === 'P') { // duet: keep only player 1
      if (/^P\s*2/.test(line)) break;
      continue;
    }
    if (type === '-') {
      const parts = line.slice(1).trim().split(/\s+/).map(Number);
      if (cur.length) { lines.push(cur); cur = []; }
      if (relative) relOffset += parts.length > 1 ? parts[1] : parts[0];
      continue;
    }
    if (':*FRG'.includes(type)) {
      const m = /^\s*(-?\d+)\s+(\d+)\s+(-?\d+)\s?(.*)$/.exec(line.slice(1));
      if (!m) continue;
      cur.push({ type, start: +m[1] + relOffset, length: +m[2], pitch: +m[3], text: m[4] ?? '' });
    }
  }
  if (cur.length) lines.push(cur);

  const num = (s, d = 0) => (s == null ? d : parseFloat(String(s).replace(',', '.')));
  const bpm = num(header.BPM);
  const gap = num(header.GAP) / 1000;
  if (!bpm) throw new Error('UltraStar file has no #BPM');
  const beatSec = 60 / (bpm * 4);

  const notes = [];
  lines.forEach((ln, li) => {
    ln.forEach((n) => {
      n.t0 = gap + n.start * beatSec;
      n.t1 = gap + (n.start + n.length) * beatSec;
      n.midi = n.pitch + 60;
      n.line = li;
      n.golden = n.type === '*' || n.type === 'G';
      n.rap = n.type === 'R' || n.type === 'G';
      n.free = n.type === 'F';
      n.weight = n.free ? 0 : n.length * (n.golden ? 2 : 1);
      n.idx = notes.length;
      notes.push(n);
    });
  });
  notes.sort((a, b) => a.t0 - b.t0).forEach((n, i) => (n.idx = i));

  return {
    header,
    title: header.TITLE || 'Untitled',
    artist: header.ARTIST || '',
    bpm, gap, beatSec,
    audioFile: header.AUDIO || header.MP3 || null,
    lines,
    notes,
    duration: notes.length ? notes[notes.length - 1].t1 : 0,
  };
}
