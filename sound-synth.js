/**
 * MeowAlarm — Shared Procedural PCM Synthesizer (Browser & Node.js compatible)
 * Generates identical 44.1kHz mono Float32 PCM buffers for both Android res/raw/*.wav
 * and live in-app/preview Web Audio playback.
 */

export const SAMPLE_RATE = 44100;

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function pulseWave(phase, duty = 0.25, harmonics = 7) {
  let sum = 0;
  for (let n = 1; n <= harmonics; n++) {
    const amp = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
    sum += amp * Math.cos(n * phase);
  }
  return sum * 1.15;
}

function triWave(phase) {
  const p = ((phase / (2 * Math.PI)) % 1 + 1) % 1;
  return p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
}

function envADSR(local, dur, a = 0.012, d = 0.08, s = 0.7, r = 0.06) {
  if (local < 0 || local > dur) return 0;
  if (local < a) return local / a;
  if (local > dur - r) {
    const relStart = Math.max(a, dur - r);
    const valAtRel = relStart < a + d ? 1 - (1 - s) * ((relStart - a) / d) : s;
    return valAtRel * Math.max(0, (dur - local) / r);
  }
  if (local < a + d) return 1 - (1 - s) * ((local - a) / d);
  return s;
}

function addPulseNote(buf, start, dur, midi, { amp = 0.22, duty = 0.25, vibrato = 0, attack = 0.01, release = 0.045, harmonics = 7 } = {}) {
  const f0 = midiToFreq(midi);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(buf.length, Math.floor((start + dur) * SAMPLE_RATE));
  let phase = 0;
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const vib = vibrato > 0 ? 1 + vibrato * Math.sin(2 * Math.PI * 5.8 * local) : 1;
    phase += (2 * Math.PI * f0 * vib) / SAMPLE_RATE;
    const e = envADSR(local, dur, attack, 0.07, 0.72, release);
    buf[i] += pulseWave(phase, duty, harmonics) * e * amp;
  }
}

function addTriNote(buf, start, dur, midi, { amp = 0.24, attack = 0.008, release = 0.04 } = {}) {
  const f0 = midiToFreq(midi);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(buf.length, Math.floor((start + dur) * SAMPLE_RATE));
  let phase = 0;
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    phase += (2 * Math.PI * f0) / SAMPLE_RATE;
    const e = envADSR(local, dur, attack, 0.05, 0.85, release);
    buf[i] += triWave(phase) * e * amp;
  }
}

function addMusicBoxNote(buf, start, dur, midi, { amp = 0.25, shimmer = 0.22, decay = 2.6 } = {}) {
  const f0 = midiToFreq(midi);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(buf.length, Math.floor((start + dur) * SAMPLE_RATE));
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const attack = Math.min(1, local / 0.006);
    const tail = Math.exp(-local * decay);
    const fadeOut = local > dur - 0.06 ? Math.max(0, (dur - local) / 0.06) : 1;
    const env = attack * tail * fadeOut;
    const w1 = Math.sin(2 * Math.PI * f0 * local);
    const w2 = Math.sin(2 * Math.PI * f0 * 2.0 * local) * 0.26 * Math.exp(-local * 4.5);
    const w3 = Math.sin(2 * Math.PI * f0 * 3.01 * local) * shimmer * Math.exp(-local * 7.5);
    const ting = Math.sin(2 * Math.PI * f0 * 5.42 * local) * 0.08 * Math.exp(-local * 18);
    buf[i] += (w1 + w2 + w3 + ting) * env * amp;
  }
}

function addKotoNote(buf, start, dur, midi, { amp = 0.26 } = {}) {
  const f0 = midiToFreq(midi);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(buf.length, Math.floor((start + dur) * SAMPLE_RATE));
  let phase = 0;
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const bend = 1 + 0.018 * Math.exp(-local * 22);
    phase += (2 * Math.PI * f0 * bend) / SAMPLE_RATE;
    const attack = Math.min(1, local / 0.004);
    const decay = Math.exp(-local * 3.2);
    const fadeOut = local > dur - 0.05 ? Math.max(0, (dur - local) / 0.05) : 1;
    const sig =
      Math.sin(phase) * 0.65 +
      Math.sin(phase * 2) * 0.34 * Math.exp(-local * 4) +
      Math.sin(phase * 3) * 0.22 * Math.exp(-local * 7) +
      Math.sin(phase * 4) * 0.12 * Math.exp(-local * 11);
    buf[i] += sig * attack * decay * fadeOut * amp;
  }
}

