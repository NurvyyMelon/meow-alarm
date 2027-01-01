/**
 * MeowAlarm v2.0.0 — Shared True-Stereo 44.1kHz PCM Synthesizer
 * Generates identical stereo { left, right } Float32Array PCM buffers for:
 *  - 12 Pixel-Cat Alarm Ringtones (alarm_01..12)
 *  - 4 Seamless Loopable Sleep Soundscapes (sleep_01..04)
 * Runs identically in Node.js (WAV generator) and Browser (Web Audio fallback).
 */

export const SAMPLE_RATE = 44100;

function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function makeStereo(seconds) {
  const len = Math.floor(seconds * SAMPLE_RATE);
  return { left: new Float32Array(len), right: new Float32Array(len), len };
}

function panGains(pan = 0) {
  const p = Math.max(-1, Math.min(1, pan));
  const ang = ((p + 1) * Math.PI) / 4;
  return [Math.cos(ang), Math.sin(ang)];
}

function pulseWave(phase, duty = 0.25, harmonics = 7) {
  let sum = 0;
  for (let n = 1; n <= harmonics; n++) {
    sum += ((2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty)) * Math.cos(n * phase);
  }
  return sum * 1.15;
}

function sawWave(phase, harmonics = 8) {
  let sum = 0;
  for (let n = 1; n <= harmonics; n++) {
    sum += (Math.sin(n * phase) / n) * (n % 2 === 1 ? 1 : -1);
  }
  return sum * 0.62;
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

function addPulseNote(st, start, dur, midi, { amp = 0.22, duty = 0.25, vibrato = 0, pan = 0, harmonics = 7, release = 0.045 } = {}) {
  const f0 = midiToFreq(midi);
  const [gL, gR] = panGains(pan);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  let phase = 0;
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const vib = vibrato > 0 ? 1 + vibrato * Math.sin(2 * Math.PI * 5.8 * local) : 1;
    phase += (2 * Math.PI * f0 * vib) / SAMPLE_RATE;
    const v = pulseWave(phase, duty, harmonics) * envADSR(local, dur, 0.01, 0.07, 0.72, release) * amp;
    st.left[i] += v * gL;
    st.right[i] += v * gR;
  }
}

function addSawNote(st, start, dur, midi, { amp = 0.20, pan = 0, detune = 1.004, release = 0.05 } = {}) {
  const f0 = midiToFreq(midi);
  const [gL, gR] = panGains(pan);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  let p1 = 0, p2 = 0;
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    p1 += (2 * Math.PI * f0) / SAMPLE_RATE;
    p2 += (2 * Math.PI * f0 * detune) / SAMPLE_RATE;
    const env = envADSR(local, dur, 0.008, 0.08, 0.65, release);
    const v = (sawWave(p1, 7) * 0.65 + sawWave(p2, 5) * 0.45) * env * amp;
    st.left[i] += v * gL;
    st.right[i] += v * gR;
  }
}

function addTriNote(st, start, dur, midi, { amp = 0.25, pan = 0 } = {}) {
  const f0 = midiToFreq(midi);
  const [gL, gR] = panGains(pan);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  let phase = 0;
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    phase += (2 * Math.PI * f0) / SAMPLE_RATE;
    const v = triWave(phase) * envADSR(local, dur, 0.008, 0.05, 0.85, 0.04) * amp;
    st.left[i] += v * gL;
    st.right[i] += v * gR;
  }
}

function addMusicBoxNote(st, start, dur, midi, { amp = 0.25, shimmer = 0.22, decay = 2.4, pan = 0 } = {}) {
  const f0 = midiToFreq(midi);
  const [gL, gR] = panGains(pan);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const attack = Math.min(1, local / 0.006);
    const tail = Math.exp(-local * decay);
    const fadeOut = local > dur - 0.06 ? Math.max(0, (dur - local) / 0.06) : 1;
    const w =
      Math.sin(2 * Math.PI * f0 * local) +
      Math.sin(2 * Math.PI * f0 * 2.0 * local) * 0.26 * Math.exp(-local * 4.5) +
      Math.sin(2 * Math.PI * f0 * 3.01 * local) * shimmer * Math.exp(-local * 7.5) +
      Math.sin(2 * Math.PI * f0 * 5.42 * local) * 0.08 * Math.exp(-local * 18);
    const v = w * attack * tail * fadeOut * amp;
    st.left[i] += v * gL;
    st.right[i] += v * gR;
  }
}

function addMarimbaNote(st, start, dur, midi, { amp = 0.28, pan = 0 } = {}) {
  const f0 = midiToFreq(midi);
  const [gL, gR] = panGains(pan);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const attack = Math.min(1, local / 0.004);
    const env = attack * Math.exp(-local * 5.2);
    const knock = Math.sin(2 * Math.PI * f0 * 4.0 * local) * 0.28 * Math.exp(-local * 26);
    const body = Math.sin(2 * Math.PI * f0 * local) * 0.85 + Math.sin(2 * Math.PI * f0 * 2 * local) * 0.14 * Math.exp(-local * 9);
    const v = (body + knock) * env * amp;
    st.left[i] += v * gL;
    st.right[i] += v * gR;
  }
}

function addPianoNote(st, start, dur, midi, { amp = 0.22, pan = 0, decay = 2.0 } = {}) {
  const f0 = midiToFreq(midi);
  const [gL, gR] = panGains(pan);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const attack = Math.min(1, local / 0.008);
    const env = attack * Math.exp(-local * decay) * (local > dur - 0.08 ? Math.max(0, (dur - local) / 0.08) : 1);
    const sig =
      Math.sin(2 * Math.PI * f0 * local) * 0.62 +
      Math.sin(2 * Math.PI * f0 * 2 * local) * 0.28 * Math.exp(-local * 3.2) +
      Math.sin(2 * Math.PI * f0 * 3 * local) * 0.14 * Math.exp(-local * 6.5) +
      Math.sin(2 * Math.PI * f0 * 4 * local) * 0.07 * Math.exp(-local * 11);
    const v = sig * env * amp;
    st.left[i] += v * gL;
    st.right[i] += v * gR;
  }
}

function addKotoNote(st, start, dur, midi, { amp = 0.26, pan = 0 } = {}) {
  const f0 = midiToFreq(midi);
  const [gL, gR] = panGains(pan);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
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
    const v = sig * attack * decay * fadeOut * amp;
    st.left[i] += v * gL;
    st.right[i] += v * gR;
  }
}

