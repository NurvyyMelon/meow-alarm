/**
 * MeowAlarm v2.0.0 MEGA EDITION — Application Controller
 * - 12 Stereo HD Pixel-Cat Alarm Ringtones + Custom MP3/WAV Picker
 * - 4 Stereo HD Sleep Soundscapes + Auto-Stop Sleep Timer + 90m Sleep Cycle Calculator + Timer + Stopwatch
 * - 10 Pixel Cats + 24 Pixel Wearables + 6 HD Pixel Room Scenes + 5 Mobile Themes
 * - 6 Wake-Up Missions (Normal, Pet 5x, Catch 5 Fish, Quick Math, Memory Match, Shake/Tap 15x)
 * - Wake-Up Gamification (Streak, Level/XP, Fish Coins, 7-Day History, 8 Achievements)
 * - Native Android AlarmManager + SleepAmbientService + Home Screen Widget
 */
import { PALETTE_IDS, PALETTES, WEARABLES } from './cat-data.js';
import { createCatStage, drawCatFrame } from './cat-canvas.js';
import {
  PRESET_SOUNDS,
  PRESET_SOUNDS_BY_ID,
  SLEEP_SOUNDS,
  SLEEP_SOUNDS_BY_ID,
  ROOM_SCENES,
  ROOM_SCENES_BY_ID,
  MISSION_MODES,
  MISSION_BY_ID,
  THEMES,
  DAY_LABELS,
  ACHIEVEMENTS,
  getLevelInfo,
  pad2,
  formatTime,
  formatDaysSummary,
  computeNextTrigger,
  getSoonestAlarm,
  formatCountdown,
  getSoundDisplayName,
  computeSleepBedtimes,
  buildMemoryDeck,
  createDefaultAlarms,
  generateMathQuestion,
} from './alarm-logic.js';
import {
  unlockAudio,
  playPresetSound,
  playWebCustomSound,
  saveWebCustomAudioBlob,
  deleteWebCustomAudioBlob,
  stopAllAudio,
  getCurrentlyPlayingId,
  playSleepAmbientWeb,
  stopSleepAmbientWeb,
  setSleepAmbientWebVolume,
  getSleepAmbientWebId,
  startAlarmVibration,
  playCuteMeowSfx,
  playSuccessChime,
  playCoinSfx,
} from './sound-engine.js';
import {
  isNativeAndroid,
  initNativeBridge,
  syncNativeAlarms,
  syncNativeWidget,
  scheduleNativeTestAlarm,
  getNativeActiveRinging,
  stopNativeRinging,
  snoozeNativeRinging,
  startNativeSleepAmbient,
  setNativeSleepVolume,
  stopNativeSleepAmbient,
  pickNativeCustomAudio,
  previewNativeAudio,
  stopNativePreview,
  getNativePermissionsStatus,
  requestNativeNotificationPermission,
  openNativeExactAlarmSettings,
  openNativeFullScreenSettings,
  openNativeBatterySettings,
  MEOWMINUM_APK_URL,
  MEOWMINUM_WEB_URL,
  getNativeMeowMinumStatus,
  openMeowMinumBridge,
  openExternalUrl,
} from './native-bridge.js';

const STORAGE_KEY = 'meow_alarm_state_v2';

const DEFAULT_STATE = {
  theme: 'cream',
  coat: 'ginger',
  scene: 'cozy_bedroom',
  catName: 'Mochi',
  equipped: { head: 'acc-nightcap', eyes: null, neck: null },
  defaultSoundId: 'alarm_01_sunrise_chip',
  meowMinumLinkEnabled: true,
  customSounds: [],
  alarms: createDefaultAlarms(),
  stats: {
    xp: 0,
    coins: 30,
    streak: 0,
    bestStreak: 0,
    lastWakeDay: '',
    totalWakes: 0,
    noSnoozeWakes: 0,
    missionsCleared: 0,
    snacksFed: 0,
    sleepSessions: 0,
    wakeDays: [], // YYYY-MM-DD strings
  },
};

let state = loadState();
let activeAccSlot = 'head';
let editingAlarm = null;
let ringingAlarm = null;
let ringingSnoozedThisRun = false;
let lastWebFiredKey = '';
let toastTimer = null;
let nativePreviewPlayingId = null;
let meowMinumInfo = { native: false, installed: false, versionName: '' };

// Sleep ambient state
let activeSleepId = null;
let sleepTimerMins = 30;
let sleepEndAt = 0;

// Quick Timer state
let timerDurationSec = 1200;
let timerRemainSec = 1200;
let timerInterval = null;

// Stopwatch state
let swRunning = false;
let swElapsedMs = 0;
let swLastTs = 0;
let swRaf = null;
let swLaps = [];

// Cat stages
const heroStage = createCatStage(document.getElementById('heroCatCanvas'), 'sleep');
const customStage = createCatStage(document.getElementById('customizeCatCanvas'), 'idle');
const ringStage = createCatStage(document.getElementById('ringCatCanvas'), 'alarm');
const nightstandStage = createCatStage(document.getElementById('nightstandCatCanvas'), 'sleep');

function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('meow_alarm_state_v1');
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      equipped: { ...DEFAULT_STATE.equipped, ...(parsed.equipped || {}) },
      stats: { ...DEFAULT_STATE.stats, ...(parsed.stats || {}) },
      alarms: Array.isArray(parsed.alarms) ? parsed.alarms : createDefaultAlarms(),
      customSounds: Array.isArray(parsed.customSounds) ? parsed.customSounds : [],
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function getWidgetPayload() {
  const soonest = getSoonestAlarm(state.alarms, new Date());
  const lvl = getLevelInfo(state.stats.xp);
  return {
    catName: state.catName,
    coat: state.coat,
    theme: state.theme,
    defaultSoundId: state.defaultSoundId || 'alarm_01_sunrise_chip',
    streak: state.stats.streak || 0,
    level: lvl.level,
    nextTime: soonest ? formatTime(soonest.alarm.hour, soonest.alarm.minute) : '--:--',
    nextLabel: soonest ? (soonest.alarm.label || 'Alarm Kucing') : 'Tap untuk atur alarm',
    nextTriggerMs: soonest ? soonest.nextAt.getTime() : 0,
  };
}

function saveState({ syncNative = true, syncWidgetOnly = false } = {}) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
  if (!isNativeAndroid()) return;
  const wp = getWidgetPayload();
  if (syncNative) {
    syncNativeAlarms(state.alarms, wp);
  } else if (syncWidgetOnly) {
    syncNativeWidget(wp);
  }
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2700);
}

function applyThemeSceneAndCat() {
  document.documentElement.dataset.theme = state.theme;
  const themeObj = THEMES.find((t) => t.id === state.theme) || THEMES[0];
  document.getElementById('metaThemeColor')?.setAttribute('content', themeObj.bg);
  document.getElementById('brandSub').textContent = `${state.catName} siap bangunin kamu`;

  const sceneObj = ROOM_SCENES_BY_ID[state.scene] || ROOM_SCENES[0];
  const bgVal = `url("${sceneObj.file}")`;
  document.getElementById('heroSceneBg').style.backgroundImage = bgVal;
  document.getElementById('customSceneBackdrop').style.backgroundImage = bgVal;
  document.getElementById('ringSceneBg').style.backgroundImage = bgVal;
  document.getElementById('nightstandSceneBg').style.backgroundImage = bgVal;

  for (const s of [heroStage, customStage, ringStage, nightstandStage]) {
    s.setCoat(state.coat);
    s.setEquipped(state.equipped);
  }
  const hour = new Date().getHours();
  heroStage.setBasePose(hour >= 21 || hour < 6 ? 'sleep' : 'idle');

  const lvl = getLevelInfo(state.stats.xp);
  document.getElementById('heroStreakPill').textContent = `🔥 ${state.stats.streak} hari`;
  document.getElementById('heroLevelPill').textContent = `⭐ Lv.${lvl.level}`;
  document.getElementById('heroCoinPill').textContent = `🐟 ${state.stats.coins}`;
}

/* =========================================================================
 * AUDIO PREVIEW (12 STEREO HD PRESETS + CUSTOM MP3)
 * ========================================================================= */
function stopAnyPreview() {
  stopAllAudio();
  if (isNativeAndroid()) stopNativePreview();
  nativePreviewPlayingId = null;
  renderStudioSounds();
  if (editingAlarm) renderEditSoundList();
}