function addEPianoChord(buf, start, dur, midis, { amp = 0.13 } = {}) {
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(buf.length, Math.floor((start + dur) * SAMPLE_RATE));
  for (const midi of midis) {
    const f0 = midiToFreq(midi);
    for (let i = sIdx; i < eIdx; i++) {
      const local = (i - sIdx) / SAMPLE_RATE;
      const attack = Math.min(1, local / 0.025);
      const decay = 0.55 + 0.45 * Math.exp(-local * 1.4);
      const fadeOut = local > dur - 0.12 ? Math.max(0, (dur - local) / 0.12) : 1;
      const trem = 0.92 + 0.08 * Math.sin(2 * Math.PI * 3.8 * local);
      const s1 = Math.sin(2 * Math.PI * f0 * local);
      const s2 = Math.sin(2 * Math.PI * (f0 * 1.0025) * local) * 0.35;
      const tine = Math.sin(2 * Math.PI * f0 * 2 * local) * 0.18 * Math.exp(-local * 5.5);
      buf[i] += (s1 * 0.72 + s2 * 0.35 + tine) * attack * decay * fadeOut * trem * amp;
    }
  }
}

function addMeow(buf, start, {
  dur = 0.42,
  f0 = 560,
  fPeak = 880,
  fEnd = 520,
  amp = 0.34,
  peakPos = 0.34,
  sassy = false,
  vibDepth = 0.015,
} = {}) {
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(buf.length, Math.floor((start + dur) * SAMPLE_RATE));
  let p1 = 0, p2 = 0, p3 = 0, p4 = 0;

  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const u = local / dur;
    let freq;
    if (u < peakPos) {
      const k = u / peakPos;
      freq = f0 * Math.pow(fPeak / f0, Math.sin((k * Math.PI) / 2));
    } else {
      const k = (u - peakPos) / (1 - peakPos);
      freq = fPeak * Math.pow(fEnd / fPeak, Math.pow(k, 0.85));
    }
    const vib = u > 0.25 ? 1 + vibDepth * Math.sin(2 * Math.PI * 7.2 * local) : 1;
    const f = freq * vib;

    p1 += (2 * Math.PI * f) / SAMPLE_RATE;
    p2 += (2 * Math.PI * f * 2) / SAMPLE_RATE;
    p3 += (2 * Math.PI * f * 3) / SAMPLE_RATE;
    p4 += (2 * Math.PI * f * 4) / SAMPLE_RATE;

    const attack = Math.min(1, local / 0.04);
    const release = Math.min(1, (dur - local) / 0.085);
    const env = attack * release * (0.72 + 0.28 * Math.sin(Math.PI * u));

    const openMouth = Math.sin(Math.PI * Math.min(1, u * 1.15));
    let sig =
      Math.sin(p1) * 0.52 +
      Math.sin(p2) * (0.32 * (0.4 + 0.6 * openMouth)) +
      Math.sin(p3) * (0.18 * openMouth) +
      Math.sin(p4) * (sassy ? 0.14 * openMouth : 0.05 * openMouth);

    if (sassy) sig = Math.tanh(sig * 1.45) * 0.85;
    buf[i] += sig * env * amp;
  }
}

function addRetroBellBurst(buf, start, dur, { amp = 0.24, fBase = 1568, rate = 18 } = {}) {
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(buf.length, Math.floor((start + dur) * SAMPLE_RATE));
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const strike = 0.45 + 0.55 * Math.abs(Math.sin(Math.PI * rate * local));
    const attack = Math.min(1, local / 0.015);
    const release = Math.min(1, (dur - local) / 0.04);
    const w =
      Math.sin(2 * Math.PI * fBase * local) * 0.55 +
      Math.sin(2 * Math.PI * fBase * 1.505 * local) * 0.30 +
      Math.sin(2 * Math.PI * fBase * 2.74 * local) * 0.18;
    buf[i] += w * strike * attack * release * amp;
  }
}