function addEPianoChord(st, start, dur, midis, { amp = 0.125, spread = 0.45 } = {}) {
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  midis.forEach((midi, idx) => {
    const pan = midis.length > 1 ? -spread + (2 * spread * idx) / (midis.length - 1) : 0;
    const [gL, gR] = panGains(pan);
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
      const v = (s1 * 0.72 + s2 * 0.35 + tine) * attack * decay * fadeOut * trem * amp;
      st.left[i] += v * gL;
      st.right[i] += v * gR;
    }
  });
}

function addMeow(st, start, {
  dur = 0.42, f0 = 560, fPeak = 880, fEnd = 520, amp = 0.34,
  peakPos = 0.34, sassy = false, vibDepth = 0.015, pan = 0,
} = {}) {
  const [gL, gR] = panGains(pan);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  let p1 = 0, p2 = 0, p3 = 0, p4 = 0;

  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const u = local / dur;
    let freq;
    if (u < peakPos) {
      freq = f0 * Math.pow(fPeak / f0, Math.sin(((u / peakPos) * Math.PI) / 2));
    } else {
      freq = fPeak * Math.pow(fEnd / fPeak, Math.pow((u - peakPos) / (1 - peakPos), 0.85));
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
    const open = Math.sin(Math.PI * Math.min(1, u * 1.15));
    let sig =
      Math.sin(p1) * 0.52 +
      Math.sin(p2) * (0.32 * (0.4 + 0.6 * open)) +
      Math.sin(p3) * (0.18 * open) +
      Math.sin(p4) * (sassy ? 0.14 * open : 0.05 * open);
    if (sassy) sig = Math.tanh(sig * 1.45) * 0.85;
    const v = sig * env * amp;
    st.left[i] += v * gL;
    st.right[i] += v * gR;
  }
}

function addRetroBellBurst(st, start, dur, { amp = 0.24, fBase = 1568, rate = 18, pan = 0 } = {}) {
  const [gL, gR] = panGains(pan);
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const strike = 0.45 + 0.55 * Math.abs(Math.sin(Math.PI * rate * local));
    const attack = Math.min(1, local / 0.015);
    const release = Math.min(1, (dur - local) / 0.04);
    const w =
      Math.sin(2 * Math.PI * fBase * local) * 0.55 +
      Math.sin(2 * Math.PI * fBase * 1.505 * local) * 0.30 +
      Math.sin(2 * Math.PI * fBase * 2.74 * local) * 0.18;
    const v = w * strike * attack * release * amp;
    st.left[i] += v * gL;
    st.right[i] += v * gR;
  }
}

function addChipDrum(st, start, type = 'kick', amp = 0.25, pan = 0) {
  const [gL, gR] = panGains(pan);
  if (type === 'kick') {
    const dur = 0.11;
    const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
    const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
    let phase = 0;
    for (let i = sIdx; i < eIdx; i++) {
      const local = (i - sIdx) / SAMPLE_RATE;
      const f = 155 * Math.exp(-local * 26) + 46;
      phase += (2 * Math.PI * f) / SAMPLE_RATE;
      const v = Math.sin(phase) * Math.exp(-local * 24) * Math.min(1, local / 0.003) * amp;
      st.left[i] += v * gL;
      st.right[i] += v * gR;
    }
    return;
  }
  const dur = type === 'snare' ? 0.095 : 0.045;
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  let seed = (Math.floor(start * 1000) * 2654435761) >>> 0;
  let lastNoise = 0;
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    if (i % (type === 'snare' ? 4 : 2) === 0) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      lastNoise = (seed / 0xffffffff) * 2 - 1;
    }
    const env = Math.exp(-local * (type === 'snare' ? 28 : 60));
    const body = type === 'snare' ? Math.sin(2 * Math.PI * 190 * local) * Math.exp(-local * 38) * 0.45 : 0;
    const v = (lastNoise * 0.6 + body) * env * amp;
    st.left[i] += v * gL;
    st.right[i] += v * gR;
  }
}

function addSoftPurr(st, start, dur, amp = 0.07) {
  const sIdx = Math.max(0, Math.floor(start * SAMPLE_RATE));
  const eIdx = Math.min(st.len, Math.floor((start + dur) * SAMPLE_RATE));
  for (let i = sIdx; i < eIdx; i++) {
    const local = (i - sIdx) / SAMPLE_RATE;
    const attack = Math.min(1, local / 0.35);
    const release = Math.min(1, (dur - local) / 0.35);
    const breathL = 0.55 + 0.45 * Math.sin(2 * Math.PI * 0.42 * local);
    const breathR = 0.55 + 0.45 * Math.sin(2 * Math.PI * 0.42 * local + 0.18);
    const rumble = Math.sin(2 * Math.PI * 25.5 * local) * 0.62 + Math.sin(2 * Math.PI * 51 * local) * 0.38;
    const carrier = Math.sin(2 * Math.PI * 108 * local) * 0.38 + 0.62;
    st.left[i] += rumble * carrier * breathL * attack * release * amp;
    st.right[i] += rumble * carrier * breathR * attack * release * amp;
  }
}

// Ping-pong stereo delay + gentle soft limiter
function finalizeStereo(st, { delayL = 0.19, delayR = 0.25, delayMix = 0.19, fadeInSec = 0.025, seamlessLoop = false } = {}) {
  const n = st.len;
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  const dL = Math.floor(delayL * SAMPLE_RATE);
  const dR = Math.floor(delayR * SAMPLE_RATE);

  for (let i = 0; i < n; i++) {
    let l = st.left[i];
    let r = st.right[i];
    if (delayMix > 0) {
      if (i >= dL) l += outR[i - dL] * delayMix;
      if (i >= dR) r += outL[i - dR] * delayMix;
    }
    outL[i] = l;
    outR[i] = r;
  }

  // Optional smooth crossfade tail -> head for seamless sleep loops
  if (seamlessLoop) {
    const xf = Math.min(Math.floor(0.28 * SAMPLE_RATE), Math.floor(n / 6));
    for (let i = 0; i < xf; i++) {
      const t = i / xf;
      const wIn = Math.sin((t * Math.PI) / 2);
      const wOut = Math.cos((t * Math.PI) / 2);
      outL[i] = outL[i] * wIn + outL[n - xf + i] * wOut;
      outR[i] = outR[i] * wIn + outR[n - xf + i] * wOut;
    }
    const trim = n - xf;
    const tL = outL.subarray(0, trim);
    const tR = outR.subarray(0, trim);
    return normalizeStereo(tL, tR, 0.005, 0.005);
  }

  return normalizeStereo(outL, outR, fadeInSec, 0.08, !seamlessLoop);
}

