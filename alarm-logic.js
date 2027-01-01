/**
 * MeowAlarm v2.0.0 MEGA — Core Catalog, Scheduling, Sleep Cycle, Missions & Gamification Logic
 */

export const PRESET_SOUNDS = [
  { id: 'alarm_01_sunrise_chip', num: '01', name: 'Chiptune Sunrise Meow', vibe: '8-Bit Ceria', color: '#f59e0b', desc: 'Melodi retro pagi stereo cerah + double meong imut.', rawName: 'alarm_01_sunrise_chip' },
  { id: 'alarm_02_cozy_musicbox', num: '02', name: 'Kotak Musik Mochi', vibe: 'Lembut & Cozy', color: '#ec4899', desc: 'Nada kotak musik kristal fade-in pelan + purr & meong hangat.', rawName: 'alarm_02_cozy_musicbox' },
  { id: 'alarm_03_pixel_arcade', num: '03', name: 'Pixel Arcade Rush', vibe: 'Upbeat 16-Bit', color: '#0ea5e9', desc: 'Tempo cepat 150 BPM ala game arcade + drum chiptune & meong heboh!', rawName: 'alarm_03_pixel_arcade' },
  { id: 'alarm_04_boss_alarm', num: '04', name: 'Bos Kucing Galak', vibe: 'Anti-Kebablasan', color: '#ef4444', desc: 'Lonceng weker stereo KRING-KRING tegas + 3x meong galak lucu!', rawName: 'alarm_04_boss_alarm' },
  { id: 'alarm_05_kyoto_chime', num: '05', name: 'Pagi Kyoto Furin', vibe: 'Pentatonik', color: '#10b981', desc: 'Petikan koto & lonceng angin Jepang stereo + meong halus manis.', rawName: 'alarm_05_kyoto_chime' },
  { id: 'alarm_06_midnight_lofi', num: '06', name: 'Midnight Lo-Fi Meow', vibe: 'Chill Synth', color: '#8b5cf6', desc: 'Chord electric piano lebar + pixel sparkle + meong kalem.', rawName: 'alarm_06_midnight_lofi' },
  { id: 'alarm_07_dungeon_boss', num: '07', name: 'Dungeon Boss 8-Bit', vibe: 'RPG Epik', color: '#b91c1c', desc: 'Musik boss battle RPG minor 8-bit super epik + meong heroik!', rawName: 'alarm_07_dungeon_boss' },
  { id: 'alarm_08_tropical_beach', num: '08', name: 'Pantai Tropis Kucing', vibe: 'Marimba Liburan', color: '#06b6d4', desc: 'Marimba ceria ala pantai pagi + ritme santai & meong segar.', rawName: 'alarm_08_tropical_beach' },
  { id: 'alarm_09_jazz_cafe', num: '09', name: 'Kafe Jazz Pagi', vibe: 'Jazz Swing', color: '#d97706', desc: 'Piano jazz 9th + walking bass + swing hat & meong santai kafe.', rawName: 'alarm_09_jazz_cafe' },
  { id: 'alarm_10_sakura_waltz', num: '10', name: 'Sakura Piano Waltz', vibe: 'Waltz Piano', color: '#db2777', desc: 'Piano waltz 3/4 elegan + kilau bel tinggi & meong lembut.', rawName: 'alarm_10_sakura_waltz' },
  { id: 'alarm_11_cyber_meow', num: '11', name: 'Hyper Cyber Meow', vibe: 'Synthwave 80s', color: '#7c3aed', desc: 'Bass synthwave punchy + lead neon cyberpunk & meong futuristik!', rawName: 'alarm_11_cyber_meow' },
  { id: 'alarm_12_cat_choir', num: '12', name: 'Pasukan Kucing Subuh', vibe: 'Paduan Kucing', color: '#ea580c', desc: '4 kucing pixel ngeong bersahutan stereo kiri-kanan + bel pagi!', rawName: 'alarm_12_cat_choir' },
];

export const PRESET_SOUNDS_BY_ID = Object.fromEntries(PRESET_SOUNDS.map((s) => [s.id, s]));

