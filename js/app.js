import { parseUltraStar, decodeSongText } from './ultrastar.js';
import { detectPitch, hzToMidi, midiToHz, midiName, foldOctave } from './pitch.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#stage');
const g = canvas.getContext('2d');

const COLORS = { ok: '#3ddc84', hi: '#ff6b6b', lo: '#4fa3ff', gold: '#ffcc33', text: '#e8eaff', dim: '#8a90c0', accent: '#7c5cff' };
const FONT = '-apple-system, "Apple SD Gothic Neo", "Pretendard", "Noto Sans KR", system-ui, sans-serif';
const LOOK_BACK = 2.2;   // seconds of past shown left of the playhead
const LOOK_AHEAD = 5.5;  // seconds of future shown right of the playhead
const FFT = 2048;

const settings = { tol: 0.75, fold: true, latency: 0.12, guideVol: 0.5, musicVol: 0.8, inputMode: 'mic' };

const S = {
  songs: [],             // [{ song, audioBuffer|null }]
  cur: null,
  ctx: null, analyser: null, buf: null,
  guideGain: null, musicGain: null,
  inputNode: null, micStream: null, autoNodes: [],
  playing: false, startAt: 0, scheduled: [], pausedT: 0,
  trail: [],             // detections: { t, midi|null, folded, target, diff }
  noteStat: [],          // per note: { frames, hits, devSum, devN, segs: [[a,b]] }
  lineDone: new Set(), popup: null,
  smooth: [],
  view: { lo: 55, hi: 74 },
  lastTarget: 64,
  live: null,            // latest detection for HUD
};

// ---------------------------------------------------------------- audio graph
function ensureCtx() {
  if (S.ctx) return S.ctx;
  const ctx = new AudioContext({ latencyHint: 'interactive' });
  S.ctx = ctx;
  S.analyser = ctx.createAnalyser();
  S.analyser.fftSize = FFT;
  S.buf = new Float32Array(FFT);
  S.guideGain = ctx.createGain();
  S.guideGain.gain.value = settings.guideVol;
  S.guideGain.connect(ctx.destination);
  S.musicGain = ctx.createGain();
  S.musicGain.gain.value = settings.musicVol;
  S.musicGain.connect(ctx.destination);
  return ctx;
}

async function useMic() {
  const ctx = ensureCtx();
  if (!S.micStream) {
    S.micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: false, autoGainControl: false },
    });
  }
  setInput(ctx.createMediaStreamSource(S.micStream));
}

function setInput(node) {
  if (S.inputNode) try { S.inputNode.disconnect(S.analyser); } catch {}
  S.inputNode = node;
  if (node) node.connect(S.analyser);
}

// A synthetic singer that follows the chart one octave down, with scoops, vibrato and
// deliberate sharp/flat notes — lets you demo/test the display without a microphone.
function scheduleAutoSinger(song, at) {
  const ctx = S.ctx;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.value = 1800;
  const amp = ctx.createGain();
  amp.gain.value = 0;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.5;
  const lfoDepth = ctx.createGain();
  lfoDepth.gain.value = 25; // cents
  lfo.connect(lfoDepth).connect(osc.detune);
  osc.connect(lp).connect(amp);
  setInput(amp);

  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const n of song.notes) {
    if (n.free) continue;
    const r = rnd();
    if (r < 0.05) continue; // skipped note
    const err = r < 0.2 ? 1.1 : r < 0.35 ? -1.1 : (rnd() - 0.5) * 0.4;
    const target = n.midi - 12 + err;
    const t0 = at + n.t0, t1 = at + n.t1;
    osc.frequency.setValueAtTime(midiToHz(target - 0.8), t0);
    osc.frequency.exponentialRampToValueAtTime(midiToHz(target), t0 + 0.09);
    amp.gain.setValueAtTime(0, t0);
    amp.gain.linearRampToValueAtTime(0.6, t0 + 0.03);
    amp.gain.setValueAtTime(0.6, Math.max(t0 + 0.03, t1 - 0.03));
    amp.gain.linearRampToValueAtTime(0, t1);
  }
  osc.start(at); lfo.start(at);
  S.autoNodes = [osc, lfo];
}