function normalizeStereo(outL, outR, fadeInSec, fadeOutSec, loudAlarmMaster = false) {
  const n = outL.length;
  let peak = 0;
  let sumSq = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(Math.abs(outL[i]), Math.abs(outR[i]));
    if (a > peak) peak = a;
    sumSq += (outL[i] * outL[i] + outR[i] * outR[i]) * 0.5;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, n));
  const fIn = Math.floor(fadeInSec * SAMPLE_RATE);
  const fOut = Math.floor(fadeOutSec * SAMPLE_RATE);
  const resL = new Float32Array(n);
  const resR = new Float32Array(n);

  if (loudAlarmMaster) {
    // Ringtone Loudness Maximizer: sweet-spot phone-speaker loudness (~ -7 dBFS RMS, crystal clear 0 distortion)
    const targetRms = 0.30;
    const baseGain = rms > 0.001 ? Math.min(4.2, targetRms / rms) : 1.0;
    const drive = 1.60;
    const norm = Math.tanh(drive);
    let prevL = 0, prevR = 0;

    for (let i = 0; i < n; i++) {
      // Gentle presence emphasis (+2dB upper-mid clarity for phone speakers)
      const hpL = outL[i] - prevL;
      const hpR = outR[i] - prevR;
      prevL = outL[i];
      prevR = outR[i];
      let l = (outL[i] + hpL * 0.14) * baseGain;
      let r = (outR[i] + hpR * 0.14) * baseGain;

      // Soft-knee brickwall loudness maximizer
      l = (Math.tanh(l * drive) / norm) * 0.96;
      r = (Math.tanh(r * drive) / norm) * 0.96;
      if (fIn > 0 && i < fIn) { const k = i / fIn; l *= k; r *= k; }
      if (fOut > 0 && i > n - fOut) { const k = Math.max(0, (n - i) / fOut); l *= k; r *= k; }
      resL[i] = Math.max(-0.985, Math.min(0.985, l));
      resR[i] = Math.max(-0.985, Math.min(0.985, r));
    }
    return { left: resL, right: resR };
  }

  // Smooth warm mastering for sleep soundscapes
  const scale = peak > 0.001 ? Math.min(3.2, 0.94 / peak) : 1;
  const norm = Math.tanh(1.25);
  for (let i = 0; i < n; i++) {
    let l = (Math.tanh(outL[i] * scale * 1.25) / norm) * 0.95;
    let r = (Math.tanh(outR[i] * scale * 1.25) / norm) * 0.95;
    if (fIn > 0 && i < fIn) { const k = i / fIn; l *= k; r *= k; }
    if (fOut > 0 && i > n - fOut) { const k = Math.max(0, (n - i) / fOut); l *= k; r *= k; }
    resL[i] = Math.max(-0.98, Math.min(0.98, l));
    resR[i] = Math.max(-0.98, Math.min(0.98, r));
  }
  return { left: resL, right: resR };
}

/* =========================================================================
 * 12 STEREO HD PIXEL-CAT ALARM RINGTONES
 * ========================================================================= */

function build01SunriseChip() {
  const beat = 60 / 128;
  const st = makeStereo(beat * 12 + 0.2);
  const mel = [
    [72,0,0.45],[76,0.5,0.45],[79,1,0.45],[84,1.5,0.85],[81,2.5,0.45],[79,3,0.45],[76,3.5,0.45],
    [74,4,0.45],[77,4.5,0.45],[81,5,0.45],[79,5.5,0.9],[76,6.5,0.45],[74,7,0.45],[72,7.5,0.45],
    [72,8,0.35],[76,8.35,0.35],[79,8.7,0.35],[84,9.05,0.7],[88,9.85,0.55],[84,10.45,0.9],
  ];
  for (const [m, b, l] of mel) addPulseNote(st, b * beat, l * beat, m, { amp: 0.21, duty: 0.25, pan: -0.22, vibrato: l >= 0.7 ? 0.008 : 0 });
  const chords = [[60,64,67],[57,60,64],[53,57,60],[55,59,62],[60,64,67],[60,64,67]];
  for (let bar = 0; bar < 6; bar++) {
    const ch = chords[bar];
    addTriNote(st, bar * 2 * beat, 1.85 * beat, ch[0] - 12, { amp: 0.24, pan: 0 });
    for (let step = 0; step < 8; step++) {
      addPulseNote(st, (bar * 2 + step * 0.25) * beat, 0.19 * beat, ch[step % 3] + (step >= 6 ? 12 : 0), { amp: 0.085, duty: 0.5, pan: 0.38, harmonics: 5 });
    }
  }
  addMeow(st, 3.65 * beat, { dur: 0.32, f0: 620, fPeak: 930, fEnd: 680, amp: 0.33, pan: -0.3 });
  addMeow(st, 10.65 * beat, { dur: 0.30, f0: 640, fPeak: 980, fEnd: 740, amp: 0.35, pan: 0.3 });
  addMeow(st, 11.25 * beat, { dur: 0.44, f0: 660, fPeak: 1046, fEnd: 620, amp: 0.38, pan: 0 });
  return finalizeStereo(st, { delayL: 0.20, delayR: 0.27, delayMix: 0.20, fadeInSec: 0.04 });
}

function build02CozyMusicbox() {
  const beat = 60 / 100;
  const total = beat * 9.5 + 0.4;
  const st = makeStereo(total);
  const notes = [
    [69,0,0.9],[72,0.5,0.9],[77,1,1.4],[76,2,0.8],[74,2.5,0.8],[72,3,1.4],
    [70,4,0.9],[74,4.5,0.9],[79,5,1.4],[77,6,0.8],[76,6.5,0.8],[72,7,1.4],
    [77,8,0.7],[81,8.5,1.2],[84,9,1.2],
  ];
  notes.forEach(([m, b, l], idx) => addMusicBoxNote(st, b * beat, l * beat, m, { amp: 0.24, pan: idx % 2 === 0 ? -0.32 : 0.32, decay: 2.1 }));
  [[53,0],[60,0.5],[65,1],[60,1.5],[57,2],[64,2.5],[69,3],[64,3.5],[58,4],[62,4.5],[65,5],[62,5.5],[55,6],[60,6.5],[64,7],[60,7.5],[53,8],[60,8.5]].forEach(([m, b]) => {
    addMusicBoxNote(st, b * beat, 1.1 * beat, m, { amp: 0.12, shimmer: 0.1, decay: 2.5, pan: 0 });
  });
  addSoftPurr(st, 0.2, total - 0.5, 0.055);
  addMeow(st, 3.2 * beat, { dur: 0.45, f0: 490, fPeak: 720, fEnd: 460, amp: 0.23, pan: -0.2 });
  addMeow(st, 8.3 * beat, { dur: 0.52, f0: 510, fPeak: 770, fEnd: 470, amp: 0.27, pan: 0.2 });
  return finalizeStereo(st, { delayL: 0.26, delayR: 0.34, delayMix: 0.24, fadeInSec: 0.30 });
}