async function togglePreviewSound({ soundType, soundId, customSoundId, volume = 85 }) {
  unlockAudio();
  const key = soundType === 'custom' ? `custom:${customSoundId}` : `preset:${soundId}`;
  const currently = isNativeAndroid() ? nativePreviewPlayingId : getCurrentlyPlayingId();

  if (currently === key || currently === soundId || currently === customSoundId) {
    stopAnyPreview();
    return;
  }
  stopAnyPreview();

  if (soundType === 'custom') {
    const custom = state.customSounds.find((c) => c.id === customSoundId);
    if (!custom) { showToast('File audio custom tidak ditemukan'); return; }
    if (isNativeAndroid() && custom.localPath) {
      nativePreviewPlayingId = key;
      await previewNativeAudio({ soundType: 'custom', localPath: custom.localPath, volume });
    } else {
      const ok = await playWebCustomSound(custom.id, {
        loop: false, volume: volume / 100,
        onEnded: () => { renderStudioSounds(); if (editingAlarm) renderEditSoundList(); },
      });
      if (!ok) showToast('Gagal memutar audio custom');
    }
  } else {
    if (isNativeAndroid()) {
      nativePreviewPlayingId = key;
      await previewNativeAudio({ soundType: 'preset', soundId, volume });
    } else {
      playPresetSound(soundId, {
        loop: false, volume: volume / 100,
        onEnded: () => { renderStudioSounds(); if (editingAlarm) renderEditSoundList(); },
      });
    }
  }
  renderStudioSounds();
  if (editingAlarm) renderEditSoundList();
}

function isPreviewPlaying(soundType, id) {
  const key = soundType === 'custom' ? `custom:${id}` : `preset:${id}`;
  return isNativeAndroid() ? nativePreviewPlayingId === key : getCurrentlyPlayingId() === id;
}

/* =========================================================================
 * IMPORT CUSTOM AUDIO (MP3 / WAV / OGG)
 * ========================================================================= */
let pendingAssignToEditor = false;

async function triggerCustomAudioImport(assignToEditor = false) {
  pendingAssignToEditor = assignToEditor;
  if (isNativeAndroid()) {
    const picked = await pickNativeCustomAudio();
    if (!picked) return;
    state.customSounds.unshift(picked);
    if (assignToEditor && editingAlarm) {
      editingAlarm.soundType = 'custom';
      editingAlarm.customSoundId = picked.id;
      editingAlarm.customSoundName = picked.name;
      editingAlarm.customSoundPath = picked.localPath;
      renderEditSoundList();
    }
    saveState();
    renderStudioSounds();
    showToast(`🎵 Audio "${picked.name}" ditambahkan!`);
    return;
  }
  const input = document.getElementById('webAudioFileInput');
  input.value = '';
  input.click();
}

document.getElementById('webAudioFileInput').addEventListener('change', async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const id = `web-audio-${Date.now()}`;
  const cleanName = file.name.replace(/\.[^.]+$/, '');
  try {
    await saveWebCustomAudioBlob(id, file);
    const entry = { id, name: cleanName, localPath: '', source: 'web' };
    state.customSounds.unshift(entry);
    if (pendingAssignToEditor && editingAlarm) {
      editingAlarm.soundType = 'custom';
      editingAlarm.customSoundId = entry.id;
      editingAlarm.customSoundName = entry.name;
      editingAlarm.customSoundPath = '';
      renderEditSoundList();
    }
    saveState();
    renderStudioSounds();
    showToast(`🎵 Audio "${cleanName}" siap dipakai!`);
  } catch {
    showToast('Gagal menyimpan audio custom');
  }
});

/* =========================================================================
 * CLOCK TICK & WEB ALARM FALLBACK
 * ========================================================================= */
function updateLiveClock() {
  const now = new Date();
  const timeStr = formatTime(now.getHours(), now.getMinutes());
  const dateStr = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });

  document.getElementById('liveClock').textContent = timeStr;
  document.getElementById('liveDate').textContent = dateStr;
  document.getElementById('nightstandClock').textContent = timeStr;
  document.getElementById('nightstandDate').textContent = dateStr;
  if (ringingAlarm) document.getElementById('ringClock').textContent = timeStr;

  const soonest = getSoonestAlarm(state.alarms, now);
  const pill = document.getElementById('nextAlarmPill');
  const nsNext = document.getElementById('nightstandNext');
  if (soonest) {
    const cd = formatCountdown(soonest.nextAt, now);
    const t = formatTime(soonest.alarm.hour, soonest.alarm.minute);
    pill.textContent = `⏰ ${t} • ${cd}`;
    nsNext.textContent = `Alarm berikutnya: ${t} (${cd})`;
  } else {
    pill.textContent = '😴 Tidak ada alarm aktif';
    nsNext.textContent = 'Tidak ada alarm aktif';
  }

  document.querySelectorAll('[data-countdown-id]').forEach((el) => {
    const alarm = state.alarms.find((a) => a.id === el.dataset.countdownId);
    el.textContent = alarm?.enabled ? formatCountdown(computeNextTrigger(alarm, now), now) : 'Nonaktif';
  });

  // Sleep timer countdown badge
  if (activeSleepId && sleepEndAt > 0) {
    const remMs = sleepEndAt - now.getTime();
    if (remMs <= 0) {
      stopSleepSound();
      showToast('🌙 Sleep Timer selesai — selamat tidur!');
    } else {
      const m = Math.floor(remMs / 60000);
      const s = Math.floor((remMs % 60000) / 1000);
      document.getElementById('sleepTimerBadge').textContent = `Sisa ${pad2(m)}:${pad2(s)}`;
    }
  }

  // Web alarm trigger fallback
  if (!isNativeAndroid() && !ringingAlarm && now.getSeconds() === 0) {
    const key = `${todayKey(now)}-${now.getHours()}:${now.getMinutes()}`;
    if (key !== lastWebFiredKey) {
      const due = state.alarms.find((a) =>
        a.enabled && a.hour === now.getHours() && a.minute === now.getMinutes() &&
        (!a.days?.length || a.days.includes(now.getDay())),
      );
      if (due) {
        lastWebFiredKey = key;
        if (!due.days?.length) {
          due.enabled = false;
          saveState({ syncNative: false });
          renderAlarmList();
        }
        startRingingUI(due, { fromNative: false });
      }
    }
  }
}

/* =========================================================================
 * TAB 1: ALARM LIST
 * ========================================================================= */
function renderAlarmList() {
  const listEl = document.getElementById('alarmList');
  const emptyEl = document.getElementById('emptyAlarms');
  listEl.innerHTML = '';
  if (!state.alarms.length) { emptyEl.classList.remove('hidden'); return; }
  emptyEl.classList.add('hidden');

  const sorted = [...state.alarms].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  const now = new Date();
  for (const alarm of sorted) {
    const card = document.createElement('div');
    card.className = 'alarm-card' + (alarm.enabled ? '' : ' disabled');
    const soundName = getSoundDisplayName(alarm, state.customSounds);
    const mission = MISSION_BY_ID[alarm.mission] || MISSION_MODES[0];
    const cdText = alarm.enabled ? formatCountdown(computeNextTrigger(alarm, now), now) : 'Nonaktif';

    card.innerHTML = `
      <div class="alarm-card-top">
        <div class="alarm-card-main" data-edit="${alarm.id}">
          <div class="alarm-card-time">${formatTime(alarm.hour, alarm.minute)}</div>
          <div class="alarm-card-label">${escapeHtml(alarm.label || 'Alarm Kucing')}</div>
          <div class="alarm-card-tags">
            <span class="tag-chip">📅 ${escapeHtml(formatDaysSummary(alarm.days))}</span>
            <span class="tag-chip">🎵 ${escapeHtml(soundName)}</span>
            <span class="tag-chip">${mission.emoji} ${escapeHtml(mission.name)}</span>
          </div>
        </div>
        <label class="switch" aria-label="Aktifkan alarm">
          <input type="checkbox" ${alarm.enabled ? 'checked' : ''} data-toggle="${alarm.id}" />
          <span class="slider"></span>
        </label>
      </div>
      <div class="alarm-card-actions">
        <span class="alarm-countdown-mini" data-countdown-id="${alarm.id}">${escapeHtml(cdText)}</span>
        <div class="alarm-mini-btns">
          <button class="btn-ghost-sm" type="button" data-ring-test="${alarm.id}">🔔 Tes</button>
          <button class="btn-ghost-sm" type="button" data-edit="${alarm.id}">✏️ Edit</button>
        </div>
      </div>
    `;
    listEl.appendChild(card);
  }

  listEl.querySelectorAll('[data-toggle]').forEach((input) => {
    input.addEventListener('change', () => {
      const t = state.alarms.find((a) => a.id === input.dataset.toggle);
      if (!t) return;
      t.enabled = input.checked;
      saveState();
      renderAlarmList();
      updateLiveClock();
      showToast(t.enabled ? `⏰ Alarm aktif (${formatCountdown(computeNextTrigger(t))})` : 'Alarm dimatikan');
    });
  });
  listEl.querySelectorAll('[data-edit]').forEach((el) => {
    el.addEventListener('click', () => {
      const t = state.alarms.find((a) => a.id === el.dataset.edit);
      if (t) openAlarmEditor(t);
    });
  });
  listEl.querySelectorAll('[data-ring-test]').forEach((el) => {
    el.addEventListener('click', () => {
      const t = state.alarms.find((a) => a.id === el.dataset.ringTest);
      if (t) startRingingUI(t, { fromNative: false });
    });
  });
}