export const SLEEP_SOUNDS = [
  { id: 'sleep_01_rain_window', emoji: '🌧️', name: 'Hujan di Jendela', desc: 'Rintik hujan stereo hangat & tetes air kaca jendela', color: '#0ea5e9' },
  { id: 'sleep_02_cat_purr_bed', emoji: '💤', name: 'Dengkuran Kucing ASMR', desc: 'Purr kucing lembut berirama napas rileks di sampingmu', color: '#f59e0b' },
  { id: 'sleep_03_night_crickets', emoji: '🌌', name: 'Malam Desa Pixel', desc: 'Angin malam, jangkrik stereo lembut & lonceng angin jauh', color: '#6366f1' },
  { id: 'sleep_04_lullaby_stars', emoji: '✨', name: 'Lullaby Bintang 8-Bit', desc: 'Kotak musik lullaby lambat + awan synth lembut', color: '#ec4899' },
];

export const SLEEP_SOUNDS_BY_ID = Object.fromEntries(SLEEP_SOUNDS.map((s) => [s.id, s]));

export const ROOM_SCENES = [
  { id: 'cozy_bedroom', name: 'Kamar Cozy Pagi', emoji: '🛏️', file: './scenes/scene_cozy_bedroom.png' },
  { id: 'tokyo_night', name: 'Balkon Tokyo Malam', emoji: '🌃', file: './scenes/scene_tokyo_night.png' },
  { id: 'sakura_garden', name: 'Taman Sakura Kyoto', emoji: '🌸', file: './scenes/scene_sakura_garden.png' },
  { id: 'matcha_cafe', name: 'Kafe Matcha Hujan', emoji: '🍵', file: './scenes/scene_matcha_cafe.png' },
  { id: 'pixel_galaxy', name: 'Galaxy Kosmik', emoji: '🪐', file: './scenes/scene_pixel_galaxy.png' },
  { id: 'beach_sunrise', name: 'Pantai Matahari Terbit', emoji: '🏝️', file: './scenes/scene_beach_sunrise.png' },
];

export const ROOM_SCENES_BY_ID = Object.fromEntries(ROOM_SCENES.map((s) => [s.id, s]));

export const MISSION_MODES = [
  { id: 'normal', emoji: '👆', name: 'Stop Biasa', desc: 'Ketuk tombol stop langsung' },
  { id: 'pet', emoji: '🐾', name: 'Elus Kucing 5x', desc: 'Elus kepala kucing 5 kali biar bangun ceria' },
  { id: 'fish', emoji: '🐟', name: 'Tangkap 5 Ikan', desc: 'Tangkap 5 ikan pixel yang melompat' },
  { id: 'math', emoji: '🧮', name: 'Hitung Cepat', desc: 'Jawab 2 soal matematika ringan' },
  { id: 'memory', emoji: '🃏', name: 'Memory Kucing', desc: 'Cocokkan 3 pasang kartu pixel lucu' },
  { id: 'shake', emoji: '📳', name: 'Kocok HP 15x', desc: 'Kocok HP (atau tap cepat 15x) anti-ngantuk!' },
];

export const MISSION_BY_ID = Object.fromEntries(MISSION_MODES.map((m) => [m.id, m]));

export const THEMES = [
  { id: 'cream', name: 'Cozy Cream', emoji: '☀️', bg: '#fdf6ea', accent: '#e88b42' },
  { id: 'midnight', name: 'Midnight Nightstand', emoji: '🌙', bg: '#101327', accent: '#8b5cf6' },
  { id: 'sakura', name: 'Sakura Pink', emoji: '🌸', bg: '#fff2f7', accent: '#e55284' },
  { id: 'matcha', name: 'Kyoto Matcha', emoji: '🍵', bg: '#f4f8ee', accent: '#5a853c' },
  { id: 'cyber', name: 'Cyberpunk Neon', emoji: '⚡', bg: '#090717', accent: '#06b6d4' },
];

export const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export const WAKE_TITLES = [
  { min: 1, title: 'Anak Kucing Mengantuk' },
  { min: 3, title: 'Kucing Subuh' },
  { min: 6, title: 'Pejuang Pagi' },
  { min: 10, title: 'Kapten Matahari' },
  { min: 15, title: 'Master Anti-Snooze' },
  { min: 22, title: 'Kaisar Bangun Pagi' },
];