function build03PixelArcade() {
  const beat = 60 / 150;
  const st = makeStereo(beat * 15 + 0.2);
  const lead = [
    [74,0,0.35],[78,0.5,0.35],[81,1,0.35],[86,1.5,0.45],[85,2,0.35],[81,2.5,0.35],[78,3,0.7],
    [79,4,0.35],[81,4.5,0.35],[83,5,0.35],[86,5.5,0.45],[85,6,0.35],[83,6.5,0.35],[81,7,0.75],
    [86,8,0.35],[86,8.5,0.35],[88,9,0.35],[90,9.5,0.5],[88,10,0.35],[86,10.5,0.35],[81,11,0.7],
    [79,12,0.35],[81,12.5,0.35],[85,13,0.35],[88,13.5,0.35],[86,14,1.0],
  ];
  for (const [m, b, l] of lead) addPulseNote(st, b * beat, l * beat, m, { amp: 0.22, duty: 0.125, pan: -0.18, harmonics: 8 });
  const roots = [50,50,50,50,55,55,57,57,50,50,54,54,55,57,50];
  for (let b = 0; b < 15; b++) {
    addTriNote(st, b * beat, 0.42 * beat, roots[b], { amp: 0.26 });
    addTriNote(st, (b + 0.5) * beat, 0.38 * beat, roots[b] + 12, { amp: 0.20, pan: 0.25 });
    if (b % 2 === 0) addChipDrum(st, b * beat, 'kick', 0.28, 0);
    if (b % 2 === 1) addChipDrum(st, b * beat, 'snare', 0.22, -0.2);
    addChipDrum(st, (b + 0.5) * beat, 'hat', 0.13, 0.45);
  }
  addMeow(st, 7.1 * beat, { dur: 0.26, f0: 660, fPeak: 1050, fEnd: 740, amp: 0.34, pan: 0.35 });
  addMeow(st, 13.8 * beat, { dur: 0.24, f0: 680, fPeak: 1080, fEnd: 780, amp: 0.36, pan: -0.35 });
  addMeow(st, 14.35 * beat, { dur: 0.36, f0: 700, fPeak: 1175, fEnd: 680, amp: 0.40, pan: 0 });
  return finalizeStereo(st, { delayL: 0.15, delayR: 0.21, delayMix: 0.14, fadeInSec: 0.015 });
}

function build04BossAlarm() {
  const st = makeStereo(5.45);
  addRetroBellBurst(st, 0.08, 0.52, { amp: 0.25, fBase: 1480, rate: 19, pan: -0.55 });
  addRetroBellBurst(st, 0.68, 0.52, { amp: 0.27, fBase: 1568, rate: 20, pan: 0.55 });
  addPulseNote(st, 0.08, 0.16, 67, { amp: 0.18, duty: 0.5 });
  addPulseNote(st, 0.26, 0.16, 72, { amp: 0.18, duty: 0.5 });
  addMeow(st, 1.32, { dur: 0.40, f0: 520, fPeak: 870, fEnd: 480, amp: 0.38, sassy: true, pan: -0.25 });
  addMeow(st, 1.80, { dur: 0.30, f0: 560, fPeak: 920, fEnd: 540, amp: 0.40, sassy: true, pan: 0.25 });

  addRetroBellBurst(st, 2.30, 0.40, { amp: 0.28, fBase: 1661, rate: 22, pan: -0.6 });
  addRetroBellBurst(st, 2.78, 0.40, { amp: 0.30, fBase: 1760, rate: 24, pan: 0.6 });
  [[79,3.26],[84,3.42],[79,3.58],[86,3.74]].forEach(([m, t]) => addPulseNote(st, t, 0.16, m, { amp: 0.22, duty: 0.25 }));

  addMeow(st, 4.00, { dur: 0.25, f0: 580, fPeak: 940, fEnd: 600, amp: 0.41, sassy: true, pan: -0.35 });
  addMeow(st, 4.30, { dur: 0.27, f0: 610, fPeak: 1000, fEnd: 620, amp: 0.43, sassy: true, pan: 0.35 });
  addMeow(st, 4.65, { dur: 0.55, f0: 560, fPeak: 1050, fEnd: 460, amp: 0.46, sassy: true, vibDepth: 0.022, pan: 0 });
  return finalizeStereo(st, { delayL: 0.13, delayR: 0.18, delayMix: 0.13, fadeInSec: 0.01 });
}

function build05KyotoChime() {
  const beat = 60 / 106;
  const st = makeStereo(beat * 10 + 0.4);
  const koto = [
    [69,0,1.1],[71,0.5,1.0],[74,1,1.4],[78,1.75,1.2],[76,2.5,1.0],[74,3,1.4],
    [71,4,1.0],[74,4.5,1.0],[76,5,1.2],[81,5.75,1.4],[78,6.75,1.1],[74,7.5,1.4],[76,8.5,1.0],[81,9,1.4],
  ];
  koto.forEach(([m, b, l], i) => addKotoNote(st, b * beat, l * beat, m, { amp: 0.26, pan: i % 2 === 0 ? -0.28 : 0.28 }));
  [[50,0],[57,2],[55,4],[57,6],[50,8]].forEach(([m, b]) => addKotoNote(st, b * beat, 2.1 * beat, m, { amp: 0.18, pan: 0 }));
  [[86,1.05,-0.6],[90,1.3,0.6],[93,5.8,-0.5],[90,6.05,0.5],[93,9.1,-0.6],[98,9.35,0.6]].forEach(([m, b, p]) => {
    addMusicBoxNote(st, b * beat, 1.2 * beat, m, { amp: 0.12, shimmer: 0.35, decay: 2.8, pan: p });
  });
  addMeow(st, 3.2 * beat, { dur: 0.42, f0: 550, fPeak: 810, fEnd: 530, amp: 0.26, pan: -0.2 });
  addMeow(st, 8.0 * beat, { dur: 0.48, f0: 580, fPeak: 870, fEnd: 560, amp: 0.29, pan: 0.2 });
  return finalizeStereo(st, { delayL: 0.24, delayR: 0.31, delayMix: 0.25, fadeInSec: 0.08 });
}