/* =========================================================================
 * TAB 2: STUDIO 12 SUARA STEREO HD
 * ========================================================================= */
function renderStudioSounds() {
  const presetEl = document.getElementById('studioPresetList');
  presetEl.innerHTML = '';
  for (const s of PRESET_SOUNDS) {
    const playing = isPreviewPlaying('preset', s.id);
    const isDef = state.defaultSoundId === s.id;
    const card = document.createElement('div');
    card.className = 'sound-item-card' + (playing ? ' playing' : '');
    card.innerHTML = `
      <div class="sound-item-info">
        <div class="sound-item-head">
          <span class="sound-item-title">${s.num}. ${escapeHtml(s.name)}</span>
          <span class="sound-vibe-badge" style="background:${s.color}">${escapeHtml(s.vibe)}</span>
        </div>
        <div class="sound-item-desc">${escapeHtml(s.desc)}</div>
      </div>
      <div class="sound-item-actions">
        <button class="play-pill" type="button" data-play-preset="${s.id}">${playing ? '■ Stop' : '▶ Dengar'}</button>
        <button class="btn-ghost-sm" type="button" data-default-preset="${s.id}">${isDef ? '★ Default' : 'Set Default'}</button>
      </div>
    `;
    presetEl.appendChild(card);
  }
  presetEl.querySelectorAll('[data-play-preset]').forEach((btn) => {
    btn.addEventListener('click', () => togglePreviewSound({ soundType: 'preset', soundId: btn.dataset.playPreset, volume: 90 }));
  });
  presetEl.querySelectorAll('[data-default-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.defaultSoundId = btn.dataset.defaultPreset;
      saveState({ syncNative: false, syncWidgetOnly: true });
      renderStudioSounds();
      showToast(`★ ${PRESET_SOUNDS_BY_ID[state.defaultSoundId]?.name} jadi default!`);
    });
  });

  const customEl = document.getElementById('studioCustomList');
  customEl.innerHTML = '';
  if (!state.customSounds.length) {
    customEl.innerHTML = `<div class="empty-state"><div class="empty-emoji">🎧</div><div class="empty-title">Belum ada audio custom</div><div class="empty-sub">Ketuk <strong>+ Pilih MP3/WAV</strong> untuk memakai lagu/rekaman suaramu sendiri!</div></div>`;
    return;
  }
  for (const c of state.customSounds) {
    const playing = isPreviewPlaying('custom', c.id);
    const card = document.createElement('div');
    card.className = 'sound-item-card' + (playing ? ' playing' : '');
    card.innerHTML = `
      <div class="sound-item-info">
        <div class="sound-item-title">🎵 ${escapeHtml(c.name)}</div>
        <div class="sound-item-desc">${c.source === 'native' ? 'Tersimpan permanen di penyimpanan APK' : 'Tersimpan di browser (IndexedDB)'}</div>
      </div>
      <div class="sound-item-actions">
        <button class="play-pill" type="button" data-play-custom="${c.id}">${playing ? '■ Stop' : '▶ Dengar'}</button>
        <button class="btn-ghost-sm" type="button" data-del-custom="${c.id}">🗑️ Hapus</button>
      </div>
    `;
    customEl.appendChild(card);
  }
  customEl.querySelectorAll('[data-play-custom]').forEach((btn) => {
    btn.addEventListener('click', () => togglePreviewSound({ soundType: 'custom', customSoundId: btn.dataset.playCustom, volume: 90 }));
  });
  customEl.querySelectorAll('[data-del-custom]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.delCustom;
      stopAnyPreview();
      state.customSounds = state.customSounds.filter((x) => x.id !== id);
      await deleteWebCustomAudioBlob(id);
      for (const a of state.alarms) {
        if (a.customSoundId === id) { a.soundType = 'preset'; a.soundId = state.defaultSoundId; a.customSoundId = null; a.customSoundName = ''; a.customSoundPath = ''; }
      }
      saveState();
      renderStudioSounds();
      renderAlarmList();
      showToast('Audio custom dihapus');
    });
  });
}

/* =========================================================================
 * TAB 3: TIDUR & ALAT (SLEEP SOUNDSCAPES + CYCLE CALC + TIMER + STOPWATCH)
 * ========================================================================= */
function stopSleepSound() {
  activeSleepId = null;
  sleepEndAt = 0;
  stopSleepAmbientWeb();
  if (isNativeAndroid()) stopNativeSleepAmbient();
  document.getElementById('sleepTimerBadge').textContent = 'Timer: Mati';
  renderSleepTab();
}

async function toggleSleepSound(id) {
  unlockAudio();
  if (activeSleepId === id) {
    stopSleepSound();
    return;
  }
  const vol = Number(document.getElementById('sleepVolRange').value) || 65;
  activeSleepId = id;
  sleepEndAt = sleepTimerMins > 0 ? Date.now() + sleepTimerMins * 60_000 : 0;
  document.getElementById('sleepTimerBadge').textContent = sleepTimerMins > 0 ? `Timer ${sleepTimerMins} mnt` : '∞ Tanpa batas';

  if (isNativeAndroid()) {
    await startNativeSleepAmbient({ soundId: id, volume: vol, timerMinutes: sleepTimerMins });
  } else {
    playSleepAmbientWeb(id, vol / 100);
  }

  state.stats.sleepSessions = (state.stats.sleepSessions || 0) + 1;
  saveState({ syncNative: false });
  renderSleepTab();
  showToast(`🌙 Memutar ${SLEEP_SOUNDS_BY_ID[id]?.name}`);
}

function renderSleepTab() {
  const grid = document.getElementById('sleepSoundGrid');
  grid.innerHTML = '';
  for (const s of SLEEP_SOUNDS) {
    const playing = activeSleepId === s.id || getSleepAmbientWebId() === s.id;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sleep-card' + (playing ? ' playing' : '');
    btn.innerHTML = `
      <div class="sleep-card-ico">${s.emoji} ${playing ? '🔊' : ''}</div>
      <div class="sleep-card-name">${escapeHtml(s.name)}</div>
      <div class="sleep-card-desc">${escapeHtml(s.desc)}</div>
    `;
    btn.addEventListener('click', () => toggleSleepSound(s.id));
    grid.appendChild(btn);
  }
  renderCycleCalculator();
}

function renderCycleCalculator() {
  const val = document.getElementById('cycleWakeTime').value || '06:00';
  const [hStr, mStr] = val.split(':');
  const h = Number(hStr) || 6;
  const m = Number(mStr) || 0;
  const list = computeSleepBedtimes(h, m);
  const wrap = document.getElementById('cycleResults');
  wrap.innerHTML = '';

  for (const item of list) {
    const row = document.createElement('div');
    row.className = 'cycle-row' + (item.recommended ? ' rec' : '');
    row.innerHTML = `
      <div>
        <div class="cycle-time">${item.time}</div>
        <div class="cycle-meta">${item.cycles} siklus (${item.hours}) • ${item.tag}</div>
      </div>
      <button class="btn-add-inline" type="button">⏰ Pasang ${formatTime(h, m)}</button>
    `;
    row.querySelector('button').addEventListener('click', () => {
      state.alarms.push({
        id: `alarm-${Date.now()}`, hour: h, minute: m, label: `Bangun Segar (${item.hours})`,
        days: [], enabled: true, soundType: 'preset', soundId: state.defaultSoundId || 'alarm_02_cozy_musicbox',
        customSoundId: null, customSoundName: '', customSoundPath: '',
        volume: 85, fadeIn: true, vibrate: true, snoozeMinutes: 5, mission: 'pet',
      });
      saveState();
      renderAlarmList();
      updateLiveClock();
      showToast(`⏰ Alarm ${formatTime(h, m)} ditambahkan! Tidur jam ${item.time} ya!`);
    });
    wrap.appendChild(row);
  }
}

// Quick Timer
function renderQuickTimer() {
  const m = Math.floor(timerRemainSec / 60);
  const s = timerRemainSec % 60;
  document.getElementById('quickTimerDisplay').textContent = `${pad2(m)}:${pad2(s)}`;
  document.getElementById('btnTimerToggle').textContent = timerInterval ? '⏸ Jeda' : '▶ Mulai';
}

function toggleQuickTimer() {
  unlockAudio();
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
    renderQuickTimer();
    return;
  }
  if (timerRemainSec <= 0) timerRemainSec = timerDurationSec;
  timerInterval = setInterval(() => {
    timerRemainSec--;
    if (timerRemainSec <= 0) {
      clearInterval(timerInterval);
      timerInterval = null;
      timerRemainSec = 0;
      renderQuickTimer();
      startRingingUI({
        id: 'quick-timer', hour: new Date().getHours(), minute: new Date().getMinutes(),
        label: '⏳ Timer Kilat Selesai!', soundType: 'preset', soundId: 'alarm_03_pixel_arcade',
        volume: 90, fadeIn: false, vibrate: true, snoozeMinutes: 3, mission: 'normal',
      }, { fromNative: false });
      return;
    }
    renderQuickTimer();
  }, 1000);
  renderQuickTimer();
}

