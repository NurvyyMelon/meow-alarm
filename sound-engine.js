/**
 * MeowAlarm v2.0.0 — True-Stereo Hybrid Audio Engine (Browser Web Audio + IndexedDB Custom Audio)
 * Plays all 12 Stereo HD alarm presets & 4 Stereo HD sleep soundscapes identically to Android WAVs.
 */
import { SAMPLE_RATE, synthesizeStereoPcm } from './sound-synth.js';

const IDB_NAME = 'MeowAlarmCustomAudioDB';
const IDB_STORE = 'audioBlobs';

let audioCtx = null;
let activeSource = null;
let activeGain = null;
let activeHtmlAudio = null;
let activeId = null;
let sleepSource = null;
let sleepGain = null;
let sleepActiveId = null;
let vibrateInterval = null;
const stereoCache = {};

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

export function unlockAudio() {
  getAudioContext();
}

function getStereoAudioBuffer(ctx, id) {
  if (!stereoCache[id]) {
    stereoCache[id] = synthesizeStereoPcm(id);
  }
  const st = stereoCache[id];
  const buf = ctx.createBuffer(2, st.left.length, SAMPLE_RATE);
  buf.copyToChannel(st.left, 0);
  buf.copyToChannel(st.right, 1);
  return buf;
}

function openAudioDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) req.result.createObjectStore(IDB_STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveWebCustomAudioBlob(id, fileOrBlob) {
  const db = await openAudioDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(fileOrBlob, id);
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadWebCustomAudioBlob(id) {
  try {
    const db = await openAudioDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function deleteWebCustomAudioBlob(id) {
  try {
    const db = await openAudioDb();
    await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {}
}

export function stopAllAudio() {
  if (activeSource) {
    try { activeSource.onended = null; activeSource.stop(); } catch {}
    try { activeSource.disconnect(); } catch {}
    activeSource = null;
  }
  if (activeGain) {
    try { activeGain.disconnect(); } catch {}
    activeGain = null;
  }
  if (activeHtmlAudio) {
    try {
      activeHtmlAudio.pause();
      if (activeHtmlAudio._objUrl) URL.revokeObjectURL(activeHtmlAudio._objUrl);
    } catch {}
    activeHtmlAudio = null;
  }
  if (vibrateInterval) { clearInterval(vibrateInterval); vibrateInterval = null; }
  try { navigator?.vibrate?.(0); } catch {}
  activeId = null;
}

export function getCurrentlyPlayingId() {
  return activeId;
}

export function playPresetSound(soundId, { loop = false, volume = 0.85, fadeIn = false, onEnded = null } = {}) {
  stopAllAudio();
  const ctx = getAudioContext();
  if (!ctx) return false;

  const src = ctx.createBufferSource();
  src.buffer = getStereoAudioBuffer(ctx, soundId);
  src.loop = !!loop;

  const gain = ctx.createGain();
  const targetVol = Math.max(0.05, Math.min(1, volume));
  const now = ctx.currentTime;
  if (fadeIn) {
    gain.gain.setValueAtTime(Math.max(0.08, targetVol * 0.15), now);
    gain.gain.linearRampToValueAtTime(targetVol, now + 12);
  } else {
    gain.gain.setValueAtTime(targetVol, now);
  }

  src.connect(gain).connect(ctx.destination);
  src.onended = () => {
    if (activeSource === src) {
      activeSource = null;
      activeId = null;
      if (typeof onEnded === 'function') onEnded();
    }
  };
  src.start();
  activeSource = src;
  activeGain = gain;
  activeId = soundId;
  return true;
}

export async function playWebCustomSound(customId, { loop = false, volume = 0.85, fadeIn = false, onEnded = null } = {}) {
  stopAllAudio();
  const blob = await loadWebCustomAudioBlob(customId);
  if (!blob) return false;

  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  audio._objUrl = url;
  audio.loop = !!loop;
  const targetVol = Math.max(0.05, Math.min(1, volume));
  audio.volume = fadeIn ? Math.max(0.1, targetVol * 0.18) : targetVol;

  activeHtmlAudio = audio;
  activeId = customId;

  audio.onended = () => {
    if (activeHtmlAudio === audio) {
      stopAllAudio();
      if (typeof onEnded === 'function') onEnded();
    }
  };

  try {
    await audio.play();
    if (fadeIn) {
      let step = 0;
      const timer = setInterval(() => {
        if (activeHtmlAudio !== audio) { clearInterval(timer); return; }
        step++;
        audio.volume = Math.min(targetVol, targetVol * (0.18 + 0.82 * (step / 20)));
        if (step >= 20) clearInterval(timer);
      }, 500);
    }
    return true;
  } catch {
    stopAllAudio();
    return false;
  }
}

/* ---------- Sleep Soundscape Web Player ---------- */
export function stopSleepAmbientWeb() {
  if (sleepSource) {
    try { sleepSource.stop(); } catch {}
    try { sleepSource.disconnect(); } catch {}
    sleepSource = null;
  }
  if (sleepGain) {
    try { sleepGain.disconnect(); } catch {}
    sleepGain = null;
  }
  sleepActiveId = null;
}

export function playSleepAmbientWeb(soundId, volume = 0.65) {
  stopSleepAmbientWeb();
  const ctx = getAudioContext();
  if (!ctx) return false;
  const src = ctx.createBufferSource();
  src.buffer = getStereoAudioBuffer(ctx, soundId);
  src.loop = true;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, ctx.currentTime);
  gain.gain.linearRampToValueAtTime(Math.max(0.05, Math.min(1, volume)), ctx.currentTime + 0.6);

  src.connect(gain).connect(ctx.destination);
  src.start();
  sleepSource = src;
  sleepGain = gain;
  sleepActiveId = soundId;
  return true;
}

export function setSleepAmbientWebVolume(volume = 0.65) {
  if (sleepGain && audioCtx) {
    sleepGain.gain.setTargetAtTime(Math.max(0.02, Math.min(1, volume)), audioCtx.currentTime, 0.08);
  }
}

export function getSleepAmbientWebId() {
  return sleepActiveId;
}

export function startAlarmVibration(enabled = true) {
  if (!enabled) return;
  try {
    if (typeof navigator?.vibrate !== 'function') return;
    navigator.vibrate([450, 250, 450, 450]);
    vibrateInterval = setInterval(() => {
      try { navigator.vibrate([450, 250, 450, 450]); } catch {}
    }, 1800);
  } catch {}
}

export function playCuteMeowSfx(pitch = 1.0) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + 0.01;
  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(580 * pitch, now);
  osc.frequency.exponentialRampToValueAtTime(920 * pitch, now + 0.1);
  osc.frequency.exponentialRampToValueAtTime(610 * pitch, now + 0.28);
  filter.type = 'bandpass';
  filter.Q.value = 2.6;
  filter.frequency.setValueAtTime(1200, now);
  filter.frequency.exponentialRampToValueAtTime(2100, now + 0.1);
  filter.frequency.exponentialRampToValueAtTime(950, now + 0.28);
  env.gain.setValueAtTime(0.0001, now);
  env.gain.linearRampToValueAtTime(0.22, now + 0.03);
  env.gain.exponentialRampToValueAtTime(0.0001, now + 0.29);
  osc.connect(filter).connect(env).connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.31);
}

export function playSuccessChime() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + 0.01;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, now + i * 0.075);
    g.gain.setValueAtTime(0.0001, now + i * 0.075);
    g.gain.linearRampToValueAtTime(0.16, now + i * 0.075 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.075 + 0.22);
    o.connect(g).connect(ctx.destination);
    o.start(now + i * 0.075);
    o.stop(now + i * 0.075 + 0.24);
  });
}

export function playCoinSfx() {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + 0.005;
  [987.77, 1318.51].forEach((freq, i) => {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(freq, now + i * 0.065);
    g.gain.setValueAtTime(0.0001, now + i * 0.065);
    g.gain.linearRampToValueAtTime(0.09, now + i * 0.065 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.065 + 0.16);
    o.connect(g).connect(ctx.destination);
    o.start(now + i * 0.065);
    o.stop(now + i * 0.065 + 0.18);
  });
}
