/**
 * MeowAlarm — Core Alarm Catalog, Scheduling & Mission Helpers (Pure JS)
 */

export const PRESET_SOUNDS = [
  {
    id: 'alarm_01_sunrise_chip',
    num: '01',
    name: 'Chiptune Sunrise Meow',
    vibe: '8-Bit Ceria',
    color: '#f59e0b',
    desc: 'Melodi retro pagi yang cerah & penuh semangat + double meong imut.',
    rawName: 'alarm_01_sunrise_chip',
  },
  {
    id: 'alarm_02_cozy_musicbox',
    num: '02',
    name: 'Kotak Musik Mochi',
    vibe: 'Lembut & Cozy',
    color: '#ec4899',
    desc: 'Nada kotak musik kristal fade-in pelan + purr & meong hangat biar nggak kaget.',
    rawName: 'alarm_02_cozy_musicbox',
  },
  {
    id: 'alarm_03_pixel_arcade',
    num: '03',
    name: 'Pixel Arcade Rush',
    vibe: 'Upbeat 16-Bit',
    color: '#0ea5e9',
    desc: 'Tempo cepat 144 BPM ala game arcade lengkap dengan drum chiptune & meong heboh!',
    rawName: 'alarm_03_pixel_arcade',
  },
  {
    id: 'alarm_04_boss_alarm',
    num: '04',
    name: 'Bos Kucing Galak',
    vibe: 'Anti-Kebablasan',
    color: '#ef4444',
    desc: 'Lonceng weker retro KRING-KRING tegas + 3x meong kucing galak lucu!',
    rawName: 'alarm_04_boss_alarm',
  },
  {
    id: 'alarm_05_kyoto_chime',
    num: '05',
    name: 'Pagi Kyoto Furin',
    vibe: 'Pentatonik Estetik',
    color: '#10b981',
    desc: 'Petikan koto & lonceng angin Jepang + meong halus manis.',
    rawName: 'alarm_05_kyoto_chime',
  },
  {
    id: 'alarm_06_midnight_lofi',
    num: '06',
    name: 'Midnight Lo-Fi Meow',
    vibe: 'Chill Synth',
    color: '#8b5cf6',
    desc: 'Chord electric piano hangat + pixel sparkle + meong kalem.',
    rawName: 'alarm_06_midnight_lofi',
  },
];

export const PRESET_SOUNDS_BY_ID = Object.fromEntries(PRESET_SOUNDS.map((s) => [s.id, s]));

export const MISSION_MODES = [
  { id: 'normal', emoji: '👆', name: 'Stop Biasa', desc: 'Ketuk tahan / tombol stop langsung' },
  { id: 'pet', emoji: '🐾', name: 'Elus Kucing 5x', desc: 'Elus kepala kucing 5 kali biar bangun ceria' },
  { id: 'fish', emoji: '🐟', name: 'Tangkap 5 Ikan', desc: 'Tangkap 5 ikan pixel yang melompat' },
  { id: 'math', emoji: '🧮', name: 'Hitung Cepat', desc: 'Jawab 2 hitungan ringan anti-kebablasan' },
];

export const MISSION_BY_ID = Object.fromEntries(MISSION_MODES.map((m) => [m.id, m]));

export const THEMES = [
  { id: 'cream', name: 'Cozy Cream', emoji: '☀️', bg: '#fdf6ea', accent: '#e88b42' },
  { id: 'midnight', name: 'Midnight Nightstand', emoji: '🌙', bg: '#101327', accent: '#8b5cf6' },
  { id: 'sakura', name: 'Sakura Pink', emoji: '🌸', bg: '#fff2f7', accent: '#e55284' },
  { id: 'matcha', name: 'Kyoto Matcha', emoji: '🍵', bg: '#f4f8ee', accent: '#5a853c' },
];

export const DAY_LABELS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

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

/**
 * Computes the next Date an alarm will fire strictly after `now`.
 */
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
    if (candidate.getTime() <= now.getTime()) {
      candidate.setDate(candidate.getDate() + 1);
    }
    return candidate;
  }

  for (let offset = 0; offset < 8; offset++) {
    const candidate = new Date(base.getTime());
    candidate.setDate(candidate.getDate() + offset);
    candidate.setHours(hour, minute, 0, 0);
    if (days.includes(candidate.getDay()) && candidate.getTime() > now.getTime()) {
      return candidate;
    }
  }
  return null;
}

export function getSoonestAlarm(alarms = [], now = new Date()) {
  let best = null;
  for (const alarm of alarms) {
    if (!alarm.enabled) continue;
    const nextAt = computeNextTrigger(alarm, now);
    if (!nextAt) continue;
    if (!best || nextAt.getTime() < best.nextAt.getTime()) {
      best = { alarm, nextAt };
    }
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

export function createDefaultAlarms() {
  return [
    {
      id: 'alarm-1',
      hour: 6,
      minute: 0,
      label: 'Bangun Pagi',
      days: [1, 2, 3, 4, 5],
      enabled: true,
      soundType: 'preset',
      soundId: 'alarm_01_sunrise_chip',
      customSoundId: null,
      customSoundName: '',
      customSoundPath: '',
      volume: 85,
      fadeIn: true,
      vibrate: true,
      snoozeMinutes: 5,
      mission: 'pet',
    },
    {
      id: 'alarm-2',
      hour: 7,
      minute: 30,
      label: 'Siap Aktivitas',
      days: [],
      enabled: false,
      soundType: 'preset',
      soundId: 'alarm_04_boss_alarm',
      customSoundId: null,
      customSoundName: '',
      customSoundPath: '',
      volume: 100,
      fadeIn: false,
      vibrate: true,
      snoozeMinutes: 5,
      mission: 'fish',
    },
  ];
}

export function generateMathQuestion(rng = Math.random) {
  const mode = rng() < 0.65 ? 'add' : 'mul';
  if (mode === 'add') {
    const a = 7 + Math.floor(rng() * 19);
    const b = 6 + Math.floor(rng() * 17);
    return { text: `${a} + ${b} = ?`, answer: a + b };
  }
  const a = 3 + Math.floor(rng() * 7);
  const b = 3 + Math.floor(rng() * 7);
  return { text: `${a} × ${b} = ?`, answer: a * b };
}