function build06MidnightLofi() {
  const beat = 60 / 95;
  const st = makeStereo(beat * 8 + 0.65);
  addEPianoChord(st, 0 * beat, 2.1 * beat, [53, 57, 60, 64], { amp: 0.135, spread: 0.55 });
  addEPianoChord(st, 2 * beat, 2.1 * beat, [52, 55, 59, 62], { amp: 0.135, spread: 0.55 });
  addEPianoChord(st, 4 * beat, 2.1 * beat, [50, 53, 57, 60], { amp: 0.135, spread: 0.55 });
  addEPianoChord(st, 6 * beat, 2.4 * beat, [48, 52, 55, 59, 62], { amp: 0.13, spread: 0.6 });
  [[76,0.5,-0.35],[79,1.0,0.35],[76,1.5,-0.25],[74,2.5,0.35],[76,3.0,-0.3],[72,4.5,0.25],[74,5.0,-0.35],[76,5.5,0.35],[79,6.5,0],[84,7.2,0.4]].forEach(([m, b, p]) => {
    addMusicBoxNote(st, b * beat, 0.95 * beat, m, { amp: 0.16, shimmer: 0.15, decay: 2.4, pan: p });
  });
  for (let b = 0; b < 8; b++) {
    if (b % 2 === 0) addChipDrum(st, b * beat, 'kick', 0.16, 0);
    addChipDrum(st, (b + 0.5) * beat, 'hat', 0.06, b % 2 === 0 ? -0.35 : 0.35);
  }
  addMeow(st, 3.3 * beat, { dur: 0.44, f0: 460, fPeak: 680, fEnd: 440, amp: 0.27, pan: -0.2 });
  addMeow(st, 7.05 * beat, { dur: 0.52, f0: 490, fPeak: 740, fEnd: 465, amp: 0.30, pan: 0.2 });
  return finalizeStereo(st, { delayL: 0.27, delayR: 0.34, delayMix: 0.26, fadeInSec: 0.15 });
}

// 07. Dungeon Boss 8-Bit — Epic RPG minor battle fanfare + heroic meow!
function build07DungeonBoss() {
  const beat = 60 / 156;
  const st = makeStereo(beat * 15 + 0.15);
  // E minor heroic RPG riff
  const lead = [
    [64,0,0.4],[67,0.5,0.4],[71,1.0,0.4],[76,1.5,0.8],[74,2.5,0.4],[71,3.0,0.4],[69,3.5,0.4],
    [71,4.0,0.7],[67,4.8,0.35],[69,5.2,0.35],[71,5.6,0.4],[76,6.0,0.8],[79,7.0,0.8],
    [78,8.0,0.4],[76,8.5,0.4],[74,9.0,0.4],[76,9.5,0.4],[79,10.0,0.7],[83,10.8,0.9],
    [81,12.0,0.35],[79,12.4,0.35],[78,12.8,0.35],[76,13.2,0.4],[83,13.7,1.1],
  ];
  for (const [m, b, l] of lead) addPulseNote(st, b * beat, l * beat, m, { amp: 0.22, duty: 0.125, pan: -0.25, harmonics: 9 });
  // Fast power-chord arps on right channel
  const arpChords = [[52,55,59],[50,54,57],[48,52,55],[47,51,54]];
  for (let bar = 0; bar < 4; bar++) {
    const ch = arpChords[bar];
    for (let s = 0; s < 14; s++) {
      const t = (bar * 3.75 + s * 0.25) * beat;
      if (t >= st.len / SAMPLE_RATE - 0.15) break;
      addPulseNote(st, t, 0.18 * beat, ch[s % 3] + 12, { amp: 0.095, duty: 0.25, pan: 0.45, harmonics: 6 });
    }
  }
  const bass = [40,40,40,40,38,38,38,38,36,36,36,36,35,35,40];
  for (let b = 0; b < 15; b++) {
    addTriNote(st, b * beat, 0.45 * beat, bass[b], { amp: 0.28 });
    addTriNote(st, (b + 0.5) * beat, 0.4 * beat, bass[b] + 12, { amp: 0.20 });
    addChipDrum(st, b * beat, b % 2 === 0 ? 'kick' : 'snare', 0.28, b % 2 === 0 ? 0 : -0.2);
    addChipDrum(st, (b + 0.5) * beat, 'hat', 0.13, 0.4);
  }
  addMeow(st, 7.2 * beat, { dur: 0.30, f0: 590, fPeak: 960, fEnd: 640, amp: 0.36, sassy: true, pan: 0.2 });
  addMeow(st, 13.8 * beat, { dur: 0.44, f0: 620, fPeak: 1100, fEnd: 660, amp: 0.42, sassy: true, pan: 0 });
  return finalizeStereo(st, { delayL: 0.14, delayR: 0.20, delayMix: 0.15, fadeInSec: 0.015 });
}

// 08. Pantai Tropis Kucing — Bright marimba/kalimba island vibes + sunny meow
function build08TropicalBeach() {
  const beat = 60 / 122;
  const st = makeStereo(beat * 11.5 + 0.2);
  // G major island marimba melody
  const mel = [
    [79,0,0.45],[83,0.5,0.45],[86,1.0,0.45],[83,1.5,0.45],[81,2.0,0.6],[79,2.75,0.5],
    [76,3.5,0.45],[79,4.0,0.45],[83,4.5,0.45],[81,5.0,0.75],[79,6.0,0.45],[74,6.5,0.45],
    [79,7.0,0.45],[83,7.5,0.45],[86,8.0,0.5],[88,8.5,0.5],[91,9.0,0.8],[86,10.0,0.8],
  ];
  mel.forEach(([m, b, l], i) => addMarimbaNote(st, b * beat, l * beat, m, { amp: 0.28, pan: i % 2 === 0 ? -0.32 : 0.32 }));
  // Island bass + upbeat shaker
  const bass = [55,55,52,52,48,48,50,50,55,55,50];
  for (let b = 0; b < 11; b++) {
    addTriNote(st, b * beat, 0.7 * beat, bass[b], { amp: 0.24 });
    addMarimbaNote(st, (b + 0.5) * beat, 0.35 * beat, bass[b] + 19, { amp: 0.12, pan: b % 2 === 0 ? 0.5 : -0.5 });
    addChipDrum(st, (b + 0.25) * beat, 'hat', 0.075, -0.45);
    addChipDrum(st, (b + 0.75) * beat, 'hat', 0.075, 0.45);
  }
  addMeow(st, 5.4 * beat, { dur: 0.36, f0: 600, fPeak: 920, fEnd: 650, amp: 0.30, pan: -0.25 });
  addMeow(st, 10.2 * beat, { dur: 0.46, f0: 630, fPeak: 990, fEnd: 610, amp: 0.35, pan: 0.2 });
  return finalizeStereo(st, { delayL: 0.22, delayR: 0.29, delayMix: 0.22, fadeInSec: 0.06 });
}