function scheduleGuide(song, at) {
  const ctx = S.ctx;
  for (const n of song.notes) {
    if (n.free) continue;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = midiToHz(n.midi);
    const e = ctx.createGain();
    const t0 = at + n.t0, t1 = at + n.t1;
    e.gain.setValueAtTime(0, t0);
    e.gain.linearRampToValueAtTime(0.35, t0 + 0.015);
    e.gain.setValueAtTime(0.35, Math.max(t0 + 0.015, t1 - 0.04));
    e.gain.linearRampToValueAtTime(0, t1);
    o.connect(e).connect(S.guideGain);
    o.start(t0); o.stop(t1 + 0.05);
    S.scheduled.push(o);
  }
}

const now = () => (S.playing ? S.ctx.currentTime - S.startAt : S.pausedT);

// ---------------------------------------------------------------- transport
async function start() {
  if (!S.cur) return;
  const ctx = ensureCtx();
  await ctx.resume();
  stop(false);
  const { song, audioBuffer } = S.cur;

  if (settings.inputMode === 'mic') {
    try { await useMic(); } catch (e) { alert('Microphone unavailable: ' + e.message); return; }
  }

  S.trail = [];
  S.smooth = [];
  S.noteStat = song.notes.map(() => ({ frames: 0, hits: 0, devSum: 0, devN: 0, segs: [] }));
  S.lineDone = new Set();
  S.popup = null;
  $('#result').hidden = true;

  const at = ctx.currentTime + 0.4;
  S.startAt = at;
  if (audioBuffer) {
    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;
    src.connect(S.musicGain);
    src.start(at);
    S.scheduled.push(src);
  }
  scheduleGuide(song, at);
  if (settings.inputMode === 'auto') scheduleAutoSinger(song, at);
  S.playing = true;
  $('#startBtn').textContent = '■ Stop';
  $('#exportBtn').disabled = true;
}

function stop(showResult = true) {
  if (S.playing) S.pausedT = now();
  for (const n of [...S.scheduled, ...S.autoNodes]) try { n.stop(); } catch {}
  S.scheduled = [];
  if (S.autoNodes.length) { setInput(null); S.autoNodes = []; }
  const was = S.playing;
  S.playing = false;
  $('#startBtn').textContent = '▶ Start';
  if (was) {
    $('#exportBtn').disabled = false;
    if (showResult) showResults();
    if (settings.inputMode === 'mic' && S.micStream) useMic(); // keep live tuner running
  }
}

// ---------------------------------------------------------------- detection + scoring
function noteAt(notes, t) {
  let lo = 0, hi = notes.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].t0 <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans >= 0 && t < notes[ans].t1 ? notes[ans] : null;
}

function nearestTarget(notes, t) {
  // Used to fold the sung pitch while no note is active so the trace stays in view.
  let best = null, bd = Infinity;
  for (const n of notes) {
    const d = t < n.t0 ? n.t0 - t : t > n.t1 ? t - n.t1 : 0;
    if (d < bd) { bd = d; best = n; }
    if (n.t0 > t + 10) break;
  }
  return best ? best.midi : S.lastTarget;
}

function sense(t) {
  if (!S.analyser || !S.inputNode) { S.live = null; return; }
  S.analyser.getFloatTimeDomainData(S.buf);
  const r = detectPitch(S.buf, S.ctx.sampleRate);
  const voiced = r.freq && r.clarity > 0.8 && r.rms > 0.008;
  let midi = null;
  if (voiced) {
    S.smooth.push(hzToMidi(r.freq));
    if (S.smooth.length > 3) S.smooth.shift();
    midi = [...S.smooth].sort((a, b) => a - b)[S.smooth.length >> 1];
  } else S.smooth = [];

  // The analysed window is centred ~half a buffer in the past, plus device input latency.
  const lag = FFT / 2 / S.ctx.sampleRate + (settings.inputMode === 'mic' ? settings.latency : 0);
  const td = t - lag;
  const notes = S.cur?.song.notes || [];
  const active = noteAt(notes, td);
  const target = active && !active.free ? active.midi : nearestTarget(notes, td);
  S.lastTarget = target;
  const folded = midi == null ? null : settings.fold ? foldOctave(midi, target) : midi;
  const diff = folded == null ? null : folded - target;
  const det = { t: td, midi, folded, target, diff, active: active?.idx ?? -1, rms: r.rms };
  S.live = det;

  if (!S.playing) return;
  S.trail.push(det);

  if (active && !active.free) {
    const st = S.noteStat[active.idx];
    st.frames++;
    const hit = folded != null && (active.rap || Math.abs(diff) <= settings.tol);
    if (folded != null && !active.rap) { st.devSum += diff; st.devN++; }
    if (hit) {
      st.hits++;
      const last = st.segs[st.segs.length - 1];
      if (last && td - last[1] < 0.12) last[1] = td; else st.segs.push([td, td]);
    }
  }

  // Line rating once the line's last note has passed.
  const song = S.cur.song;
  song.lines.forEach((ln, li) => {
    if (S.lineDone.has(li) || td < ln[ln.length - 1].t1) return;
    S.lineDone.add(li);
    let w = 0, acc = 0;
    for (const n of ln) { if (!n.weight) continue; w += n.weight; acc += n.weight * ratio(n); }
    const q = w ? acc / w : 0;
    const label = q >= 0.9 ? ['PERFECT', COLORS.gold] : q >= 0.7 ? ['GREAT', COLORS.ok] : q >= 0.45 ? ['GOOD', COLORS.lo] : ['TRY AGAIN', COLORS.hi];
    S.popup = { text: label[0], color: label[1], at: t };
  });

  if (td > song.duration + 1.2) stop(true);
}