export const ACHIEVEMENTS = [
  { id: 'first_wake', emoji: '☀️', name: 'Bangun Pertama', desc: 'Matikan alarm pertamamu', check: (g) => g.totalWakes >= 1 },
  { id: 'no_snooze_3', emoji: '⚡', name: 'Anti-Snooze!', desc: '3x bangun tanpa pencet Tunda', check: (g) => g.noSnoozeWakes >= 3 },
  { id: 'streak_3', emoji: '🔥', name: 'Streak 3 Hari', desc: 'Bangun 3 hari berturut-turut', check: (g) => g.bestStreak >= 3 },
  { id: 'streak_7', emoji: '👑', name: 'Raja Pagi 7 Hari', desc: 'Streak bangun 7 hari penuh', check: (g) => g.bestStreak >= 7 },
  { id: 'mission_master', emoji: '🎮', name: 'Master Misi', desc: 'Selesaikan 5 misi bangun tidur', check: (g) => g.missionsCleared >= 5 },
  { id: 'cat_lover', emoji: '🐟', name: 'Juragan Ikan', desc: 'Beri makan kucing 5 kali', check: (g) => g.snacksFed >= 5 },
  { id: 'sleep_zen', emoji: '🌙', name: 'Tidur Nyenyak', desc: 'Gunakan Sleep Soundscape 1x', check: (g) => g.sleepSessions >= 1 },
  { id: 'level_5', emoji: '🌟', name: 'Kucing Level 5', desc: 'Capai Level 5 bersama kucingmu', check: (g) => getLevelInfo(g.xp).level >= 5 },
];

export function xpForLevel(level) {
  return 60 + (level - 1) * 40;
}

export function getLevelInfo(totalXp = 0) {
  let xp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  while (xp >= xpForLevel(level) && level < 99) {
    xp -= xpForLevel(level);
    level++;
  }
  const needed = xpForLevel(level);
  let title = WAKE_TITLES[0].title;
  for (const t of WAKE_TITLES) {
    if (level >= t.min) title = t.title;
  }
  return { level, title, currentXp: xp, neededXp: needed, pct: Math.min(100, Math.round((xp / needed) * 100)) };
}

export function pad2(n) {
  return String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, '0');
}

export function formatTime(hour, minute) {
  return `${pad2(hour)}:${pad2(minute)}`;
}

export function formatDaysSummary(days = []) {
  if (!Array.isArray(days) || days.length === 0) return 'Sekali';
  const sorted = [...new Set(days.map(Number).filter((d) => d >= 0 && d <= 6))].sort((a, b) => a - b);
  if (sorted.length === 7) return 'Setiap Hari';
  if (sorted.length === 5 && sorted.join(',') === '1,2,3,4,5') return 'Hari Kerja (Sen–Jum)';
  if (sorted.length === 2 && sorted.join(',') === '0,6') return 'Akhir Pekan';
  return sorted.map((d) => DAY_LABELS[d]).join(', ');
}

export function computeNextTrigger(alarm, now = new Date()) {
  if (!alarm || !alarm.enabled) return null;
  const hour = Math.max(0, Math.min(23, Number(alarm.hour) || 0));
  const minute = Math.max(0, Math.min(59, Number(alarm.minute) || 0));
  const days = Array.isArray(alarm.days)
    ? [...new Set(alarm.days.map(Number).filter((d) => d >= 0 && d <= 6))]
    : [];

  const base = new Date(now.getTime());
  base.setSeconds(0, 0);

  if (days.length === 0) {
    const candidate = new Date(base.getTime());
    candidate.setHours(hour, minute, 0, 0);
    if (candidate.getTime() <= now.getTime()) candidate.setDate(candidate.getDate() + 1);
    return candidate;
  }

  for (let offset = 0; offset < 8; offset++) {
    const candidate = new Date(base.getTime());
    candidate.setDate(candidate.getDate() + offset);
    candidate.setHours(hour, minute, 0, 0);
    if (days.includes(candidate.getDay()) && candidate.getTime() > now.getTime()) return candidate;
  }
  return null;
}

export function getSoonestAlarm(alarms = [], now = new Date()) {
  let best = null;
  for (const alarm of alarms) {
    if (!alarm.enabled) continue;
    const nextAt = computeNextTrigger(alarm, now);
    if (!nextAt) continue;
    if (!best || nextAt.getTime() < best.nextAt.getTime()) best = { alarm, nextAt };
  }
  return best;
}