// 09. Kafe Jazz Pagi — Swing jazz chords + walking bass + brushed ride + smooth meow
function build09JazzCafe() {
  const beat = 60 / 112;
  const st = makeStereo(beat * 10.5 + 0.3);
  // ii-V-I-VI jazz progression in C major (Dm9 -> G13 -> Cmaj9 -> A7b9)
  addEPianoChord(st, 0 * beat, 2.5 * beat, [50, 53, 57, 60, 64], { amp: 0.12, spread: 0.5 });
  addEPianoChord(st, 2.66 * beat, 2.5 * beat, [55, 59, 62, 65, 69], { amp: 0.12, spread: 0.5 });
  addEPianoChord(st, 5.33 * beat, 2.6 * beat, [48, 52, 55, 59, 62], { amp: 0.12, spread: 0.55 });
  addEPianoChord(st, 8.0 * beat, 2.4 * beat, [57, 61, 64, 67, 72], { amp: 0.12, spread: 0.55 });

  // Walking bass line
  const walk = [38, 41, 45, 43, 47, 50, 48, 52, 55, 57];
  walk.forEach((m, b) => addTriNote(st, b * beat, 0.85 * beat, m, { amp: 0.25, pan: -0.1 }));

  // Swing lead piano licks
  const licks = [
    [76,0.33,0.5],[79,1.0,0.45],[81,1.66,0.6],[79,2.33,0.4],
    [77,3.0,0.5],[74,3.66,0.45],[72,4.33,0.6],[74,5.0,0.4],
    [76,5.66,0.65],[79,6.66,0.5],[83,7.33,0.8],[84,8.66,1.1],
  ];
  for (const [m, b, l] of licks) addPianoNote(st, b * beat, l * beat, m, { amp: 0.20, pan: 0.25, decay: 2.2 });

  // Brushed jazz swing hats
  for (let b = 0; b < 10; b++) {
    addChipDrum(st, b * beat, 'hat', 0.08, 0.42);
    if (b % 2 === 1) addChipDrum(st, (b + 0.66) * beat, 'hat', 0.06, 0.32);
  }
  addMeow(st, 4.5 * beat, { dur: 0.42, f0: 500, fPeak: 750, fEnd: 480, amp: 0.26, pan: -0.25 });
  addMeow(st, 9.2 * beat, { dur: 0.48, f0: 520, fPeak: 790, fEnd: 500, amp: 0.29, pan: 0.15 });
  return finalizeStereo(st, { delayL: 0.24, delayR: 0.31, delayMix: 0.22, fadeInSec: 0.08 });
}

// 10. Sakura Piano Waltz — Expressive 3/4 piano waltz + sparkling bells + sweet meow
function build10SakuraWaltz() {
  const beat = 60 / 126;
  const st = makeStereo(beat * 12 + 0.3);
  // 4 bars of 3/4 in A major
  const bassRoots = [45, 50, 52, 45]; // A, D, E, A
  const chords = [[57,61,64],[57,62,66],[59,64,68],[57,61,64]];
  for (let bar = 0; bar < 4; bar++) {
    const b0 = bar * 3;
    addPianoNote(st, b0 * beat, 1.4 * beat, bassRoots[bar], { amp: 0.22, pan: -0.35, decay: 1.8 });
    for (const c of chords[bar]) {
      addPianoNote(st, (b0 + 1) * beat, 0.85 * beat, c, { amp: 0.11, pan: -0.15, decay: 2.8 });
      addPianoNote(st, (b0 + 2) * beat, 0.85 * beat, c, { amp: 0.10, pan: -0.15, decay: 2.8 });
    }
  }
  const mel = [
    [76,0,1.4],[73,1.5,0.6],[76,2.2,0.8],
    [78,3,1.4],[76,4.5,0.7],[74,5.2,0.8],
    [76,6,1.2],[80,7.2,0.9],[83,8.1,0.9],
    [81,9,1.8],[85,10.8,1.2],
  ];
  for (const [m, b, l] of mel) {
    addPianoNote(st, b * beat, l * beat, m, { amp: 0.24, pan: 0.22, decay: 1.6 });
    addMusicBoxNote(st, b * beat, l * beat, m + 12, { amp: 0.08, shimmer: 0.25, pan: 0.45, decay: 3.0 });
  }
  addMeow(st, 5.1 * beat, { dur: 0.44, f0: 570, fPeak: 850, fEnd: 560, amp: 0.26, pan: -0.2 });
  addMeow(st, 10.6 * beat, { dur: 0.50, f0: 600, fPeak: 920, fEnd: 590, amp: 0.30, pan: 0.2 });
  return finalizeStereo(st, { delayL: 0.25, delayR: 0.33, delayMix: 0.25, fadeInSec: 0.12 });
}

// 11. Hyper Cyber Meow — Synthwave 80s punchy saw bass + neon arps + futuristic meow
function build11CyberMeow() {
  const beat = 60 / 132;
  const st = makeStereo(beat * 12 + 0.3);
  // Driving 16th-note synthwave bass (A -> F -> C -> G)
  const bassBars = [45, 41, 48, 43];
  for (let bar = 0; bar < 4; bar++) {
    for (let s = 0; s < 12; s++) {
      const t = (bar * 3 + s * 0.25) * beat;
      addSawNote(st, t, 0.21 * beat, bassBars[bar] + (s % 4 === 2 ? 12 : 0), { amp: 0.18, pan: 0 });
    }
  }
  // Neon lead synth
  const lead = [
    [69,0,0.6],[72,0.75,0.6],[76,1.5,0.75],[79,2.25,0.6],
    [77,3.0,0.6],[76,3.75,0.6],[72,4.5,1.2],
    [76,6.0,0.6],[79,6.75,0.6],[84,7.5,0.9],[83,8.5,0.45],
    [79,9.0,0.6],[81,9.75,0.6],[84,10.5,1.3],
  ];
  lead.forEach(([m, b, l], i) => addSawNote(st, b * beat, l * beat, m, { amp: 0.18, pan: i % 2 === 0 ? -0.38 : 0.38 }));
  for (let b = 0; b < 12; b++) {
    addChipDrum(st, b * beat, b % 2 === 0 ? 'kick' : 'snare', 0.28, 0);
    addChipDrum(st, (b + 0.5) * beat, 'hat', 0.11, b % 2 === 0 ? -0.5 : 0.5);
  }
  addMeow(st, 5.2 * beat, { dur: 0.32, f0: 660, fPeak: 1120, fEnd: 740, amp: 0.33, pan: -0.4 });
  addMeow(st, 10.7 * beat, { dur: 0.44, f0: 700, fPeak: 1220, fEnd: 680, amp: 0.38, pan: 0.35 });
  return finalizeStereo(st, { delayL: 0.17, delayR: 0.23, delayMix: 0.22, fadeInSec: 0.02 });
}