function addChipDrum(buf, start, type = 'kick', amp = 0.25) {
  if (type === 'kick') {
    const dur = 0.11;
    const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
    const eIdx = Math.min(buf.length, Math.floor((start + dur) * SAMPLE_RATE));
    let phase = 0;
    for (let i = sIdx; i < eIdx; i++) {
      const local = (i - sIdx) / SAMPLE_RATE;
      const f = 155 * Math.exp(-local * 26) + 46;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      const env = Math.exp(-local * 24) * Math.min(1, local / 0.003);
      buf[i] += Math.sin(phase) * env * amp;
    }
    return;
  }
  const dur = type === 'snare' ? 0.095 : 0.04;
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(buf.length, Math.floor((start + dur) * SAMPLE_RATE));
  let seed = (Math.floor(start * 1000) * 2654435761) >>> 0;
  let lastNoise = 0;
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    if (i % (type === 'snare' ? 4 : 2) === 0) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      lastNoise = (seed / 0xffffffff) * 2 - 1;
    }
    const env = Math.exp(-local * (type === 'snare' ? 28 : 65));
    const body = type === 'snare' ? Math.sin(2 * Math.PI * 190 * local) * Math.exp(-local * 38) * 0.45 : 0;
    buf[i] += (lastNoise * 0.6 + body) * env * amp;
  }
}

function addSoftPurr(buf, start, dur, amp = 0.055) {
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(buf.length, Math.floor((start + dur) * SAMPLE_RATE));
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const attack = Math.min(1, local / 0.35);
    const release = Math.min(1, (dur - local) / 0.35);
    const breath = 0.55 + 0.45 * Math.sin(2 * Math.PI * 0.45 * local);
    const rumble = Math.sin(2 * Math.PI * 26 * local) * 0.65 + Math.sin(2 * Math.PI * 52 * local) * 0.35;
    const carrier = Math.sin(2 * Math.PI * 110 * local) * 0.4 + 0.6;
    buf[i] += rumble * carrier * breath * attack * release * amp;
  }
}

function finalizePcm(floatBuf, { delaySec = 0.19, delayMix = 0.18, fadeInSec = 0.02 } = {}) {
  const n = floatBuf.length;
  const out = new Float32Array(n);
  const delaySamples = Math.floor(delaySec * SAMPLE_RATE);

  for (let i = 0; i < n; i++) {
    let v = floatBuf[i];
    if (delayMix > 0 && i >= delaySamples) {
      v += out[i - delaySamples] * delayMix;
    }
    out[i] = v;
  }

  let peak = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.abs(out[i]);
    if (a > peak) peak = a;
  }
  const scale = peak > 0.001 ? Math.min(2.6, 0.90 / peak) : 1;
  const fadeInSamples = Math.floor(fadeInSec * SAMPLE_RATE);
  const fadeOutSamples = Math.floor(0.08 * SAMPLE_RATE);
  const norm = Math.tanh(1.12);

  for (let i = 0; i < n; i++) {
    let s = Math.tanh(out[i] * scale * 1.12) / norm;
    if (i < fadeInSamples) s *= i / fadeInSamples;
    if (i > n - fadeOutSamples) s *= Math.max(0, (n - i) / fadeOutSamples);
    out[i] = Math.max(-0.98, Math.min(0.98, s));
  }
  return out;
}

