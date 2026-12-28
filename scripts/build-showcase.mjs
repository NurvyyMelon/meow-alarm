/**
 * Builds self-contained MeowAlarm visual & interactive soundboard preview
 * reusing the exact 24x24 pixel cat sprites & 7 palettes from ../meow-minum/cat-data.js
 * and real waveform envelopes from android-resources/sounds/*.wav.
 */
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GRID_WIDTH, GRID_HEIGHT, PALETTES, PALETTE_IDS, SPRITE_PACK } from '../../meow-minum/cat-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SOUNDS_DIR = path.join(ROOT, 'android-resources', 'sounds');

const SOUNDS = [
  {
    id: 'alarm_01_sunrise_chip',
    num: '01',
    title: 'Chiptune Sunrise Meow',
    vibe: '8-Bit Ceria',
    color: '#f59e0b',
    desc: 'Melodi retro pagi cerah + double meong imut. Bikin bangun semangat!',
  },
  {
    id: 'alarm_02_cozy_musicbox',
    num: '02',
    title: 'Kotak Musik Mochi',
    vibe: 'Lembut & Cozy',
    color: '#ec4899',
    desc: 'Nada kotak musik kristal fade-in pelan + purr & meong hangat.',
  },
  {
    id: 'alarm_03_pixel_arcade',
    num: '03',
    title: 'Pixel Arcade Rush',
    vibe: 'Upbeat 16-Bit',
    color: '#0ea5e9',
    desc: 'Tempo cepat 144 BPM ala game arcade + drum chiptune & meong heboh.',
  },
  {
    id: 'alarm_04_boss_alarm',
    num: '04',
    title: 'Bos Kucing Galak',
    vibe: 'Anti-Kebablasan',
    color: '#ef4444',
    desc: 'Lonceng weker KRING-KRING tegas + 3x meong galak lucu!',
  },
  {
    id: 'alarm_05_kyoto_chime',
    num: '05',
    title: 'Pagi Kyoto Furin',
    vibe: 'Pentatonik Estetik',
    color: '#10b981',
    desc: 'Petikan koto & lonceng angin Jepang + meong halus manis.',
  },
  {
    id: 'alarm_06_midnight_lofi',
    num: '06',
    title: 'Midnight Lo-Fi Meow',
    vibe: 'Chill Synth',
    color: '#8b5cf6',
    desc: 'Chord electric piano hangat + pixel sparkle + meong kalem.',
  },
];

function patchFrame(base, edits) {
  const rows = base.slice();
  for (const [r, c, str] of edits) {
    rows[r] = rows[r].slice(0, c) + str + rows[r].slice(c + str.length);
  }
  return rows;
}

function buildAlarmFrames() {
  const base = SPRITE_PACK.animations.idle.frames[0];
  const wakeMouthOpen = patchFrame(base, [
    // Wide alert eyes
    [8, 7, 'GE'],
    [8, 15, 'GE'],
    // Cute open meowing mouth!
    [11, 10, 'OPO.'],
    [12, 10, 'OPPO'],
  ]);

  const f0 = patchFrame(wakeMouthOpen, [
    // Exclamation / music sparkles left & right
    [1, 2, 'Y'],
    [2, 2, 'Y'],
    [4, 2, 'Y'],
    [1, 20, 'HH'],
    [2, 20, 'H.'],
    [3, 19, 'HH'],
    // Tail perked up
    [13, 19, '.OO..'],
    [14, 19, 'OLBO.'],
    [15, 19, 'OMBO.'],
  ]);

  // Hop 1px up with waving paw + ringing bell sparkles!
  const hopBase = [
    ...wakeMouthOpen.slice(1, 22),
    '........................',
    '.....DDDDDDDDDDDDDD.....',
    '........................',
  ];
  const f1 = patchFrame(hopBase, [
    [0, 2, 'H.H'],
    [1, 2, 'HHH'],
    [2, 3, 'H'],
    [0, 21, 'Y'],
    [1, 21, 'Y'],
    [3, 21, 'Y'],
    // Raised paw waking you up
    [12, 1, '.OO.'],
    [13, 1, 'OWWO'],
    [14, 1, 'OWPO'],
    [15, 2, 'OBBO'],
  ]);

  const f2 = patchFrame(wakeMouthOpen, [
    [1, 1, 'YY'],
    [2, 1, 'Y.'],
    [3, 0, 'YY'],
    [1, 21, 'H'],
    [2, 20, 'HHH'],
    [3, 21, 'H'],
    // Bell jiggle right
    [13, 10, 'CCYY'],
    [14, 10, 'WWYY'],
  ]);

  const f3 = patchFrame(hopBase, [
    [0, 19, 'Z.Z'],
    [1, 20, 'Z'],
    [1, 2, 'Y'],
    [2, 1, 'YYY'],
    [3, 2, 'Y'],
    [11, 1, '.OO.'],
    [12, 1, 'OWWO'],
    [13, 1, 'OPWO'],
    [14, 2, 'OBBO'],
  ]);

  return [f0, f1, f2, f3];
}