export function formatCountdown(targetDate, now = new Date()) {
  if (!targetDate) return 'Tidak ada alarm aktif';
  const diffMs = Math.max(0, targetDate.getTime() - now.getTime());
  const totalSec = Math.ceil(diffMs / 1000);
  if (totalSec < 60) return `${totalSec} dtk lagi`;
  const totalMin = Math.ceil(diffMs / 60000);
  const days = Math.floor(totalMin / (24 * 60));
  const hours = Math.floor((totalMin % (24 * 60)) / 60);
  const mins = totalMin % 60;
  const parts = [];
  if (days > 0) parts.push(`${days} hari`);
  if (hours > 0) parts.push(`${hours} jam`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins} mnt`);
  return parts.join(' ') + ' lagi';
}

export function getSoundDisplayName(alarm, customSounds = []) {
  if (!alarm) return PRESET_SOUNDS[0].name;
  if (alarm.soundType === 'custom') {
    const found = customSounds.find((c) => c.id === alarm.customSoundId);
    return found ? `🎵 ${found.name}` : `🎵 ${alarm.customSoundName || 'Audio Custom HP'}`;
  }
  const preset = PRESET_SOUNDS_BY_ID[alarm.soundId];
  return preset ? `${preset.num} • ${preset.name}` : PRESET_SOUNDS[0].name;
}

/**
 * 90-minute Sleep Cycle Calculator (+15 min average fall-asleep buffer).
 */
export function computeSleepBedtimes(wakeHour = 6, wakeMinute = 0) {
  const wakeTotal = (Math.max(0, Math.min(23, Number(wakeHour) || 0)) * 60) + Math.max(0, Math.min(59, Number(wakeMinute) || 0));
  const fallAsleepMin = 15;
  const cyclesList = [
    { cycles: 6, hours: '9 jam', tag: 'Tidur Maksimal', recommended: false },
    { cycles: 5, hours: '7,5 jam', tag: 'Ideal & Segar ★', recommended: true },
    { cycles: 4, hours: '6 jam', tag: 'Cukup Ringan', recommended: false },
    { cycles: 3, hours: '4,5 jam', tag: 'Darurat / Begadang', recommended: false },
  ];
  return cyclesList.map((item) => {
    const minsBack = item.cycles * 90 + fallAsleepMin;
    const bedTotal = ((wakeTotal - minsBack) % 1440 + 1440) % 1440;
    const h = Math.floor(bedTotal / 60);
    const m = bedTotal % 60;
    return { ...item, hour: h, minute: m, time: formatTime(h, m) };
  });
}

export function buildMemoryDeck(rng = Math.random) {
  const symbols = ['🐱', '🐟', '🔔'];
  const deck = [...symbols, ...symbols].map((emoji, idx) => ({ idx, emoji, flipped: false, matched: false }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export function createDefaultAlarms() {
  return [
    {
      id: 'alarm-1', hour: 6, minute: 0, label: 'Bangun Pagi', days: [1, 2, 3, 4, 5],
      enabled: true, soundType: 'preset', soundId: 'alarm_01_sunrise_chip',
      customSoundId: null, customSoundName: '', customSoundPath: '',
      volume: 100, fadeIn: false, vibrate: true, snoozeMinutes: 5, mission: 'pet',
    },
    {
      id: 'alarm-2', hour: 7, minute: 30, label: 'Anti-Kebablasan', days: [],
      enabled: false, soundType: 'preset', soundId: 'alarm_07_dungeon_boss',
      customSoundId: null, customSoundName: '', customSoundPath: '',
      volume: 100, fadeIn: false, vibrate: true, snoozeMinutes: 5, mission: 'memory',
    },
  ];
}

export function generateMathQuestion(rng = Math.random) {
  if (rng() < 0.65) {
    const a = 7 + Math.floor(rng() * 19);
    const b = 6 + Math.floor(rng() * 17);
    return { text: `${a} + ${b} = ?`, answer: a + b };
  }
  const a = 3 + Math.floor(rng() * 7);
  const b = 3 + Math.floor(rng() * 7);
  return { text: `${a} × ${b} = ?`, answer: a * b };
}