function buildSunriseChip() {
  const beat = 60 / 126;
  const buf = new Float32Array(Math.floor((beat * 12 + 0.4) * SAMPLE_RATE));
  const melody = [
    [72, 0.0, 0.45], [76, 0.5, 0.45], [79, 1.0, 0.45], [84, 1.5, 0.85],
    [81, 2.5, 0.45], [79, 3.0, 0.45], [76, 3.5, 0.45],
    [74, 4.0, 0.45], [77, 4.5, 0.45], [81, 5.0, 0.45], [79, 5.5, 0.9],
    [76, 6.5, 0.45], [74, 7.0, 0.45], [72, 7.5, 0.45],
    [72, 8.0, 0.35], [76, 8.35, 0.35], [79, 8.7, 0.35], [84, 9.05, 0.7],
    [88, 9.85, 0.55], [84, 10.45, 0.9],
  ];
  for (const [m, b, l] of melody) {
    addPulseNote(buf, b * beat, l * beat, m, { amp: 0.21, duty: 0.25, vibrato: l >= 0.7 ? 0.008 : 0 });
  }
  const chords = [
    [60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62], [60, 64, 67], [60, 64, 67],
  ];
  for (let bar = 0; bar < 6; bar++) {
    const ch = chords[bar];
    addTriNote(buf, bar * 2 * beat, 1.85 * beat, ch[0] - 12, { amp: 0.24 });
    for (let step = 0; step < 8; step++) {
      const note = ch[step % 3] + (step >= 6 ? 12 : 0);
      addPulseNote(buf, (bar * 2 + step * 0.25) * beat, 0.19 * beat, note, { amp: 0.085, duty: 0.5, harmonics: 5 });
    }
  }
  addMeow(buf, 3.65 * beat, { dur: 0.32, f0: 620, fPeak: 930, fEnd: 680, amp: 0.32 });
  addMeow(buf, 10.7 * beat, { dur: 0.30, f0: 640, fPeak: 980, fEnd: 740, amp: 0.34 });
  addMeow(buf, 11.4 * beat, { dur: 0.44, f0: 660, fPeak: 1046, fEnd: 620, amp: 0.38 });
  return finalizePcm(buf, { delaySec: 0.22, delayMix: 0.18, fadeInSec: 0.05 });
}

function buildCozyMusicbox() {
  const beat = 60 / 96;
  const total = beat * 10 + 0.6;
  const buf = new Float32Array(Math.floor(total * SAMPLE_RATE));
  const notes = [
    [69, 0.0, 0.9], [72, 0.5, 0.9], [77, 1.0, 1.4],
    [76, 2.0, 0.8], [74, 2.5, 0.8], [72, 3.0, 1.4],
    [70, 4.0, 0.9], [74, 4.5, 0.9], [79, 5.0, 1.4],
    [77, 6.0, 0.8], [76, 6.5, 0.8], [72, 7.0, 1.5],
    [77, 8.0, 0.7], [81, 8.5, 1.4], [84, 9.0, 1.8],
  ];
  for (const [m, b, l] of notes) {
    addMusicBoxNote(buf, b * beat, l * beat, m, { amp: 0.24, shimmer: 0.22, decay: 2.1 });
  }
  const accomp = [
    [53, 0.0], [60, 0.5], [65, 1.0], [60, 1.5],
    [57, 2.0], [64, 2.5], [69, 3.0], [64, 3.5],
    [58, 4.0], [62, 4.5], [65, 5.0], [62, 5.5],
    [55, 6.0], [60, 6.5], [64, 7.0], [60, 7.5],
    [53, 8.0], [60, 8.5], [65, 9.0],
  ];
  for (const [m, b] of accomp) {
    addMusicBoxNote(buf, b * beat, 1.1 * beat, m, { amp: 0.12, shimmer: 0.1, decay: 2.5 });
  }
  addSoftPurr(buf, 0.3, total - 0.8, 0.05);
  addMeow(buf, 3.25 * beat, { dur: 0.46, f0: 490, fPeak: 720, fEnd: 460, amp: 0.22, vibDepth: 0.01 });
  addMeow(buf, 8.65 * beat, { dur: 0.54, f0: 510, fPeak: 770, fEnd: 470, amp: 0.26, vibDepth: 0.012 });
  return finalizePcm(buf, { delaySec: 0.28, delayMix: 0.24, fadeInSec: 0.35 });
}