// Stopwatch
function formatSw(ms) {
  const totalCs = Math.floor(ms / 10);
  const cs = totalCs % 100;
  const totalSec = Math.floor(totalCs / 100);
  const s = totalSec % 60;
  const m = Math.floor(totalSec / 60);
  return `${pad2(m)}:${pad2(s)}.${pad2(cs)}`;
}

function tickStopwatch(now) {
  if (!swRunning) return;
  if (swLastTs) swElapsedMs += now - swLastTs;
  swLastTs = now;
  document.getElementById('stopwatchDisplay').textContent = formatSw(swElapsedMs);
  swRaf = requestAnimationFrame(tickStopwatch);
}

function renderSwLaps() {
  const wrap = document.getElementById('stopwatchLaps');
  wrap.innerHTML = swLaps
    .map((ms, idx) => `<div class="lap-row"><span>Lap #${swLaps.length - idx}</span><strong>${formatSw(ms)}</strong></div>`)
    .join('');
}

/* =========================================================================
 * TAB 4: KUCING, 6 KAMAR HD, 10 RAS, 24 AKSESORIS & GAMIFIKASI
 * ========================================================================= */
function renderCustomizeTab() {
  document.getElementById('catNameInput').value = state.catName;
  const lvl = getLevelInfo(state.stats.xp);
  document.getElementById('profileLevelTitle').textContent = `Lv.${lvl.level} • ${lvl.title}`;
  document.getElementById('profileXpText').textContent = `${lvl.currentXp} / ${lvl.neededXp} XP`;
  document.getElementById('profileXpBar').style.width = `${lvl.pct}%`;
  document.getElementById('profileCoinsBadge').textContent = `🐟 ${state.stats.coins} Koin Ikan`;

  // 6 HD Pixel Scenes
  const sceneGrid = document.getElementById('sceneGrid');
  sceneGrid.innerHTML = '';
  for (const sc of ROOM_SCENES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'scene-btn' + (state.scene === sc.id ? ' active' : '');
    btn.innerHTML = `<img class="scene-thumb" src="${sc.file}" alt="${escapeHtml(sc.name)}" /><div class="scene-lbl">${sc.emoji} ${escapeHtml(sc.name.split(' ')[0])}</div>`;
    btn.addEventListener('click', () => {
      state.scene = sc.id;
      applyThemeSceneAndCat();
      saveState({ syncNative: false });
      renderCustomizeTab();
      showToast(`🖼️ Latar kamar: ${sc.name}`);
    });
    sceneGrid.appendChild(btn);
  }

  // 10 Pixel Cats
  const catGrid = document.getElementById('catGrid');
  catGrid.innerHTML = '';
  for (const id of PALETTE_IDS) {
    const p = PALETTES[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-pick-btn' + (state.coat === id ? ' active' : '');
    const cv = document.createElement('canvas');
    cv.width = 72; cv.height = 72;
    drawCatFrame(cv.getContext('2d'), { coat: id, pose: 'idle', frameIdx: 0 });
    const lbl = document.createElement('span');
    lbl.className = 'cat-pick-lbl';
    lbl.textContent = p.name.split(' ')[0];
    btn.append(cv, lbl);
    btn.addEventListener('click', () => {
      state.coat = id;
      applyThemeSceneAndCat();
      saveState();
      renderCustomizeTab();
      playCuteMeowSfx(1.05);
      showToast(`🐱 Kucing diganti ke ${p.name}!`);
    });
    catGrid.appendChild(btn);
  }

  // 5 Themes
  const themeGrid = document.getElementById('themeGrid');
  themeGrid.innerHTML = '';
  for (const t of THEMES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-btn' + (state.theme === t.id ? ' active' : '');
    btn.innerHTML = `<span class="theme-dot" style="background:${t.accent}"></span><span>${t.emoji} ${t.name}</span>`;
    btn.addEventListener('click', () => {
      state.theme = t.id;
      applyThemeSceneAndCat();
      saveState({ syncNative: false, syncWidgetOnly: true });
      renderCustomizeTab();
    });
    themeGrid.appendChild(btn);
  }

  // 24 Accessories
  const accGrid = document.getElementById('accGrid');
  accGrid.innerHTML = '';
  const noneBtn = document.createElement('button');
  noneBtn.type = 'button';
  noneBtn.className = 'acc-btn' + (!state.equipped[activeAccSlot] ? ' active' : '');
  noneBtn.innerHTML = `<span class="acc-emoji">✖️</span><span class="acc-name">Lepas</span>`;
  noneBtn.addEventListener('click', () => {
    state.equipped[activeAccSlot] = null;
    applyThemeSceneAndCat();
    saveState({ syncNative: false });
    renderCustomizeTab();
  });
  accGrid.appendChild(noneBtn);

  for (const item of WEARABLES.filter((w) => w.slot === activeAccSlot)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'acc-btn' + (state.equipped[activeAccSlot] === item.id ? ' active' : '');
    btn.innerHTML = `<span class="acc-emoji">${item.emoji}</span><span class="acc-name">${escapeHtml(item.name)}</span>`;
    btn.addEventListener('click', () => {
      state.equipped[activeAccSlot] = item.id;
      applyThemeSceneAndCat();
      saveState({ syncNative: false });
      renderCustomizeTab();
      customStage.triggerTemporaryPose('purr', 1200);
      customStage.spawnParticles('star', 4);
    });
    accGrid.appendChild(btn);
  }

  // 7-day wake chart
  const weekChart = document.getElementById('weekChart');
  weekChart.innerHTML = '';
  const wakeSet = new Set(state.stats.wakeDays || []);
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date();
    d.setDate(d.getDate() - offset);
    const k = todayKey(d);
    const ok = wakeSet.has(k);
    const cell = document.createElement('div');
    cell.className = 'week-day' + (ok ? ' done' : '');
    cell.innerHTML = `<div class="week-day-ico">${ok ? '☀️' : '·'}</div><div class="week-day-lbl">${DAY_LABELS[d.getDay()]}</div>`;
    weekChart.appendChild(cell);
  }

  // 8 Achievements
  const achGrid = document.getElementById('achGrid');
  achGrid.innerHTML = '';
  for (const a of ACHIEVEMENTS) {
    const unlocked = a.check(state.stats);
    const card = document.createElement('div');
    card.className = 'ach-card' + (unlocked ? ' unlocked' : '');
    card.innerHTML = `<div class="ach-title">${a.emoji} ${escapeHtml(a.name)}</div><div class="ach-desc">${escapeHtml(a.desc)}</div>`;
    achGrid.appendChild(card);
  }
}

/* =========================================================================
 * TAB 5: ANDROID APK PERMISSIONS
 * ========================================================================= */
async function renderApkTab() {
  const status = await getNativePermissionsStatus();
  const desc = document.getElementById('nativeModeDesc');
  const permList = document.getElementById('permList');

  if (!status.native) {
    desc.textContent = 'Berjalan di Mode Preview Web. Di APK Android, engine AlarmManager.setAlarmClock, SleepAmbientService, dan Home Screen Widget aktif penuh!';
    permList.innerHTML = `<div class="perm-row"><div><div class="perm-name">Mode Preview Web / PWA</div><div class="perm-desc">Install MeowAlarm.apk v2.3.0 (~20.8 MB Stereo HD) di HP Android-mu.</div></div><span class="tag-chip">Web Mode</span></div>`;
    return;
  }

  desc.textContent = 'Berjalan di Android APK Native v2.3.0! Pastikan Izin Notifikasi & Alarm Tepat Waktu hijau agar pop-up alarm + tombol Matikan langsung muncul.';
  const items = [
    { name: 'Izin Notifikasi (Android 13+)', desc: 'Wajib untuk layar alarm & kontrol Sleep Soundscape', ok: status.notifications === 'granted', actionLabel: 'Izinkan', action: async () => { await requestNativeNotificationPermission(); renderApkTab(); } },
    { name: 'Alarm Tepat Waktu (Exact Alarm)', desc: 'Alarm bunyi tepat di detiknya menembus Doze Mode', ok: status.exactAlarm === 'granted', actionLabel: 'Buka', action: () => openNativeExactAlarmSettings() },
    { name: 'Layar Penuh Lock Screen (Android 14+)', desc: 'Munculkan layar kucing pixel di atas Lock Screen', ok: status.fullScreenIntent === 'granted', actionLabel: 'Buka', action: () => openNativeFullScreenSettings() },
    { name: 'Optimasi Baterai', desc: 'Atur ke Tidak Dibatasi agar alarm tidak dibunuh sistem', ok: status.batteryOptimized === false, actionLabel: 'Atur', action: () => openNativeBatterySettings() },
  ];
  permList.innerHTML = '';
  for (const it of items) {
    const row = document.createElement('div');
    row.className = 'perm-row';
    row.innerHTML = `<div><div class="perm-name">${it.ok ? '✅' : '⚠️'} ${it.name}</div><div class="perm-desc">${it.desc}</div></div><button class="btn-ghost-sm" type="button">${it.ok ? 'Aktif' : it.actionLabel}</button>`;
    row.querySelector('button').addEventListener('click', it.action);
    permList.appendChild(row);
  }
}