// 12. Pasukan Kucing Subuh — 4-cat stereo chorus + bright morning bells!
function build12CatChoir() {
  const st = makeStereo(5.8);
  // Cheerful morning bell intro
  [[72,0.05,-0.5],[76,0.22,0.5],[79,0.39,-0.4],[84,0.56,0.4],[88,0.75,0]].forEach(([m, t, p]) => {
    addMusicBoxNote(st, t, 0.7, m, { amp: 0.24, shimmer: 0.3, pan: p, decay: 2.2 });
  });
  // Cat 1 (Kitten, far left)
  addMeow(st, 1.05, { dur: 0.32, f0: 700, fPeak: 1120, fEnd: 760, amp: 0.32, pan: -0.75 });
  // Cat 2 (Soft, mid-right)
  addMeow(st, 1.45, { dur: 0.40, f0: 540, fPeak: 820, fEnd: 520, amp: 0.33, pan: 0.65 });
  // Cat 3 (Cheerful, mid-left)
  addMeow(st, 1.95, { dur: 0.36, f0: 600, fPeak: 960, fEnd: 640, amp: 0.35, pan: -0.35 });
  // Bell interlude
  addRetroBellBurst(st, 2.42, 0.38, { amp: 0.22, fBase: 1568, rate: 18, pan: 0 });
  [[76,2.85,-0.4],[79,3.02,0.4],[84,3.19,0]].forEach(([m, t, p]) => addPulseNote(st, t, 0.22, m, { amp: 0.16, duty: 0.25, pan: p }));
  // Cat 4 (Boss Cat, center)
  addMeow(st, 3.45, { dur: 0.42, f0: 470, fPeak: 820, fEnd: 440, amp: 0.38, sassy: true, pan: 0 });
  // GRAND 4-CAT HARMONY CHORUS!
  addMeow(st, 4.10, { dur: 0.55, f0: 523, fPeak: 784, fEnd: 523, amp: 0.28, pan: -0.7 });
  addMeow(st, 4.14, { dur: 0.55, f0: 659, fPeak: 988, fEnd: 659, amp: 0.28, pan: 0.7 });
  addMeow(st, 4.18, { dur: 0.60, f0: 784, fPeak: 1175, fEnd: 784, amp: 0.26, pan: 0 });
  // Final happy ding
  addMusicBoxNote(st, 4.88, 0.85, 84, { amp: 0.24, pan: -0.3, decay: 2.0 });
  addMusicBoxNote(st, 4.98, 0.85, 88, { amp: 0.24, pan: 0.3, decay: 2.0 });
  return finalizeStereo(st, { delayL: 0.18, delayR: 0.25, delayMix: 0.19, fadeInSec: 0.02 });
}

/* =========================================================================
 * 4 SEAMLESS STEREO HD SLEEP SOUNDSCAPES (FOR SLEEP TIMER & NIGHT MODE)
 * ========================================================================= */

// Sleep 01: Rain on Bedroom Window (stereo pink rain + gentle window droplets)
function buildSleep01Rain() {
  const st = makeStereo(6.15);
  let seedL = 133791, seedR = 987653;
  let b0L=0,b1L=0,b2L=0,b3L=0,b4L=0,b5L=0,b6L=0;
  let b0R=0,b1R=0,b2R=0,b3R=0,b4R=0,b5R=0,b6R=0;
  let lpL = 0, lpR = 0;

  for (let i = 0; i < st.len; i++) {
    seedL = (seedL * 1664525 + 1013904223) >>> 0;
    seedR = (seedR * 1664525 + 1013904223) >>> 0;
    const wL = (seedL / 0xffffffff) * 2 - 1;
    const wR = (seedR / 0xffffffff) * 2 - 1;

    b0L = 0.99886*b0L + wL*0.0555179; b1L = 0.99332*b1L + wL*0.0750759;
    b2L = 0.96900*b2L + wL*0.1538520; b3L = 0.86650*b3L + wL*0.3104856;
    b4L = 0.55000*b4L + wL*0.5329522; b5L = -0.7616*b5L - wL*0.0168980;
    const pinkL = (b0L+b1L+b2L+b3L+b4L+b5L+b6L + wL*0.5362) * 0.05;
    b6L = wL * 0.115926;

    b0R = 0.99886*b0R + wR*0.0555179; b1R = 0.99332*b1R + wR*0.0750759;
    b2R = 0.96900*b2R + wR*0.1538520; b3R = 0.86650*b3R + wR*0.3104856;
    b4R = 0.55000*b4R + wR*0.5329522; b5R = -0.7616*b5R - wR*0.0168980;
    const pinkR = (b0R+b1R+b2R+b3R+b4R+b5R+b6R + wR*0.5362) * 0.05;
    b6R = wR * 0.115926;

    // Warm low-pass rain filter
    lpL += 0.16 * (pinkL - lpL);
    lpR += 0.16 * (pinkR - lpR);
    const swell = 0.88 + 0.12 * Math.sin(2 * Math.PI * (i / SAMPLE_RATE) * 0.35);
    st.left[i] = lpL * swell;
    st.right[i] = lpR * swell;
  }

  // Gentle water droplets tapping window glass in stereo
  const drops = [
    [0.35, 1180, -0.65],[0.88, 1420, 0.55],[1.42, 990, -0.35],[2.05, 1520, 0.72],
    [2.64, 1120, -0.50],[3.15, 1340, 0.40],[3.78, 1250, -0.70],[4.42, 1460, 0.60],
  ];
  for (const [t, f, pan] of drops) {
    const [gL, gR] = panGains(pan);
    const sIdx = Math.floor(t * SAMPLE_RATE);
    const dLen = Math.floor(0.08 * SAMPLE_RATE);
    for (let j = 0; j < dLen && sIdx + j < st.len; j++) {
      const local = j / SAMPLE_RATE;
      const env = Math.exp(-local * 55) * Math.min(1, local / 0.002);
      const sig = Math.sin(2 * Math.PI * (f + local * 950) * local) * env * 0.075;
      st.left[sIdx + j] += sig * gL;
      st.right[sIdx + j] += sig * gR;
    }
  }
  return finalizeStereo(st, { delayMix: 0, seamlessLoop: true });
}