async function analyzeWav(filePath, bars = 32) {
  const buf = await readFile(filePath);
  const sampleCount = (buf.length - 44) / 2;
  const sr = buf.readUInt32LE(24);
  const durationSec = sampleCount / sr;
  let peak = 0;
  let sumSq = 0;
  let clipped = 0;

  const chunkSize = Math.max(1, Math.floor(sampleCount / bars));
  const peaks = [];
  for (let b = 0; b < bars; b++) {
    let maxB = 0;
    const start = b * chunkSize;
    const end = Math.min(sampleCount, start + chunkSize);
    for (let i = start; i < end; i++) {
      const s = buf.readInt16LE(44 + i * 2) / 32768;
      const a = Math.abs(s);
      if (a > maxB) maxB = a;
      if (a > peak) peak = a;
      if (a >= 0.995) clipped++;
      sumSq += s * s;
    }
    peaks.push(Math.max(12, Math.round(maxB * 100)));
  }
  const rmsDb = (20 * Math.log10(Math.sqrt(sumSq / sampleCount) + 1e-9)).toFixed(1);
  return { durationSec: durationSec.toFixed(1), peak: peak.toFixed(3), rmsDb, clipped, peaks };
}

async function main() {
  const soundMeta = [];
  for (const s of SOUNDS) {
    const stats = await analyzeWav(path.join(SOUNDS_DIR, `${s.id}.wav`), 30);
    console.log(`${s.id}.wav -> ${stats.durationSec}s | peak=${stats.peak} | rms=${stats.rmsDb} dBFS | clipped=${stats.clipped}`);
    soundMeta.push({ ...s, durationSec: stats.durationSec, peaks: stats.peaks });
  }

  const animations = {
    idle: SPRITE_PACK.animations.idle.frames,
    sleep: SPRITE_PACK.animations.sleep.frames,
    paw: SPRITE_PACK.animations.paw.frames,
    alarm: buildAlarmFrames(),
  };

  const payload = {
    gridW: GRID_WIDTH,
    gridH: GRID_HEIGHT,
    paletteIds: PALETTE_IDS,
    palettes: PALETTES,
    animations,
    sounds: soundMeta,
  };

  const synthSrc = (await readFile(path.join(ROOT, 'sound-synth.js'), 'utf8'))
    .replaceAll('export const ', 'const ')
    .replaceAll('export function ', 'function ');

  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>MeowAlarm — Tema Kucing Workspace & Pilihan Suara Alarm</title>
<style>
  :root {
    --radius: 14px;
    --font-sans: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
    --font-mono: ui-monospace, "Cascadia Mono", "Consolas", monospace;
  }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    font-family: var(--font-sans);
    color: var(--foreground, #1f2937);
    line-height: 1.45;
  }
  .wrap {
    display: flex;
    flex-direction: column;
    gap: 14px;
    width: 100%;
  }

  /* Section header */
  .sec-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 6px;
  }
  .sec-title {
    font-size: 14px;
    font-weight: 700;
    letter-spacing: -0.01em;
    color: var(--foreground, #1f2937);
  }
  .sec-sub {
    font-size: 12px;
    color: var(--muted-foreground, #6b7280);
  }

  /* Cat Picker Strip */
  .card {
    background: var(--card, rgba(128,128,128,0.08));
    border: 1px solid var(--border, rgba(128,128,128,0.22));
    border-radius: var(--radius);
    padding: 16px;
  }
  .cat-strip {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 8px;
  }
  @media (max-width: 560px) {
    .cat-strip { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
  .cat-btn {
    appearance: none;
    background: var(--secondary, rgba(128,128,128,0.1));
    border: 1.5px solid transparent;
    border-radius: 12px;
    padding: 8px 4px 6px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    cursor: pointer;
    color: var(--foreground, inherit);
    transition: transform .12s ease, border-color .12s ease, background .12s ease;
  }
  .cat-btn:hover { transform: translateY(-1px); border-color: var(--primary, #f59e0b); }
  .cat-btn.active {
    border-color: var(--primary, #f59e0b);
    background: var(--accent-surface, rgba(245,158,11,0.14));
  }
  .cat-btn canvas {
    width: 48px;
    height: 48px;
    image-rendering: pixelated;
  }
  .cat-name {
    font-size: 11px;
    font-weight: 600;
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }

  /* Phone Theme Switcher */
  .theme-bar {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin-top: 10px;
  }
  .pill {
    appearance: none;
    border: 1px solid var(--border, rgba(128,128,128,0.25));
    background: var(--secondary, rgba(128,128,128,0.1));
    color: var(--foreground, inherit);
    border-radius: 999px;
    padding: 5px 11px;
    font-size: 11.5px;
    font-weight: 600;
    cursor: pointer;
  }
  .pill.active {
    background: var(--primary, #f59e0b);
    color: var(--primary-foreground, #111827);
    border-color: transparent;
  }

  /* Dual Phone Mockups */
  .phones {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }
  @media (max-width: 600px) {
    .phones { grid-template-columns: 1fr; }
  }
  .phone {
    border-radius: 26px;
    padding: 12px;
    border: 2px solid var(--border, rgba(128,128,128,0.28));
    display: flex;
    flex-direction: column;
    gap: 10px;
    position: relative;
    overflow: hidden;
  }
  .phone-top {
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 10.5px;
    font-family: var(--font-mono);
    opacity: 0.78;
    padding: 0 4px;
  }
  .notch {
    width: 58px;
    height: 10px;
    border-radius: 999px;
    background: rgba(0,0,0,0.28);
  }
  .phone-tag {
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    padding: 2px 8px;
    border-radius: 999px;
    display: inline-block;
    align-self: flex-start;
  }

  /* Phone Themes */
  .phone[data-ptheme="cream"] {
    background: linear-gradient(180deg, #fff8ed 0%, #f5ebd6 100%);
    color: #2b1d14;
  }
  .phone[data-ptheme="cream"] .p-card { background: #ffffff; border: 2px solid #e7d5b8; }
  .phone[data-ptheme="cream"] .p-accent { background: #e88b42; color: #fff; }
  .phone[data-ptheme="cream"] .p-muted { color: #7c624d; }

  .phone[data-ptheme="midnight"] {
    background: linear-gradient(180deg, #161933 0%, #0d1024 100%);
    color: #f3f4ff;
  }
  .phone[data-ptheme="midnight"] .p-card { background: #21264b; border: 2px solid #353d73; }
  .phone[data-ptheme="midnight"] .p-accent { background: #8b5cf6; color: #fff; }
  .phone[data-ptheme="midnight"] .p-muted { color: #a5afd6; }

  .phone[data-ptheme="sakura"] {
    background: linear-gradient(180deg, #fff0f6 0%, #ffe0ec 100%);
    color: #3d1828;
  }
  .phone[data-ptheme="sakura"] .p-card { background: #ffffff; border: 2px solid #f8bdd4; }
  .phone[data-ptheme="sakura"] .p-accent { background: #e55284; color: #fff; }
  .phone[data-ptheme="sakura"] .p-muted { color: #8c546c; }

  .phone[data-ptheme="matcha"] {
    background: linear-gradient(180deg, #f5f9ef 0%, #e4eed9 100%);
    color: #1f2e19;
  }
  .phone[data-ptheme="matcha"] .p-card { background: #ffffff; border: 2px solid #c5dbb0; }
  .phone[data-ptheme="matcha"] .p-accent { background: #5a853c; color: #fff; }
  .phone[data-ptheme="matcha"] .p-muted { color: #5c704e; }

  .p-hero {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    border-radius: 16px;
  }
  .p-clock {
    font-family: var(--font-mono);
    font-size: 28px;
    font-weight: 800;
    letter-spacing: -0.02em;
    line-height: 1.05;
  }
  .p-sub { font-size: 11px; margin-top: 2px; }
  .p-stage {
    width: 72px;
    height: 72px;
    image-rendering: pixelated;
    flex-shrink: 0;
  }

  .alarm-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 9px 11px;
    border-radius: 14px;
    gap: 8px;
  }
  .alarm-time {
    font-family: var(--font-mono);
    font-size: 19px;
    font-weight: 800;
    line-height: 1.1;
  }
  .alarm-meta { font-size: 10.5px; margin-top: 2px; }
  .toggle {
    width: 38px;
    height: 22px;
    border-radius: 999px;
    position: relative;
    flex-shrink: 0;
  }
  .toggle::after {
    content: "";
    position: absolute;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    top: 3px;
    right: 3px;
    box-shadow: 0 1px 2px rgba(0,0,0,0.25);
  }
  .toggle.off { background: rgba(128,128,128,0.35); }
  .toggle.off::after { right: auto; left: 3px; }

  /* Ringing Screen */
  .ring-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 6px;
    padding: 8px 6px 4px;
  }
  .ring-stage {
    width: 96px;
    height: 96px;
    image-rendering: pixelated;
  }
  .ring-time {
    font-family: var(--font-mono);
    font-size: 34px;
    font-weight: 900;
    letter-spacing: 0.02em;
    line-height: 1;
  }
  .ring-label {
    font-size: 12px;
    font-weight: 700;
  }
  .ring-sound-chip {
    font-size: 10.5px;
    padding: 3px 9px;
    border-radius: 999px;
    font-weight: 600;
    opacity: 0.92;
  }
  .ring-actions {
    display: grid;
    grid-template-columns: 1fr 1.3fr;
    gap: 8px;
    width: 100%;
    margin-top: 6px;
  }
  .r-btn {
    border-radius: 12px;
    padding: 9px 8px;
    font-size: 11.5px;
    font-weight: 700;
    text-align: center;
    border: none;
  }
  .r-btn-snooze {
    background: rgba(128,128,128,0.2);
    color: inherit;
  }

  /* 6 Sound Cards */
  .sound-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
  @media (max-width: 560px) {
    .sound-grid { grid-template-columns: 1fr; }
  }
  .s-card {
    background: var(--card, rgba(128,128,128,0.08));
    border: 1.5px solid var(--border, rgba(128,128,128,0.22));
    border-radius: var(--radius);
    padding: 12px 14px;
    display: flex;
    flex-direction: column;
    gap: 8px;
    transition: border-color .15s ease;
  }
  .s-card.playing {
    border-color: var(--primary, #f59e0b);
  }
  .s-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 8px;
  }
  .s-title {
    font-size: 13px;
    font-weight: 700;
  }
  .s-vibe {
    font-size: 10.5px;
    font-weight: 700;
    padding: 2px 7px;
    border-radius: 999px;
    background: var(--secondary, rgba(128,128,128,0.15));
    color: var(--foreground, inherit);
    white-space: nowrap;
  }
  .s-desc {
    font-size: 11.5px;
    color: var(--muted-foreground, #6b7280);
  }
  .s-foot {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-top: auto;
  }
  .play-btn {
    appearance: none;
    border: none;
    border-radius: 999px;
    padding: 6px 12px;
    font-size: 11.5px;
    font-weight: 700;
    cursor: pointer;
    background: var(--primary, #f59e0b);
    color: var(--primary-foreground, #111827);
    flex-shrink: 0;
  }
  .wave {
    display: flex;
    align-items: flex-end;
    gap: 2px;
    height: 24px;
    flex: 1;
  }
  .bar {
    flex: 1;
    border-radius: 2px;
    opacity: 0.72;
    min-height: 3px;
  }
  .s-dur {
    font-family: var(--font-mono);
    font-size: 10.5px;
    color: var(--muted-foreground, #6b7280);
    flex-shrink: 0;
  }
</style>
</head>
<body>
<div class="wrap">
  <!-- 1. Workspace Cat Selector -->
  <div class="card">
    <div class="sec-head">
      <div class="sec-title">7 Kucing Pixel dari Workspace (Klik untuk ganti di preview HP)</div>
      <div class="sec-sub" id="catCaption">Ginger Tabby — Marmalade stripes & cozy cream</div>
    </div>
    <div class="cat-strip" id="catStrip"></div>
    <div class="theme-bar" id="themeBar">
      <button class="pill active" data-ptheme="cream">Cozy Cream</button>
      <button class="pill" data-ptheme="midnight">Midnight Nightstand</button>
      <button class="pill" data-ptheme="sakura">Sakura Pink</button>
      <button class="pill" data-ptheme="matcha">Kyoto Matcha</button>
    </div>
  </div>

  <!-- 2. Android APK Dual Screen Mockup -->
  <div class="phones">
    <!-- Left Phone: Alarm Home -->
    <div class="phone" id="phoneHome" data-ptheme="cream">
      <div class="phone-top">
        <span>05:59</span>
        <span class="notch"></span>
        <span>APK • 100%</span>
      </div>
      <div class="phone-tag p-accent">Layar Utama MeowAlarm</div>
      <div class="p-hero p-card">
        <div>
          <div class="p-clock">06:00</div>
          <div class="p-sub p-muted" id="homeNextText">Alarm berikutnya • 1 mnt lagi</div>
          <div class="p-sub p-muted" id="homeSoundText">Suara: Chiptune Sunrise Meow</div>
        </div>
        <canvas class="p-stage" id="homeCatCanvas" width="96" height="96"></canvas>
      </div>
      <div class="alarm-row p-card">
        <div>
          <div class="alarm-time">06:00</div>
          <div class="alarm-meta p-muted">Bangun Pagi • Sen–Jum • Misi Elus</div>
        </div>
        <div class="toggle p-accent"></div>
      </div>
      <div class="alarm-row p-card">
        <div>
          <div class="alarm-time">07:30</div>
          <div class="alarm-meta p-muted">Kuliah / Kerja • Custom MP3 HP</div>
        </div>
        <div class="toggle off"></div>
      </div>
    </div>

    <!-- Right Phone: Lock-Screen Fullscreen Alarm -->
    <div class="phone" id="phoneRing" data-ptheme="cream">
      <div class="phone-top">
        <span>06:00</span>
        <span class="notch"></span>
        <span>LOCK SCREEN</span>
      </div>
      <div class="phone-tag p-accent">Full-Screen Alarm Berbunyi</div>
      <div class="ring-box">
        <canvas class="ring-stage" id="ringCatCanvas" width="120" height="120"></canvas>
        <div class="ring-time">06:00</div>
        <div class="ring-label">MEONG!! Bangun Pagi Cuy!</div>
        <div class="ring-sound-chip p-card" id="ringSoundChip">01 • Chiptune Sunrise Meow</div>
        <div class="ring-actions">
          <div class="r-btn r-btn-snooze">Tunda 5 mnt</div>
          <div class="r-btn p-accent">Elus Kucing 5x (Stop)</div>
        </div>
      </div>
    </div>
  </div>

  <!-- 3. 6 Custom Sound Cards -->
  <div>
    <div class="sec-head">
      <div class="sec-title">6 Pilihan Suara Alarm Pixel-Kucing (Klik Dengar atau pakai player di bawah)</div>
      <div class="sec-sub">+ di APK nanti tetap ada tombol Pilih MP3/WAV sendiri dari HP</div>
    </div>
    <div class="sound-grid" id="soundGrid"></div>
  </div>
</div>

<script>
const DATA = ${JSON.stringify(payload)};

let selectedCoat = 'ginger';
let selectedTheme = 'cream';
let selectedSoundId = DATA.sounds[0].id;
let tickCount = 0;

function drawCat(canvas, coatId, pose, frameIdx) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const frames = DATA.animations[pose] || DATA.animations.idle;
  const frame = frames[frameIdx % frames.length];
  const colors = DATA.palettes[coatId].colors;
  const scale = Math.floor(canvas.width / DATA.gridW);
  const offX = Math.floor((canvas.width - DATA.gridW * scale) / 2);
  const offY = Math.floor((canvas.height - DATA.gridH * scale) / 2);

  for (let r = 0; r < DATA.gridH; r++) {
    const row = frame[r];
    for (let c = 0; c < DATA.gridW; c++) {
      const ch = row[c];
      if (ch === '.') continue;
      const col = colors[ch];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(offX + c * scale, offY + r * scale, scale, scale);
    }
  }
}

// Build cat selector strip
const catStrip = document.getElementById('catStrip');
const catCaption = document.getElementById('catCaption');
DATA.paletteIds.forEach((id) => {
  const p = DATA.palettes[id];
  const btn = document.createElement('button');
  btn.className = 'cat-btn' + (id === selectedCoat ? ' active' : '');
  btn.dataset.coat = id;
  const cv = document.createElement('canvas');
  cv.width = 72;
  cv.height = 72;
  drawCat(cv, id, 'idle', 0);
  const label = document.createElement('div');
  label.className = 'cat-name';
  label.textContent = p.name.split(' ')[0];
  btn.append(cv, label);
  btn.addEventListener('click', () => {
    selectedCoat = id;
    document.querySelectorAll('.cat-btn').forEach((b) => b.classList.toggle('active', b.dataset.coat === id));
    catCaption.textContent = p.name + ' — ' + p.subtitle;
    renderLiveCats();
  });
  catStrip.appendChild(btn);
});

// Theme switcher
document.querySelectorAll('#themeBar .pill').forEach((btn) => {
  btn.addEventListener('click', () => {
    selectedTheme = btn.dataset.ptheme;
    document.querySelectorAll('#themeBar .pill').forEach((b) => b.classList.toggle('active', b === btn));
    document.getElementById('phoneHome').dataset.ptheme = selectedTheme;
    document.getElementById('phoneRing').dataset.ptheme = selectedTheme;
  });
});

// Live animation loop for phone mockups
const homeCanvas = document.getElementById('homeCatCanvas');
const ringCanvas = document.getElementById('ringCatCanvas');
function renderLiveCats() {
  drawCat(homeCanvas, selectedCoat, 'sleep', Math.floor(tickCount / 2));
  drawCat(ringCanvas, selectedCoat, 'alarm', tickCount);
}
renderLiveCats();
setInterval(() => {
  tickCount = (tickCount + 1) % 8;
  renderLiveCats();
}, 240);

// Full-fidelity PCM synthesizer identical to the Android WAV ringtones
${synthSrc}

let audioCtx = null;
let currentSource = null;
let playingId = null;
const pcmCache = {};

function stopPreview() {
  if (currentSource) {
    try { currentSource.onended = null; currentSource.stop(); } catch {}
    try { currentSource.disconnect(); } catch {}
    currentSource = null;
  }
  playingId = null;
  document.querySelectorAll('.s-card').forEach((c) => {
    c.classList.remove('playing');
    const b = c.querySelector('.play-btn');
    if (b) b.textContent = '▶ Dengar';
  });
}

function playPreview(soundObj) {
  const wasSame = playingId === soundObj.id;
  stopPreview();
  selectedSoundId = soundObj.id;
  document.getElementById('homeSoundText').textContent = 'Suara: ' + soundObj.title;
  document.getElementById('ringSoundChip').textContent = soundObj.num + ' • ' + soundObj.title;
  if (wasSame) return;

  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume();

  if (!pcmCache[soundObj.id]) {
    pcmCache[soundObj.id] = synthesizeAlarmPcm(soundObj.id);
  }
  const pcm = pcmCache[soundObj.id];
  const audioBuf = audioCtx.createBuffer(1, pcm.length, SAMPLE_RATE);
  audioBuf.copyToChannel(pcm, 0);

  const src = audioCtx.createBufferSource();
  src.buffer = audioBuf;
  src.connect(audioCtx.destination);
  src.onended = () => {
    if (currentSource === src) stopPreview();
  };
  src.start();
  currentSource = src;
  playingId = soundObj.id;

  const card = document.querySelector('.s-card[data-id="' + soundObj.id + '"]');
  if (card) {
    card.classList.add('playing');
    card.querySelector('.play-btn').textContent = '■ Stop';
  }
}

// Build sound cards
const soundGrid = document.getElementById('soundGrid');
DATA.sounds.forEach((s) => {
  const card = document.createElement('div');
  card.className = 's-card';
  card.dataset.id = s.id;
  const barsHtml = s.peaks
    .map((h) => '<span class="bar" style="height:' + Math.max(14, h) + '%;background:' + s.color + '"></span>')
    .join('');
  card.innerHTML =
    '<div class="s-top">' +
      '<div class="s-title">' + s.num + '. ' + s.title + '</div>' +
      '<span class="s-vibe">' + s.vibe + '</span>' +
    '</div>' +
    '<div class="s-desc">' + s.desc + '</div>' +
    '<div class="s-foot">' +
      '<button class="play-btn" type="button">▶ Dengar</button>' +
      '<div class="wave">' + barsHtml + '</div>' +
      '<span class="s-dur">' + s.durationSec + 's</span>' +
    '</div>';
  card.querySelector('.play-btn').addEventListener('click', () => playPreview(s));
  soundGrid.appendChild(card);
});
</script>
</body>
</html>
`;

  const outHtml = path.join(ROOT, 'sound-showcase.html');
  await writeFile(outHtml, html, 'utf8');
  console.log(`Built ${outHtml} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