/* =========================================================================
 * ALARM EDITOR BOTTOM SHEET
 * ========================================================================= */
function openAlarmEditor(existing = null) {
  stopAnyPreview();
  const isNew = !existing;
  editingAlarm = existing
    ? structuredClone(existing)
    : {
        id: `alarm-${Date.now()}`, hour: 6, minute: 0, label: '', days: [1, 2, 3, 4, 5],
        enabled: true, soundType: 'preset', soundId: state.defaultSoundId || 'alarm_01_sunrise_chip',
        customSoundId: null, customSoundName: '', customSoundPath: '',
        volume: 100, fadeIn: false, vibrate: true, snoozeMinutes: 5, mission: 'pet', _isNew: true,
      };

  document.getElementById('modalTitle').textContent = isNew ? 'Tambah Alarm Baru' : 'Edit Alarm';
  document.getElementById('btnDeleteAlarm').classList.toggle('hidden', isNew);
  document.getElementById('inputHour').value = pad2(editingAlarm.hour);
  document.getElementById('inputMinute').value = pad2(editingAlarm.minute);
  document.getElementById('inputLabel').value = editingAlarm.label || '';
  document.getElementById('inputVolume').value = editingAlarm.volume ?? 85;
  document.getElementById('editVolumeVal').textContent = `${editingAlarm.volume ?? 85}%`;
  document.getElementById('inputFadeIn').checked = !!editingAlarm.fadeIn;
  document.getElementById('inputVibrate').checked = editingAlarm.vibrate !== false;

  renderEditDays();
  renderEditSoundList();
  renderEditSnooze();
  renderEditMissions();
  document.getElementById('alarmModal').classList.remove('hidden');
}

function closeAlarmEditor() {
  stopAnyPreview();
  editingAlarm = null;
  document.getElementById('alarmModal').classList.add('hidden');
}

function renderEditDays() {
  const wrap = document.getElementById('editDayPills');
  wrap.innerHTML = '';
  document.getElementById('editDaysSummary').textContent = formatDaysSummary(editingAlarm.days);
  DAY_LABELS.forEach((lbl, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'day-pill' + (editingAlarm.days.includes(idx) ? ' active' : '');
    btn.textContent = lbl;
    btn.addEventListener('click', () => {
      editingAlarm.days = editingAlarm.days.includes(idx)
        ? editingAlarm.days.filter((d) => d !== idx)
        : [...editingAlarm.days, idx].sort((a, b) => a - b);
      renderEditDays();
    });
    wrap.appendChild(btn);
  });
}

function renderEditSoundList() {
  const wrap = document.getElementById('editSoundList');
  wrap.innerHTML = '';
  const rows = [
    ...PRESET_SOUNDS.map((s) => ({ soundType: 'preset', id: s.id, title: `${s.num}. ${s.name}`, sub: s.vibe })),
    ...state.customSounds.map((c) => ({ soundType: 'custom', id: c.id, title: `🎵 ${c.name}`, sub: 'Audio Custom HP', localPath: c.localPath || '', rawName: c.name })),
  ];
  for (const r of rows) {
    const selected =
      (r.soundType === 'preset' && editingAlarm.soundType === 'preset' && editingAlarm.soundId === r.id) ||
      (r.soundType === 'custom' && editingAlarm.soundType === 'custom' && editingAlarm.customSoundId === r.id);
    const playing = isPreviewPlaying(r.soundType, r.id);
    const div = document.createElement('div');
    div.className = 'edit-sound-row' + (selected ? ' selected' : '');
    div.innerHTML = `
      <div class="edit-sound-left">
        <span class="radio-dot"></span>
        <div>
          <div class="edit-sound-name">${escapeHtml(r.title)}</div>
          <div class="edit-sound-sub">${escapeHtml(r.sub)}</div>
        </div>
      </div>
      <button class="btn-ghost-sm" type="button" data-prev="1">${playing ? '■ Stop' : '▶ Dengar'}</button>
    `;
    div.addEventListener('click', (e) => {
      if (e.target.closest('[data-prev]')) {
        e.stopPropagation();
        togglePreviewSound({
          soundType: r.soundType,
          soundId: r.soundType === 'preset' ? r.id : undefined,
          customSoundId: r.soundType === 'custom' ? r.id : undefined,
          volume: Number(document.getElementById('inputVolume').value) || 85,
        });
        return;
      }
      if (r.soundType === 'preset') {
        editingAlarm.soundType = 'preset'; editingAlarm.soundId = r.id;
        editingAlarm.customSoundId = null; editingAlarm.customSoundName = ''; editingAlarm.customSoundPath = '';
      } else {
        editingAlarm.soundType = 'custom'; editingAlarm.customSoundId = r.id;
        editingAlarm.customSoundName = r.rawName; editingAlarm.customSoundPath = r.localPath;
      }
      renderEditSoundList();
    });
    wrap.appendChild(div);
  }
}

function renderEditSnooze() {
  document.querySelectorAll('#editSnoozeRow .chip-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.snooze) === Number(editingAlarm.snoozeMinutes));
  });
}

function renderEditMissions() {
  const wrap = document.getElementById('editMissionGrid');
  wrap.innerHTML = '';
  for (const m of MISSION_MODES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'mission-card' + (editingAlarm.mission === m.id ? ' active' : '');
    btn.innerHTML = `<div class="mission-title">${m.emoji} ${m.name}</div><div class="mission-desc">${m.desc}</div>`;
    btn.addEventListener('click', () => { editingAlarm.mission = m.id; renderEditMissions(); });
    wrap.appendChild(btn);
  }
}

function saveEditingAlarm() {
  if (!editingAlarm) return;
  editingAlarm.hour = Math.max(0, Math.min(23, Number(document.getElementById('inputHour').value) || 0));
  editingAlarm.minute = Math.max(0, Math.min(59, Number(document.getElementById('inputMinute').value) || 0));
  editingAlarm.label = document.getElementById('inputLabel').value.trim() || 'Alarm Kucing';
  editingAlarm.volume = Number(document.getElementById('inputVolume').value) || 85;
  editingAlarm.fadeIn = document.getElementById('inputFadeIn').checked;
  editingAlarm.vibrate = document.getElementById('inputVibrate').checked;
  editingAlarm.enabled = true;

  const isNew = editingAlarm._isNew;
  delete editingAlarm._isNew;
  if (isNew) state.alarms.push(editingAlarm);
  else {
    const idx = state.alarms.findIndex((a) => a.id === editingAlarm.id);
    if (idx >= 0) state.alarms[idx] = editingAlarm;
    else state.alarms.push(editingAlarm);
  }

  const nextAt = computeNextTrigger(editingAlarm, new Date());
  saveState();
  closeAlarmEditor();
  renderAlarmList();
  updateLiveClock();
  showToast(`⏰ Disimpan! Bunyi ${formatCountdown(nextAt)}`);
}

/* =========================================================================
 * FULL-SCREEN ALARM RINGING + ALL 6 WAKE-UP MISSIONS + GAMIFICATION REWARDS
 * ========================================================================= */
let fishMoveTimer = null;
let shakeListener = null;

function cleanupMissionHooks() {
  clearInterval(fishMoveTimer);
  fishMoveTimer = null;
  if (shakeListener) {
    window.removeEventListener('devicemotion', shakeListener);
    shakeListener = null;
  }
  document.getElementById('ringCatTapZone').onclick = null;
}

async function startRingingUI(alarm, { fromNative = false } = {}) {
  stopAnyPreview();
  stopSleepSound();
  ringingAlarm = alarm;
  ringingSnoozedThisRun = false;

  const now = new Date();
  document.getElementById('ringClock').textContent = formatTime(now.getHours(), now.getMinutes());
  document.getElementById('ringLabel').textContent = alarm.label || 'MEONG!! Bangun Cuy!';
  document.getElementById('ringSoundName').textContent = getSoundDisplayName(alarm, state.customSounds);
  document.getElementById('btnRingSnooze').textContent = `😴 Tunda ${alarm.snoozeMinutes || 5} mnt`;

  ringStage.setBasePose('alarm');
  ringStage.start();
  document.getElementById('ringOverlay').classList.remove('hidden');

  if (!fromNative) {
    unlockAudio();
    const vol = (alarm.volume ?? 85) / 100;
    if (alarm.soundType === 'custom' && alarm.customSoundId) {
      const ok = await playWebCustomSound(alarm.customSoundId, { loop: true, volume: vol, fadeIn: !!alarm.fadeIn });
      if (!ok) playPresetSound(alarm.soundId || 'alarm_01_sunrise_chip', { loop: true, volume: vol, fadeIn: !!alarm.fadeIn });
    } else {
      playPresetSound(alarm.soundId || 'alarm_01_sunrise_chip', { loop: true, volume: vol, fadeIn: !!alarm.fadeIn });
    }
    startAlarmVibration(alarm.vibrate !== false);
  }
  setupMission(alarm.mission || 'normal');
}