// Sleep 02: Warm Cat Purr ASMR (rhythmic inhaling/exhaling purr + soft room warmth)
function buildSleep02Purr() {
  const st = makeStereo(6.15);
  let seed = 424242;
  let lp = 0;
  for (let i = 0; i < st.len; i++) {
    const t = i / SAMPLE_RATE;
    // Gentle cat breathing cycle (~0.4 Hz)
    const inhale = 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 0.38 * t), 1.4);
    const purr =
      Math.sin(2 * Math.PI * 25 * t) * 0.48 +
      Math.sin(2 * Math.PI * 50 * t) * 0.32 +
      Math.sin(2 * Math.PI * 75 * t) * 0.14;
    const bodyL = Math.sin(2 * Math.PI * 102 * t) * 0.45 + 0.55;
    const bodyR = Math.sin(2 * Math.PI * 103.2 * t + 0.4) * 0.45 + 0.55;

    seed = (seed * 1664525 + 1013904223) >>> 0;
    const w = (seed / 0xffffffff) * 2 - 1;
    lp += 0.04 * (w - lp);
    const breathAir = lp * inhale * 0.08;

    st.left[i] = purr * bodyL * inhale * 0.32 + breathAir;
    st.right[i] = purr * bodyR * inhale * 0.32 + breathAir * 0.95;
  }
  return finalizeStereo(st, { delayMix: 0, seamlessLoop: true });
}

// Sleep 03: Pixel Village Night (gentle breeze + stereo crickets + soft distant chime)
function buildSleep03Night() {
  const st = makeStereo(6.15);
  let seed = 777123;
  let lpL = 0, lpR = 0;
  for (let i = 0; i < st.len; i++) {
    const t = i / SAMPLE_RATE;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const w = (seed / 0xffffffff) * 2 - 1;
    lpL += 0.035 * (w - lpL);
    lpR += 0.032 * (-w - lpR);
    const breeze = 0.6 + 0.4 * Math.sin(2 * Math.PI * 0.25 * t);
    st.left[i] = lpL * breeze * 0.14;
    st.right[i] = lpR * breeze * 0.14;
  }

  // Stereo crickets (gentle high rhythmic pulses)
  const chirps = [
    [0.35, -0.68, 4180], [1.25, 0.62, 4350], [2.15, -0.58, 4180],
    [3.05, 0.65, 4320], [3.95, -0.62, 4200], [4.65, 0.55, 4360],
  ];
  for (const [start, pan, freq] of chirps) {
    const [gL, gR] = panGains(pan);
    const sIdx = Math.floor(start * SAMPLE_RATE);
    const dur = 0.42;
    const len = Math.floor(dur * SAMPLE_RATE);
    for (let j = 0; j < len && sIdx + j < st.len; j++) {
      const local = j / SAMPLE_RATE;
      const pulse = Math.pow(0.5 + 0.5 * Math.sin(2 * Math.PI * 26 * local), 3);
      const env = Math.sin((local / dur) * Math.PI) * pulse;
      const sig = Math.sin(2 * Math.PI * freq * local) * env * 0.065;
      st.left[sIdx + j] += sig * gL;
      st.right[sIdx + j] += sig * gR;
    }
  }
  addMusicBoxNote(st, 1.8, 1.5, 86, { amp: 0.06, shimmer: 0.25, decay: 2.2, pan: 0.35 });
  addMusicBoxNote(st, 3.6, 1.4, 81, { amp: 0.05, shimmer: 0.25, decay: 2.2, pan: -0.35 });
  return finalizeStereo(st, { delayL: 0.28, delayR: 0.35, delayMix: 0.16, seamlessLoop: true });
}

// Sleep 04: 8-Bit Starlight Lullaby (slow dreamy celesta + warm stereo cloud pad)
function buildSleep04Lullaby() {
  const st = makeStereo(6.35);
  // Warm low stereo pad (C major 9)
  addEPianoChord(st, 0.0, 6.25, [48, 55, 60, 64, 67], { amp: 0.065, spread: 0.7 });
  const lull = [
    [76, 0.2, 1.5, -0.35], [79, 0.9, 1.5, 0.35], [84, 1.6, 1.8, -0.25],
    [83, 2.5, 1.5, 0.3], [79, 3.2, 1.5, -0.3], [76, 3.9, 1.6, 0.2], [72, 4.6, 1.0, 0],
  ];
  for (const [m, t, d, p] of lull) {
    addMusicBoxNote(st, t, d, m, { amp: 0.17, shimmer: 0.18, decay: 1.9, pan: p });
  }
  return finalizeStereo(st, { delayL: 0.30, delayR: 0.38, delayMix: 0.28, seamlessLoop: true });
}

export const ALARM_SYNTH_BUILDERS = {
  alarm_01_sunrise_chip: build01SunriseChip,
  alarm_02_cozy_musicbox: build02CozyMusicbox,
  alarm_03_pixel_arcade: build03PixelArcade,
  alarm_04_boss_alarm: build04BossAlarm,
  alarm_05_kyoto_chime: build05KyotoChime,
  alarm_06_midnight_lofi: build06MidnightLofi,
  alarm_07_dungeon_boss: build07DungeonBoss,
  alarm_08_tropical_beach: build08TropicalBeach,
  alarm_09_jazz_cafe: build09JazzCafe,
  alarm_10_sakura_waltz: build10SakuraWaltz,
  alarm_11_cyber_meow: build11CyberMeow,
  alarm_12_cat_choir: build12CatChoir,
};

export const SLEEP_SYNTH_BUILDERS = {
  sleep_01_rain_window: buildSleep01Rain,
  sleep_02_cat_purr_bed: buildSleep02Purr,
  sleep_03_night_crickets: buildSleep03Night,
  sleep_04_lullaby_stars: buildSleep04Lullaby,
};

export const ALL_SYNTH_BUILDERS = {
  ...ALARM_SYNTH_BUILDERS,
  ...SLEEP_SYNTH_BUILDERS,
};

export function synthesizeStereoPcm(id) {
  const fn = ALL_SYNTH_BUILDERS[id] || build01SunriseChip;
  return fn();
}