function buildPixelArcade() {
  const beat = 60 / 144;
  const buf = new Float32Array(Math.floor((beat * 16 + 0.25) * SAMPLE_RATE));
  const lead = [
    [74, 0.0, 0.35], [78, 0.5, 0.35], [81, 1.0, 0.35], [86, 1.5, 0.45],
    [85, 2.0, 0.35], [81, 2.5, 0.35], [78, 3.0, 0.7],
    [79, 4.0, 0.35], [81, 4.5, 0.35], [83, 5.0, 0.35], [86, 5.5, 0.45],
    [85, 6.0, 0.35], [83, 6.5, 0.35], [81, 7.0, 0.75],
    [86, 8.0, 0.35], [86, 8.5, 0.35], [88, 9.0, 0.35], [90, 9.5, 0.5],
    [88, 10.0, 0.35], [86, 10.5, 0.35], [81, 11.0, 0.7],
    [79, 12.0, 0.35], [81, 12.5, 0.35], [85, 13.0, 0.35], [88, 13.5, 0.35],
    [86, 14.0, 1.2],
  ];
  for (const [m, b, l] of lead) {
    addPulseNote(buf, b * beat, l * beat, m, { amp: 0.22, duty: 0.125, harmonics: 8 });
  }
  const bassRoots = [50, 50, 50, 50, 55, 55, 57, 57, 50, 50, 54, 54, 55, 57, 50, 50];
  for (let b = 0; b < 16; b++) {
    const root = bassRoots[b];
    addTriNote(buf, b * beat, 0.42 * beat, root, { amp: 0.26 });
    addTriNote(buf, (b + 0.5) * beat, 0.38 * beat, root + 12, { amp: 0.20 });
  }
  for (let b = 0; b < 16; b++) {
    if (b % 2 === 0) addChipDrum(buf, b * beat, 'kick', 0.28);
    if (b % 2 === 1) addChipDrum(buf, b * beat, 'snare', 0.21);
    addChipDrum(buf, (b + 0.5) * beat, 'hat', 0.12);
  }
  addMeow(buf, 7.15 * beat, { dur: 0.26, f0: 660, fPeak: 1050, fEnd: 740, amp: 0.33 });
  addMeow(buf, 14.2 * beat, { dur: 0.25, f0: 680, fPeak: 1080, fEnd: 780, amp: 0.36 });
  addMeow(buf, 14.9 * beat, { dur: 0.38, f0: 700, fPeak: 1175, fEnd: 680, amp: 0.40 });
  return finalizePcm(buf, { delaySec: 0.16, delayMix: 0.13, fadeInSec: 0.015 });
}

function buildBossAlarm() {
  const buf = new Float32Array(Math.floor(5.6 * SAMPLE_RATE));
  addRetroBellBurst(buf, 0.08, 0.55, { amp: 0.24, fBase: 1480, rate: 19 });
  addRetroBellBurst(buf, 0.72, 0.55, { amp: 0.26, fBase: 1568, rate: 20 });
  addPulseNote(buf, 0.08, 0.16, 67, { amp: 0.18, duty: 0.5 });
  addPulseNote(buf, 0.26, 0.16, 72, { amp: 0.18, duty: 0.5 });
  addMeow(buf, 1.38, { dur: 0.42, f0: 520, fPeak: 870, fEnd: 480, amp: 0.38, sassy: true });
  addMeow(buf, 1.88, { dur: 0.32, f0: 560, fPeak: 920, fEnd: 540, amp: 0.40, sassy: true });

  addRetroBellBurst(buf, 2.40, 0.42, { amp: 0.27, fBase: 1661, rate: 22 });
  addRetroBellBurst(buf, 2.90, 0.42, { amp: 0.29, fBase: 1760, rate: 24 });
  addPulseNote(buf, 3.38, 0.14, 79, { amp: 0.21, duty: 0.25 });
  addPulseNote(buf, 3.54, 0.14, 84, { amp: 0.21, duty: 0.25 });
  addPulseNote(buf, 3.70, 0.14, 79, { amp: 0.21, duty: 0.25 });
  addPulseNote(buf, 3.86, 0.22, 86, { amp: 0.23, duty: 0.25 });

  addMeow(buf, 4.12, { dur: 0.26, f0: 580, fPeak: 940, fEnd: 600, amp: 0.40, sassy: true });
  addMeow(buf, 4.44, { dur: 0.28, f0: 610, fPeak: 1000, fEnd: 620, amp: 0.42, sassy: true });
  addMeow(buf, 4.80, { dur: 0.55, f0: 560, fPeak: 1050, fEnd: 460, amp: 0.46, sassy: true, vibDepth: 0.022 });
  return finalizePcm(buf, { delaySec: 0.14, delayMix: 0.12, fadeInSec: 0.01 });
}