function ratio(n) {
  const st = S.noteStat[n.idx];
  return st && st.frames ? Math.min(1, st.hits / st.frames / 0.9) : 0; // 90% coverage = full marks
}

function scoreSoFar(upTo = Infinity) {
  const notes = S.cur.song.notes;
  let w = 0, acc = 0;
  for (const n of notes) {
    if (!n.weight || n.t0 > upTo) continue;
    w += n.weight; acc += n.weight * ratio(n);
  }
  return w ? (acc / w) * 100 : 0;
}

// ---------------------------------------------------------------- rendering
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = window.devicePixelRatio || 1;
  const r = canvas.getBoundingClientRect();
  W = r.width; H = r.height;
  canvas.width = W * DPR; canvas.height = H * DPR;
  g.setTransform(DPR, 0, 0, DPR, 0, 0);
}
window.addEventListener('resize', resize);

function roundRect(x, y, w, h, r) {
  r = Math.min(r, h / 2, w / 2);
  g.beginPath();
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

const diffColor = (d) => (d > settings.tol ? COLORS.hi : d < -settings.tol ? COLORS.lo : COLORS.ok);

function draw() {
  const t = now();
  g.clearRect(0, 0, W, H);
  if (!S.cur) return;
  const song = S.cur.song;
  const notes = song.notes;

  const gaugeW = 70;
  const lane = { x: 56, y: 56, w: W - 56 - gaugeW - 16, h: Math.max(160, H * 0.58) };
  const playX = lane.x + lane.w * 0.24;
  const pps = (lane.w * 0.76) / LOOK_AHEAD;
  const X = (time) => playX + (time - t) * pps;

  // pitch window follows the notes on screen
  let mn = Infinity, mx = -Infinity;
  for (const n of notes) {
    if (n.t1 < t - LOOK_BACK || n.free) continue;
    if (n.t0 > t + LOOK_AHEAD) break;
    mn = Math.min(mn, n.midi); mx = Math.max(mx, n.midi);
  }
  if (mn === Infinity) { mn = S.view.lo + 4; mx = S.view.hi - 4; }
  let lo = mn - 4, hi = mx + 4;
  if (hi - lo < 16) { const c = (hi + lo) / 2; lo = c - 8; hi = c + 8; }
  S.view.lo += (lo - S.view.lo) * 0.06;
  S.view.hi += (hi - S.view.hi) * 0.06;
  const vl = S.view.lo, vh = S.view.hi;
  const semi = lane.h / (vh - vl);
  const Y = (m) => lane.y + (vh - m) * semi;

  // lane background + semitone grid
  g.fillStyle = '#10142c';
  roundRect(lane.x, lane.y, lane.w, lane.h, 12); g.fill();
  g.save();
  roundRect(lane.x, lane.y, lane.w, lane.h, 12); g.clip();
  g.font = `11px ${FONT}`;
  g.textBaseline = 'middle';
  for (let m = Math.ceil(vl); m <= vh; m++) {
    const y = Y(m);
    const isC = m % 12 === 0;
    g.strokeStyle = isC ? 'rgba(255,255,255,.16)' : 'rgba(255,255,255,.05)';
    g.beginPath(); g.moveTo(lane.x, y); g.lineTo(lane.x + lane.w, y); g.stroke();
  }

  // notes
  const barH = Math.max(8, Math.min(22, semi * 0.72));
  for (const n of notes) {
    if (n.t1 < t - LOOK_BACK) continue;
    if (n.t0 > t + LOOK_AHEAD) break;
    if (n.free) continue;
    const x0 = X(n.t0), x1 = X(n.t1), y = Y(n.midi) - barH / 2;
    const isActive = t >= n.t0 && t < n.t1;
    g.fillStyle = n.golden ? 'rgba(255,204,51,.18)' : 'rgba(255,255,255,.13)';
    roundRect(x0, y, x1 - x0, barH, barH / 2); g.fill();
    g.lineWidth = isActive ? 2 : 1;
    g.strokeStyle = n.golden ? COLORS.gold : isActive ? '#fff' : 'rgba(255,255,255,.45)';
    g.stroke();
    // filled where the singer was on pitch
    const st = S.noteStat[n.idx];
    if (st) {
      g.save(); roundRect(x0, y, x1 - x0, barH, barH / 2); g.clip();
      g.fillStyle = n.golden ? COLORS.gold : COLORS.ok;
      for (const [a, b] of st.segs) g.fillRect(X(a), y, Math.max(2, X(b) - X(a) + 2), barH);
      g.restore();
    }
  }

  // sung pitch trace
  g.lineWidth = 3; g.lineCap = 'round';
  let prev = null;
  for (const d of S.trail) {
    if (d.t < t - LOOK_BACK - 0.5) continue;
    if (d.folded == null) { prev = null; continue; }
    const x = X(d.t), y = Y(d.folded);
    if (prev && d.t - prev.t < 0.1) {
      g.strokeStyle = d.active >= 0 ? diffColor(d.diff) : 'rgba(200,200,255,.5)';
      g.beginPath(); g.moveTo(prev.x, prev.y); g.lineTo(x, y); g.stroke();
    }
    prev = { x, y, t: d.t };
  }

  // playhead
  g.strokeStyle = 'rgba(124,92,255,.9)';
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(playX, lane.y); g.lineTo(playX, lane.y + lane.h); g.stroke();

  // live cursor + higher/lower hint
  const L = S.live;
  if (L && L.folded != null) {
    const y = Y(L.folded);
    const inNote = L.active >= 0;
    const col = inNote ? diffColor(L.diff) : '#c8c8ff';
    g.fillStyle = col;
    g.beginPath(); g.arc(playX, y, 8, 0, Math.PI * 2); g.fill();
    if (inNote && Math.abs(L.diff) > settings.tol) {
      const up = L.diff < 0; // singing too low → go up
      const ty = Y(L.target);
      g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 3;
      g.beginPath(); g.moveTo(playX + 18, y); g.lineTo(playX + 18, ty + (up ? 10 : -10)); g.stroke();
      g.beginPath();
      g.moveTo(playX + 18, ty); g.lineTo(playX + 11, ty + (up ? 12 : -12)); g.lineTo(playX + 25, ty + (up ? 12 : -12));
      g.closePath(); g.fill();
      g.font = `600 15px ${FONT}`; g.textBaseline = 'middle';
      g.fillText(up ? `▲ Too low · go up` : `▼ Too high · go down`, playX + 32, (y + ty) / 2);
    }
  }
  g.restore();

  // pitch labels on the left
  g.fillStyle = COLORS.dim; g.font = `11px ${FONT}`; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (let m = Math.ceil(vl); m <= vh; m++) if (m % 12 === 0 || m % 12 === 7 || m % 12 === 4) g.fillText(midiName(m), lane.x - 8, Y(m));
  g.textAlign = 'left';

  drawGauge(lane.x + lane.w + 16, lane.y, gaugeW - 8, lane.h);
  drawHud(t, lane);
  drawLyrics(t, lane.y + lane.h + 18);
  drawPopup(t, playX, lane.y + 36);
}

function drawGauge(x, y, w, h) {
  // tuner: ±200 cents around the current target note
  const L = S.live;
  const range = 2;
  g.fillStyle = '#10142c'; roundRect(x, y, w, h, 10); g.fill();
  const cy = y + h / 2, k = (h / 2 - 12) / range;
  g.fillStyle = 'rgba(61,220,132,.18)';
  g.fillRect(x + 6, cy - settings.tol * k, w - 12, settings.tol * 2 * k);
  g.strokeStyle = 'rgba(255,255,255,.25)';
  for (let c = -range; c <= range; c += 0.5) {
    const yy = cy - c * k;
    g.beginPath(); g.moveTo(x + (c % 1 === 0 ? 8 : 18), yy); g.lineTo(x + w - (c % 1 === 0 ? 8 : 18), yy); g.stroke();
  }
  g.fillStyle = COLORS.dim; g.font = `10px ${FONT}`; g.textAlign = 'center';
  g.fillText('HIGH', x + w / 2, y + 10); g.fillText('LOW', x + w / 2, y + h - 6);
  if (L && L.folded != null && L.active >= 0) {
    const d = Math.max(-range, Math.min(range, L.diff));
    const yy = cy - d * k, col = diffColor(L.diff);
    g.fillStyle = col; roundRect(x + 4, yy - 4, w - 8, 8, 4); g.fill();
    g.font = `600 12px ${FONT}`;
    g.fillText(`${L.diff > 0 ? '+' : ''}${Math.round(L.diff * 100)}¢`, x + w / 2, y + h + 16);
  } else if (L && L.midi != null) {
    g.font = `600 12px ${FONT}`; g.fillStyle = COLORS.text;
    g.fillText(midiName(L.midi), x + w / 2, y + h + 16);
  }
  g.textAlign = 'left';
}

function drawHud(t, lane) {
  const song = S.cur.song;
  g.textBaseline = 'alphabetic';
  g.fillStyle = COLORS.text; g.font = `700 18px ${FONT}`;
  g.fillText(song.title, lane.x, 34);
  const tw = g.measureText(song.title).width;
  g.fillStyle = COLORS.dim; g.font = `14px ${FONT}`;
  g.fillText(song.artist, lane.x + tw + 10, 34);
  // progress
  const p = song.duration ? Math.max(0, Math.min(1, t / song.duration)) : 0;
  const px = lane.x + lane.w - 260;
  g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(px, 26, 120, 4);
  g.fillStyle = COLORS.accent; g.fillRect(px, 26, 120 * p, 4);
  if (S.noteStat.length) {
    g.textAlign = 'right';
    g.fillStyle = COLORS.dim; g.font = `12px ${FONT}`;
    g.fillText('SCORE', lane.x + lane.w - 70, 34);
    g.fillStyle = COLORS.gold; g.font = `800 26px ${FONT}`;
    g.fillText(scoreSoFar(S.playing ? t : Infinity).toFixed(1), lane.x + lane.w, 38);
    g.textAlign = 'left';
  }
}

function drawLyrics(t, top) {
  const song = S.cur.song;
  const lines = song.lines;
  let li = lines.findIndex((ln) => ln[ln.length - 1].t1 > t);
  if (li < 0) return;
  const draw1 = (ln, y, size, live) => {
    g.font = `700 ${size}px ${FONT}`;
    g.textBaseline = 'top';
    const parts = ln.map((n) => ({ n, w: g.measureText(n.text).width }));
    const total = parts.reduce((s, p) => s + p.w, 0);
    let x = (W - total) / 2;
    for (const { n, w } of parts) {
      g.fillStyle = live ? 'rgba(232,234,255,.55)' : 'rgba(232,234,255,.32)';
      g.fillText(n.text, x, y);
      if (live) {
        const f = Math.max(0, Math.min(1, (t - n.t0) / (n.t1 - n.t0)));
        if (f > 0) {
          g.save(); g.beginPath(); g.rect(x, y - 4, w * f, size + 12); g.clip();
          g.fillStyle = n.golden ? COLORS.gold : '#7fe8ff';
          g.fillText(n.text, x, y);
          g.restore();
        }
      }
      x += w;
    }
    return { x0: (W - total) / 2 };
  };
  const big = Math.min(44, Math.max(24, W / 26));
  const r = draw1(lines[li], top + 10, big, true);
  // count-in dots before a line starts after a pause
  const first = lines[li][0];
  const wait = first.t0 - t;
  if (wait > 0 && wait < 3) {
    const prevEnd = li > 0 ? lines[li - 1].at(-1).t1 : -Infinity;
    if (first.t0 - prevEnd > 2.5) {
      g.fillStyle = COLORS.accent;
      for (let i = 0; i < Math.ceil(wait); i++) { g.beginPath(); g.arc(r.x0 - 20 - i * 16, top + 10 + big / 2, 5, 0, Math.PI * 2); g.fill(); }
    }
  }
  if (lines[li + 1]) draw1(lines[li + 1], top + 24 + big, big * 0.7, false);
}

function drawPopup(t, x, y) {
  const p = S.popup;
  if (!p) return;
  const age = t - p.at;
  if (age > 1.3) { S.popup = null; return; }
  g.globalAlpha = Math.max(0, 1 - age / 1.3);
  g.fillStyle = p.color; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(p.text, x, y - age * 20);
  g.globalAlpha = 1; g.textAlign = 'left';
}

// ---------------------------------------------------------------- results
function showResults() {
  const song = S.cur.song;
  const score = scoreSoFar();
  $('#finalScore').textContent = score.toFixed(1);
  let devSum = 0, devN = 0, hiN = 0, loN = 0, voicedFrames = 0, frames = 0;
  for (const n of song.notes) {
    const st = S.noteStat[n.idx];
    if (!st || !n.weight) continue;
    frames += st.frames; voicedFrames += st.devN;
    if (st.devN) {
      const m = st.devSum / st.devN;
      devSum += st.devSum; devN += st.devN;
      if (m > settings.tol) hiN++; else if (m < -settings.tol) loN++;
    }
  }
  const bias = devN ? (devSum / devN) * 100 : 0;
  const biasText = Math.abs(bias) < 15 ? 'No overall pitch bias' : bias > 0 ? `Overall ${Math.round(bias)}¢ sharp` : `Overall ${Math.round(-bias)}¢ flat`;
  $('#finalSummary').textContent =
    `${biasText} · ${hiN} note(s) too high · ${loN} note(s) too low · voiced ${frames ? Math.round((voicedFrames / frames) * 100) : 0}%`;
  $('#result').hidden = false;
  drawOverview();
}

function drawOverview() {
  const c = $('#overview');
  const r = c.getBoundingClientRect();
  c.width = r.width * DPR; c.height = r.height * DPR;
  const o = c.getContext('2d');
  o.setTransform(DPR, 0, 0, DPR, 0, 0);
  const song = S.cur.song;
  const ns = song.notes.filter((n) => !n.free);
  if (!ns.length) return;
  const t0 = ns[0].t0 - 0.5, t1 = song.duration + 0.5;
  const lo = Math.min(...ns.map((n) => n.midi)) - 3, hi = Math.max(...ns.map((n) => n.midi)) + 3;
  const pad = 10, w = r.width - pad * 2, h = r.height - pad * 2;
  const X = (t) => pad + ((t - t0) / (t1 - t0)) * w;
  const Y = (m) => pad + ((hi - m) / (hi - lo)) * h;
  const bh = Math.max(3, (h / (hi - lo)) * 0.7);
  for (const n of ns) {
    o.fillStyle = n.golden ? 'rgba(255,204,51,.35)' : 'rgba(255,255,255,.22)';
    o.fillRect(X(n.t0), Y(n.midi) - bh / 2, Math.max(1, X(n.t1) - X(n.t0)), bh);
  }
  o.lineWidth = 1.5;
  let prev = null;
  for (const d of S.trail) {
    if (d.folded == null || d.active < 0) { prev = null; continue; }
    const x = X(d.t), y = Y(d.folded);
    if (prev && d.t - prev.t < 0.1) {
      o.strokeStyle = diffColor(d.diff);
      o.beginPath(); o.moveTo(prev.x, prev.y); o.lineTo(x, y); o.stroke();
    }
    prev = { x, y, t: d.t };
  }
}

function exportRecording() {
  const song = S.cur.song;
  const data = {
    song: { title: song.title, artist: song.artist, bpm: song.bpm, gap: song.gap },
    settings: { ...settings },
    score: scoreSoFar(),
    notes: song.notes.map((n, i) => ({ t0: n.t0, t1: n.t1, midi: n.midi, text: n.text, type: n.type, hits: S.noteStat[i]?.hits, frames: S.noteStat[i]?.frames })),
    trail: S.trail.map((d) => ({ t: +d.t.toFixed(3), midi: d.midi && +d.midi.toFixed(3), rms: +d.rms.toFixed(4), note: d.active })),
  };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
  a.download = `${song.title.replace(/[^\w가-힣-]+/g, '_')}-${Date.now()}.json`;
  a.click();
}

// ---------------------------------------------------------------- songs
function addSong(song, audioBuffer = null) {
  S.songs.push({ song, audioBuffer });
  const opt = document.createElement('option');
  opt.value = S.songs.length - 1;
  opt.textContent = `${song.artist ? song.artist + ' – ' : ''}${song.title}${audioBuffer ? '' : ' (synth guide)'}`;
  $('#song').appendChild(opt);
  $('#song').value = opt.value;
  selectSong(S.songs.length - 1);
}

function selectSong(i) {
  stop(false);
  S.cur = S.songs[i];
  S.pausedT = S.cur.song.notes[0] ? S.cur.song.notes[0].t0 - 2 : 0;
  S.trail = []; S.noteStat = [];
  // with real audio the synthesized guide is just a helper, so start it quieter
  const gv = S.cur.audioBuffer ? 0.15 : 0.5;
  $('#guideVol').value = gv; settings.guideVol = gv;
  if (S.guideGain) S.guideGain.gain.value = gv;
}

async function loadFiles(files) {
  files = [...files];
  const txts = files.filter((f) => /\.txt$/i.test(f.name));
  if (!txts.length) { alert('An UltraStar .txt file is required.'); return; }
  const ctx = ensureCtx();
  for (const tf of txts) {
    try {
      const song = parseUltraStar(decodeSongText(new Uint8Array(await tf.arrayBuffer())));
      const audios = files.filter((f) => /\.(mp3|ogg|m4a|wav|opus|webm|flac)$/i.test(f.name));
      const af = audios.find((f) => f.name === song.audioFile) || (txts.length === 1 ? audios[0] : null);
      let buffer = null;
      if (af) buffer = await ctx.decodeAudioData(await af.arrayBuffer());
      addSong(song, buffer);
    } catch (e) {
      alert(`${tf.name}: ${e.message}`);
    }
  }
}

// ---------------------------------------------------------------- UI wiring
$('#startBtn').onclick = () => (S.playing ? stop(true) : start());
$('#againBtn').onclick = () => start();
$('#closeBtn').onclick = () => ($('#result').hidden = true);
$('#exportBtn').onclick = exportRecording;
$('#loadBtn').onclick = () => $('#fileInput').click();
$('#fileInput').onchange = (e) => loadFiles(e.target.files);
$('#song').onchange = (e) => selectSong(+e.target.value);
$('#tol').onchange = (e) => (settings.tol = +e.target.value);
$('#fold').onchange = (e) => (settings.fold = e.target.checked);
$('#inputMode').onchange = async (e) => {
  settings.inputMode = e.target.value;
  if (settings.inputMode === 'mic' && S.ctx) { try { await useMic(); } catch {} }
  else if (!S.playing) setInput(null);
};
$('#guideVol').oninput = (e) => { settings.guideVol = +e.target.value; if (S.guideGain) S.guideGain.gain.value = settings.guideVol; };
$('#musicVol').oninput = (e) => { settings.musicVol = +e.target.value; if (S.musicGain) S.musicGain.gain.value = settings.musicVol; };
$('#latency').oninput = (e) => { settings.latency = +e.target.value / 1000; $('#latencyVal').textContent = `${e.target.value}ms`; };

const main = document.querySelector('main');
main.addEventListener('dragover', (e) => { e.preventDefault(); main.classList.add('drag'); });
main.addEventListener('dragleave', () => main.classList.remove('drag'));
main.addEventListener('drop', (e) => { e.preventDefault(); main.classList.remove('drag'); loadFiles(e.dataTransfer.files); });
window.addEventListener('keydown', (e) => { if (e.code === 'Space' && e.target === document.body) { e.preventDefault(); $('#startBtn').click(); } });

function loop() {
  sense(now());
  draw();
  requestAnimationFrame(loop);
}

(async function init() {
  resize();
  const txt = await (await fetch('songs/demo-twinkle/twinkle.txt')).text();
  addSong(parseUltraStar(txt));
  requestAnimationFrame(loop);
  window.__karaoke = { S, settings }; // for debugging / tests
})();