function recordWakeReward(usedMission) {
  const s = state.stats;
  const tKey = todayKey();
  const yest = new Date();
  yest.setDate(yest.getDate() - 1);
  const yKey = todayKey(yest);

  s.totalWakes = (s.totalWakes || 0) + 1;
  if (!ringingSnoozedThisRun) s.noSnoozeWakes = (s.noSnoozeWakes || 0) + 1;
  if (usedMission && usedMission !== 'normal') s.missionsCleared = (s.missionsCleared || 0) + 1;

  if (s.lastWakeDay !== tKey) {
    s.streak = s.lastWakeDay === yKey ? (s.streak || 0) + 1 : 1;
    s.bestStreak = Math.max(s.bestStreak || 0, s.streak);
    s.lastWakeDay = tKey;
    if (!Array.isArray(s.wakeDays)) s.wakeDays = [];
    if (!s.wakeDays.includes(tKey)) s.wakeDays.push(tKey);
    if (s.wakeDays.length > 30) s.wakeDays = s.wakeDays.slice(-30);
  }

  const bonusXp = ringingSnoozedThisRun ? 20 : 35;
  const bonusCoins = ringingSnoozedThisRun ? 10 : 20;
  s.xp = (s.xp || 0) + bonusXp;
  s.coins = (s.coins || 0) + bonusCoins;
  applyThemeSceneAndCat();
  saveState();
  return { bonusXp, bonusCoins };
}

function dismissRingingAlarm(message) {
  const mode = ringingAlarm?.mission || 'normal';
  cleanupMissionHooks();
  stopAllAudio();
  if (isNativeAndroid()) stopNativeRinging();
  ringStage.stop();
  ringingAlarm = null;
  document.getElementById('ringOverlay').classList.add('hidden');
  playSuccessChime();
  const { bonusXp, bonusCoins } = recordWakeReward(mode);
  heroStage.triggerTemporaryPose('purr', 2200);
  heroStage.spawnParticles('heart', 8);
  showToast(`${message || '☀️ Selamat pagi!'} (+${bonusXp} XP, +${bonusCoins} 🐟)`);

  // Optional MeowVerse Morning Drink Handoff -> MeowMinum
  if (state.meowMinumLinkEnabled) {
    setTimeout(() => showMorningDrinkModal(), 650);
  }
}

/* =========================================================================
 * MEOWVERSE BRIDGE (MeowAlarm <-> MeowMinum)
 * ========================================================================= */
async function refreshMeowMinumStatus() {
  meowMinumInfo = await getNativeMeowMinumStatus();
  const linked = meowMinumInfo.installed;

  const homeBadge = document.getElementById('homeMvStatus');
  const apkBadge = document.getElementById('apkMvStatus');
  const homeBtn = document.getElementById('btnHomeOpenMeowMinum');
  const apkBtn = document.getElementById('btnApkOpenMeowMinum');
  const morningBtn = document.getElementById('btnMorningGoMeowMinum');
  const toggleEl = document.getElementById('toggleMorningDrinkLink');

  if (toggleEl) toggleEl.checked = !!state.meowMinumLinkEnabled;

  if (linked) {
    const ver = meowMinumInfo.versionName ? `v${meowMinumInfo.versionName}` : 'Terpasang';
    homeBadge.textContent = `✅ Terhubung (${ver})`;
    homeBadge.classList.add('linked');
    apkBadge.textContent = `✅ Terpasang (${ver})`;
    apkBadge.classList.add('linked');
    homeBtn.textContent = '💧 Buka MeowMinum';
    apkBtn.textContent = '💧 Buka App MeowMinum';
    morningBtn.textContent = '💧 Buka MeowMinum (+250 ml)';
  } else if (meowMinumInfo.native) {
    homeBadge.textContent = 'Belum Terpasang';
    homeBadge.classList.remove('linked');
    apkBadge.textContent = 'Belum Terpasang';
    apkBadge.classList.remove('linked');
    homeBtn.textContent = '⬇️ Download MeowMinum APK';
    apkBtn.textContent = '⬇️ Install MeowMinum APK';
    morningBtn.textContent = '⬇️ Download / Buka MeowMinum';
  } else {
    homeBadge.textContent = 'MeowVerse Web';
    homeBadge.classList.remove('linked');
    apkBadge.textContent = 'Mode Web';
    apkBadge.classList.remove('linked');
    homeBtn.textContent = '💧 Buka MeowMinum Web';
    apkBtn.textContent = '💧 Buka MeowMinum Web';
    morningBtn.textContent = '💧 Lanjut ke MeowMinum Web';
  }
}

function showMorningDrinkModal() {
  document.getElementById('morningTitle').textContent = `☀️ Selamat Pagi, ${state.catName} Senang!`;
  document.getElementById('morningDesc').innerHTML = meowMinumInfo.installed
    ? `Yuk langsung minum <strong>250 ml</strong> air pagi pertamamu di <strong>MeowMinum</strong> biar makin segar!`
    : `Biar makin sehat setelah bangun, yuk catat minum air pagi <strong>250 ml</strong> di pasangan aplikasinya: <strong>MeowMinum</strong>!`;
  document.getElementById('morningDrinkModal').classList.remove('hidden');
}

async function launchMeowMinum({ preferWeb = false } = {}) {
  const res = await openMeowMinumBridge({
    catName: state.catName,
    coat: state.coat,
    drinkMl: 250,
    preferWeb,
  });
  if (res?.mode === 'app') {
    showToast('💧 Membuka aplikasi MeowMinum...');
  } else {
    showToast(preferWeb ? '🌐 Membuka MeowMinum Web...' : '⬇️ Membuka halaman download MeowMinum APK...');
  }
}