function buildKyotoChime() {
  const beat = 60 / 100;
  const buf = new Float32Array(Math.floor((beat * 10 + 0.7) * SAMPLE_RATE));
  const koto = [
    [69, 0.0, 1.1], [71, 0.5, 1.0], [74, 1.0, 1.4], [78, 1.75, 1.2],
    [76, 2.5, 1.0], [74, 3.0, 1.4],
    [71, 4.0, 1.0], [74, 4.5, 1.0], [76, 5.0, 1.2], [81, 5.75, 1.4],
    [78, 6.75, 1.1], [74, 7.5, 1.6],
    [76, 8.5, 1.0], [81, 9.0, 1.8],
  ];
  for (const [m, b, l] of koto) addKotoNote(buf, b * beat, l * beat, m, { amp: 0.26 });
  for (const [m, b] of [[50, 0.0], [57, 2.0], [55, 4.0], [57, 6.0], [50, 8.0]]) {
    addKotoNote(buf, b * beat, 2.2 * beat, m, { amp: 0.18 });
  }
  for (const [m, b] of [[86, 1.05], [90, 1.3], [93, 5.8], [90, 6.05], [93, 9.15], [98, 9.45]]) {
    addMusicBoxNote(buf, b * beat, 1.3 * beat, m, { amp: 0.12, shimmer: 0.35, decay: 2.8 });
  }
  addMeow(buf, 3.2 * beat, { dur: 0.42, f0: 550, fPeak: 810, fEnd: 530, amp: 0.25 });
  addMeow(buf, 8.05 * beat, { dur: 0.48, f0: 580, fPeak: 870, fEnd: 560, amp: 0.28 });
  return finalizePcm(buf, { delaySec: 0.26, delayMix: 0.25, fadeInSec: 0.08 });
}

function buildMidnightLofi() {
  const beat = 60 / 92;
  const buf = new Float32Array(Math.floor((beat * 8 + 0.8) * SAMPLE_RATE));
  addEPianoChord(buf, 0.0 * beat, 2.1 * beat, [53, 57, 60, 64], { amp: 0.135 });
  addEPianoChord(buf, 2.0 * beat, 2.1 * beat, [52, 55, 59, 62], { amp: 0.135 });
  addEPianoChord(buf, 4.0 * beat, 2.1 * beat, [50, 53, 57, 60], { amp: 0.135 });
  addEPianoChord(buf, 6.0 * beat, 2.5 * beat, [48, 52, 55, 59, 62], { amp: 0.13 });
  const sparkles = [
    [76, 0.5, 0.9], [79, 1.0, 0.9], [76, 1.5, 0.9],
    [74, 2.5, 0.9], [76, 3.0, 1.1],
    [72, 4.5, 0.9], [74, 5.0, 0.9], [76, 5.5, 0.9],
    [79, 6.5, 1.5], [84, 7.25, 1.4],
  ];
  for (const [m, b, l] of sparkles) {
    addMusicBoxNote(buf, b * beat, l * beat, m, { amp: 0.16, shimmer: 0.15, decay: 2.4 });
  }
  for (let b = 0; b < 8; b++) {
    if (b % 2 === 0) addChipDrum(buf, b * beat, 'kick', 0.15);
    addChipDrum(buf, (b + 0.5) * beat, 'hat', 0.055);
  }
  addMeow(buf, 3.35 * beat, { dur: 0.44, f0: 460, fPeak: 680, fEnd: 440, amp: 0.26, vibDepth: 0.01 });
  addMeow(buf, 7.15 * beat, { dur: 0.52, f0: 490, fPeak: 740, fEnd: 465, amp: 0.29, vibDepth: 0.014 });
  return finalizePcm(buf, { delaySec: 0.30, delayMix: 0.26, fadeInSec: 0.18 });
}

export const SYNTH_BUILDERS = {
  alarm_01_sunrise_chip: buildSunriseChip,
  alarm_02_cozy_musicbox: buildCozyMusicbox,
  alarm_03_pixel_arcade: buildPixelArcade,
  alarm_04_boss_alarm: buildBossAlarm,
  alarm_05_kyoto_chime: buildKyotoChime,
  alarm_06_midnight_lofi: buildMidnightLofi,
};

export function synthesizeAlarmPcm(id) {
  const fn = SYNTH_BUILDERS[id] || buildSunriseChip;
  return fn();
}