function setupMission(mode) {
  cleanupMissionHooks();
  const box = document.getElementById('missionBox');

  if (mode === 'pet') {
    let count = 0; const goal = 5;
    box.innerHTML = `<div class="mission-heading">🐾 Elus kepala ${escapeHtml(state.catName)} (0/${goal})</div><div class="progress-track"><div class="progress-fill" id="petBar" style="width:0%"></div></div><button class="btn-primary" id="btnPetMission" type="button">🐾 Elus ${escapeHtml(state.catName)}!</button>`;
    const handlePet = () => {
      if (!ringingAlarm) return;
      count++;
      ringStage.spawnParticles('heart', 5);
      playCuteMeowSfx(0.95 + count * 0.06);
      box.querySelector('.mission-heading').textContent = `🐾 Elus kepala ${state.catName} (${count}/${goal})`;
      document.getElementById('petBar').style.width = `${Math.min(100, (count / goal) * 100)}%`;
      if (count >= goal) dismissRingingAlarm(`🐾 ${state.catName} senang!`);
    };
    document.getElementById('btnPetMission').addEventListener('click', handlePet);
    document.getElementById('ringCatTapZone').onclick = handlePet;
    return;
  }

  if (mode === 'fish') {
    let caught = 0; const goal = 5;
    box.innerHTML = `<div class="mission-heading">🐟 Tangkap Ikan Pixel (0/${goal})</div><div class="progress-track"><div class="progress-fill" id="fishBar" style="width:0%"></div></div><div class="fish-pond" id="fishPond"><button class="fish-target" id="fishTarget" type="button">🐟</button></div>`;
    const pond = document.getElementById('fishPond');
    const fish = document.getElementById('fishTarget');
    const moveFish = () => {
      fish.style.left = `${Math.floor(Math.random() * Math.max(10, pond.clientWidth - 54))}px`;
      fish.style.top = `${Math.floor(Math.random() * Math.max(10, pond.clientHeight - 54))}px`;
    };
    moveFish();
    fishMoveTimer = setInterval(moveFish, 1100);
    fish.addEventListener('click', () => {
      caught++;
      ringStage.spawnParticles('star', 4);
      playCuteMeowSfx(1.1);
      box.querySelector('.mission-heading').textContent = `🐟 Tangkap Ikan Pixel (${caught}/${goal})`;
      document.getElementById('fishBar').style.width = `${Math.min(100, (caught / goal) * 100)}%`;
      if (caught >= goal) dismissRingingAlarm('🐟 5 ikan tertangkap!');
      else moveFish();
    });
    return;
  }

  if (mode === 'math') {
    let solved = 0; const goal = 2;
    let currentQ = generateMathQuestion();
    const renderMath = () => {
      box.innerHTML = `<div class="mission-heading">🧮 Hitung Cepat (${solved}/${goal})</div><div class="math-q">${currentQ.text}</div><div class="math-row"><input class="pixel-input" id="mathAns" type="number" inputmode="numeric" placeholder="Jawaban..." /><button class="btn-primary-sm" id="btnMathCheck" type="button">Jawab</button></div>`;
      const input = document.getElementById('mathAns');
      const check = () => {
        if (Number(input.value) === currentQ.answer) {
          solved++;
          ringStage.spawnParticles('star', 5);
          if (solved >= goal) dismissRingingAlarm('🧮 Otak langsung melek!');
          else { currentQ = generateMathQuestion(); renderMath(); }
        } else { input.value = ''; input.placeholder = 'Salah, coba lagi!'; input.focus(); }
      };
      document.getElementById('btnMathCheck').addEventListener('click', check);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
      setTimeout(() => input.focus(), 60);
    };
    renderMath();
    return;
  }

  if (mode === 'memory') {
    const deck = buildMemoryDeck();
    let openIdxs = [];
    let lock = false;
    let matchedPairs = 0;
    const renderMem = () => {
      box.innerHTML = `<div class="mission-heading">🃏 Cocokkan 3 Pasang Kartu (${matchedPairs}/3)</div><div class="memory-grid" id="memGrid"></div>`;
      const grid = document.getElementById('memGrid');
      deck.forEach((card, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'mem-card' + (card.matched ? ' matched' : card.flipped ? ' open' : '');
        b.textContent = card.flipped || card.matched ? card.emoji : '🐾';
        b.addEventListener('click', () => {
          if (lock || card.flipped || card.matched) return;
          card.flipped = true;
          openIdxs.push(i);
          renderMem();
          if (openIdxs.length === 2) {
            lock = true;
            const [a, c] = openIdxs;
            if (deck[a].emoji === deck[c].emoji) {
              deck[a].matched = deck[c].matched = true;
              matchedPairs++;
              ringStage.spawnParticles('star', 5);
              playCoinSfx();
              openIdxs = [];
              lock = false;
              renderMem();
              if (matchedPairs >= 3) dismissRingingAlarm('🃏 Memory Match selesai!');
            } else {
              setTimeout(() => {
                deck[a].flipped = deck[c].flipped = false;
                openIdxs = [];
                lock = false;
                renderMem();
              }, 520);
            }
          }
        });
        grid.appendChild(b);
      });
    };
    renderMem();
    return;
  }

  if (mode === 'shake') {
    let shakes = 0; const goal = 15; let lastShake = 0;
    box.innerHTML = `<div class="mission-heading">📳 Kocok HP / Tap Cepat (0/${goal})</div><div class="progress-track"><div class="progress-fill" id="shakeBar" style="width:0%"></div></div><button class="btn-primary" id="btnShakeTap" type="button">⚡ KOCOK / TAP CEPAT!</button>`;
    const bump = () => {
      if (!ringingAlarm) return;
      shakes++;
      ringStage.spawnParticles('note', 3);
      box.querySelector('.mission-heading').textContent = `📳 Kocok HP / Tap Cepat (${shakes}/${goal})`;
      document.getElementById('shakeBar').style.width = `${Math.min(100, (shakes / goal) * 100)}%`;
      if (shakes >= goal) dismissRingingAlarm('📳 Semangat pagi aktif!');
    };
    document.getElementById('btnShakeTap').addEventListener('click', bump);
    shakeListener = (ev) => {
      const acc = ev.accelerationIncludingGravity || ev.acceleration;
      if (!acc) return;
      const mag = Math.hypot(acc.x || 0, acc.y || 0, acc.z || 0);
      const now = performance.now();
      if (mag > 16.5 && now - lastShake > 160) { lastShake = now; bump(); }
    };
    window.addEventListener('devicemotion', shakeListener);
    return;
  }

  box.innerHTML = `<div class="mission-heading">☀️ Ketuk tombol di bawah untuk matikan alarm</div><button class="btn-primary" id="btnNormalStop" type="button">✅ MATIKAN ALARM</button>`;
  document.getElementById('btnNormalStop').addEventListener('click', () => dismissRingingAlarm('☀️ Selamat pagi!'));
}

/* =========================================================================
 * NAVIGATION & WIRING
 * ========================================================================= */
function switchTab(tabId) {
  stopAnyPreview();
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabId}`));
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.tab === tabId));

  if (tabId === 'sounds') renderStudioSounds();
  if (tabId === 'sleep') renderSleepTab();
  if (tabId === 'cat') { renderCustomizeTab(); customStage.start(); } else { customStage.stop(); }
  if (tabId === 'apk') { renderApkTab(); refreshMeowMinumStatus(); }
}

document.querySelectorAll('.nav-item').forEach((btn) => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

// Sleep subtabs
document.querySelectorAll('#sleepSubtabs .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#sleepSubtabs .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('#tab-sleep .subpanel').forEach((p) => p.classList.toggle('active', p.id === `sub-${btn.dataset.sub}`));
  });
});

document.getElementById('sleepVolRange').addEventListener('input', (e) => {
  const v = Number(e.target.value) || 65;
  document.getElementById('sleepVolVal').textContent = `${v}%`;
  setSleepAmbientWebVolume(v / 100);
  if (isNativeAndroid()) setNativeSleepVolume(v);
});

document.querySelectorAll('#sleepTimerChips .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    sleepTimerMins = Number(btn.dataset.mins) || 0;
    document.querySelectorAll('#sleepTimerChips .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    if (activeSleepId) {
      sleepEndAt = sleepTimerMins > 0 ? Date.now() + sleepTimerMins * 60_000 : 0;
      document.getElementById('sleepTimerBadge').textContent = sleepTimerMins > 0 ? `Timer ${sleepTimerMins} mnt` : '∞ Tanpa batas';
    }
  });
});

document.getElementById('btnStopSleepAmbient').addEventListener('click', stopSleepSound);
document.getElementById('cycleWakeTime').addEventListener('change', renderCycleCalculator);

// Timer buttons
document.querySelectorAll('#timerPresetRow .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
    timerDurationSec = Number(btn.dataset.sec) || 1200;
    timerRemainSec = timerDurationSec;
    document.querySelectorAll('#timerPresetRow .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderQuickTimer();
  });
});
document.getElementById('btnTimerToggle').addEventListener('click', toggleQuickTimer);
document.getElementById('btnTimerReset').addEventListener('click', () => {
  if (timerInterval) { clearInterval(timerInterval); timerInterval = null; }
  timerRemainSec = timerDurationSec;
  renderQuickTimer();
});

// Stopwatch buttons
document.getElementById('btnSwToggle').addEventListener('click', () => {
  swRunning = !swRunning;
  document.getElementById('btnSwToggle').textContent = swRunning ? '⏸ Jeda' : '▶ Lanjut';
  if (swRunning) { swLastTs = performance.now(); swRaf = requestAnimationFrame(tickStopwatch); }
  else if (swRaf) { cancelAnimationFrame(swRaf); swRaf = null; }
});
document.getElementById('btnSwLap').addEventListener('click', () => {
  if (swRunning) {
    swLaps.unshift(swElapsedMs);
    renderSwLaps();
  } else {
    swElapsedMs = 0; swLaps = [];
    document.getElementById('stopwatchDisplay').textContent = '00:00.00';
    document.getElementById('btnSwToggle').textContent = '▶ Mulai';
    renderSwLaps();
  }
});

// Hero cat & Feed cat
document.getElementById('heroCatBtn').addEventListener('click', () => {
  unlockAudio();
  playCuteMeowSfx(1.0);
  heroStage.triggerTemporaryPose('purr', 1600);
  heroStage.spawnParticles('heart', 6);
  const lines = [`${state.catName}: Meong~ siap bangunin!`, `${state.catName}: Jangan begadang ya cuy!`, `${state.catName}: Purrr~ enak dielus!`];
  document.getElementById('catSpeech').textContent = lines[Math.floor(Math.random() * lines.length)];
});

document.getElementById('btnFeedCat').addEventListener('click', () => {
  if (state.stats.coins < 10) { showToast('🐟 Koin kurang! Matikan alarm untuk dapat Koin Ikan!'); return; }
  state.stats.coins -= 10;
  state.stats.xp += 20;
  state.stats.snacksFed = (state.stats.snacksFed || 0) + 1;
  playCoinSfx();
  customStage.triggerTemporaryPose('purr', 1800);
  customStage.spawnParticles('heart', 8);
  applyThemeSceneAndCat();
  saveState({ syncNative: false });
  renderCustomizeTab();
  showToast(`🐟 Yum! ${state.catName} dapat +20 XP!`);
});

// Topbar & Editor buttons
document.getElementById('btnTopMeowMinum').addEventListener('click', () => launchMeowMinum({ preferWeb: !meowMinumInfo.native }));
document.getElementById('btnHomeOpenMeowMinum').addEventListener('click', () => launchMeowMinum({ preferWeb: !meowMinumInfo.native }));
document.getElementById('btnHomeWebMeowMinum').addEventListener('click', () => openExternalUrl(MEOWMINUM_WEB_URL));
document.getElementById('btnApkOpenMeowMinum').addEventListener('click', () => launchMeowMinum({ preferWeb: !meowMinumInfo.native }));
document.getElementById('btnApkDownloadMeowMinum').addEventListener('click', () => openExternalUrl(MEOWMINUM_APK_URL));
document.getElementById('btnApkWebMeowMinum').addEventListener('click', () => openExternalUrl(MEOWMINUM_WEB_URL));
document.getElementById('toggleMorningDrinkLink').addEventListener('change', (e) => {
  state.meowMinumLinkEnabled = e.target.checked;
  saveState({ syncNative: false });
  showToast(state.meowMinumLinkEnabled ? '💧 Pengingat minum pagi MeowMinum aktif!' : 'Pengingat MeowMinum dimatikan');
});
document.getElementById('btnMorningGoMeowMinum').addEventListener('click', () => {
  document.getElementById('morningDrinkModal').classList.add('hidden');
  launchMeowMinum({ preferWeb: !meowMinumInfo.native });
});
document.getElementById('btnMorningDismiss').addEventListener('click', () => {
  document.getElementById('morningDrinkModal').classList.add('hidden');
});
document.getElementById('btnMorningDisable').addEventListener('click', () => {
  state.meowMinumLinkEnabled = false;
  saveState({ syncNative: false });
  document.getElementById('morningDrinkModal').classList.add('hidden');
  refreshMeowMinumStatus();
  showToast('Pengingat MeowMinum dimatikan (bisa aktifkan lagi di tab APK)');
});
document.getElementById('btnAddAlarmTop').addEventListener('click', () => openAlarmEditor(null));
document.getElementById('btnQuickTest').addEventListener('click', () => startRingingUI(state.alarms[0] || createDefaultAlarms()[0], { fromNative: false }));
document.getElementById('btnNightstand').addEventListener('click', () => { document.getElementById('nightstandOverlay').classList.remove('hidden'); nightstandStage.start(); });
document.getElementById('btnCloseNightstand').addEventListener('click', () => { document.getElementById('nightstandOverlay').classList.add('hidden'); nightstandStage.stop(); });
document.getElementById('btnStopStudioAudio').addEventListener('click', stopAnyPreview);
document.getElementById('btnImportCustomSound').addEventListener('click', () => triggerCustomAudioImport(false));
document.getElementById('btnEditImportAudio').addEventListener('click', () => triggerCustomAudioImport(true));

document.getElementById('btnSaveCatName').addEventListener('click', () => {
  state.catName = document.getElementById('catNameInput').value.trim() || 'Mochi';
  applyThemeSceneAndCat();
  saveState();
  showToast(`🐾 Nama kucing jadi ${state.catName}!`);
});
document.querySelectorAll('.pose-test-row .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => { customStage.setBasePose(btn.dataset.pose); if (btn.dataset.pose === 'alarm') playCuteMeowSfx(1.15); });
});
document.querySelectorAll('#accSlotTabs .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeAccSlot = btn.dataset.slot;
    document.querySelectorAll('#accSlotTabs .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderCustomizeTab();
  });
});

document.getElementById('btnCancelAlarm').addEventListener('click', closeAlarmEditor);
document.getElementById('btnSaveAlarm').addEventListener('click', saveEditingAlarm);
document.getElementById('btnDeleteAlarm').addEventListener('click', () => {
  if (!editingAlarm) return;
  state.alarms = state.alarms.filter((a) => a.id !== editingAlarm.id);
  saveState();
  closeAlarmEditor();
  renderAlarmList();
  updateLiveClock();
  showToast('🗑️ Alarm dihapus');
});

function adjustTimeInput(id, delta, mod) {
  const el = document.getElementById(id);
  el.value = pad2(((Number(el.value) || 0) + delta + mod) % mod);
}
document.getElementById('btnHourUp').addEventListener('click', () => adjustTimeInput('inputHour', 1, 24));
document.getElementById('btnHourDown').addEventListener('click', () => adjustTimeInput('inputHour', -1, 24));
document.getElementById('btnMinUp').addEventListener('click', () => adjustTimeInput('inputMinute', 1, 60));
document.getElementById('btnMinDown').addEventListener('click', () => adjustTimeInput('inputMinute', -1, 60));
document.getElementById('inputVolume').addEventListener('input', (e) => { document.getElementById('editVolumeVal').textContent = `${e.target.value}%`; });

document.querySelectorAll('.day-shortcuts .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!editingAlarm) return;
    const p = btn.dataset.days;
    editingAlarm.days = p === 'once' ? [] : p === 'weekdays' ? [1,2,3,4,5] : p === 'weekend' ? [0,6] : [0,1,2,3,4,5,6];
    renderEditDays();
  });
});
document.querySelectorAll('#editSnoozeRow .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => { if (!editingAlarm) return; editingAlarm.snoozeMinutes = Number(btn.dataset.snooze) || 5; renderEditSnooze(); });
});

document.getElementById('btnRingSnooze').addEventListener('click', async () => {
  if (!ringingAlarm) return;
  ringingSnoozedThisRun = true;
  const mins = ringingAlarm.snoozeMinutes || 5;
  const copy = structuredClone(ringingAlarm);
  cleanupMissionHooks();
  stopAllAudio();
  ringStage.stop();
  ringingAlarm = null;
  document.getElementById('ringOverlay').classList.add('hidden');
  if (isNativeAndroid()) await snoozeNativeRinging(copy, mins, state.catName);
  else setTimeout(() => startRingingUI(copy, { fromNative: false }), mins * 60_000);
  showToast(`😴 Ditunda ${mins} menit!`);
});

document.getElementById('btnTestNative5s').addEventListener('click', async () => {
  const sample = state.alarms.find((a) => a.enabled) || state.alarms[0] || createDefaultAlarms()[0];
  if (isNativeAndroid()) {
    const res = await scheduleNativeTestAlarm(sample, 5, { catName: state.catName });
    showToast(res?.ok ? '⏰ Tes alarm 5 detik dijadwalkan! Kunci layar HP-mu sekarang.' : 'Cek izin Exact Alarm dulu!');
  } else {
    showToast('⏰ Mode Web: Alarm simulasi bunyi dalam 5 detik...');
    setTimeout(() => startRingingUI(sample, { fromNative: false }), 5000);
  }
});
document.getElementById('btnTestNow').addEventListener('click', () => startRingingUI(state.alarms[0] || createDefaultAlarms()[0], { fromNative: false }));

function escapeHtml(str) {
  return String(str ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

async function checkAndShowHomePermissionBanner({ autoPrompt = false } = {}) {
  const banner = document.getElementById('homePermBanner');
  if (!banner || !isNativeAndroid()) return;
  const st = await getNativePermissionsStatus();
  if (st.notifications !== 'granted') {
    if (autoPrompt) {
      await requestNativeNotificationPermission();
      const after = await getNativePermissionsStatus();
      if (after.notifications === 'granted') {
        banner.classList.add('hidden');
        return;
      }
    }
    document.getElementById('homePermText').textContent = '⚠️ Aktifkan Izin Notifikasi agar pop-up alarm + tombol Matikan langsung muncul di atas layar!';
    document.getElementById('btnHomeGrantPerm').textContent = 'Izinkan';
    document.getElementById('btnHomeGrantPerm').onclick = async () => {
      await requestNativeNotificationPermission();
      await checkAndShowHomePermissionBanner({ autoPrompt: false });
      renderApkTab();
    };
    banner.classList.remove('hidden');
    return;
  }
  if (st.exactAlarm !== 'granted') {
    document.getElementById('homePermText').textContent = '⚠️ Aktifkan izin Alarm Tepat Waktu biar alarm tidak telat saat layar mati!';
    document.getElementById('btnHomeGrantPerm').textContent = 'Buka';
    document.getElementById('btnHomeGrantPerm').onclick = () => openNativeExactAlarmSettings();
    banner.classList.remove('hidden');
    return;
  }
  banner.classList.add('hidden');
}

/* =========================================================================
 * BOOTSTRAP
 * ========================================================================= */
async function bootstrap() {
  applyThemeSceneAndCat();
  renderAlarmList();
  renderQuickTimer();
  updateLiveClock();
  refreshMeowMinumStatus();
  heroStage.start();
  setInterval(updateLiveClock, 1000);

  if (isNativeAndroid()) {
    await initNativeBridge({
      onAlarmRinging: (payload) => {
        try {
          const alarm = payload?.alarmJson ? JSON.parse(payload.alarmJson) : state.alarms[0];
          if (alarm) startRingingUI(alarm, { fromNative: true });
        } catch {}
      },
      onAlarmStopped: () => {
        if (ringingAlarm) {
          cleanupMissionHooks(); stopAllAudio(); ringStage.stop(); ringingAlarm = null;
          document.getElementById('ringOverlay').classList.add('hidden');
        }
      },
      onSleepStopped: () => {
        activeSleepId = null; sleepEndAt = 0;
        document.getElementById('sleepTimerBadge').textContent = 'Timer: Mati';
        renderSleepTab();
      },
    });
    saveState({ syncNative: true });
    await checkAndShowHomePermissionBanner({ autoPrompt: true });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) checkAndShowHomePermissionBanner({ autoPrompt: false });
    });
    const active = await getNativeActiveRinging();
    if (active) startRingingUI(active, { fromNative: true });
  } else if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

bootstrap();
