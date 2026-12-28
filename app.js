/**
 * MeowAlarm v1.0.0 — Main Application Controller
 * Mobile pixel-cat custom alarm app with:
 * - 7 workspace pixel cats + 18 pixel wearables + 4 mobile themes
 * - All 6 built-in pixel-cat ringtones + custom MP3/WAV/OGG audio picker (Native APK & Browser)
 * - 4 wake-up missions (Normal, Pet Cat 5x, Catch 5 Pixel Fish, Quick Math)
 * - Native Android AlarmManager.setAlarmClock + Full-Screen Lock-Screen Alarm integration
 */
import { PALETTE_IDS, PALETTES, WEARABLES } from './cat-data.js';
import { createCatStage, drawCatFrame } from './cat-canvas.js';
import {
  PRESET_SOUNDS,
  PRESET_SOUNDS_BY_ID,
  MISSION_MODES,
  MISSION_BY_ID,
  THEMES,
  DAY_LABELS,
  pad2,
  formatTime,
  formatDaysSummary,
  computeNextTrigger,
  getSoonestAlarm,
  formatCountdown,
  getSoundDisplayName,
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
  startAlarmVibration,
  playCuteMeowSfx,
  playSuccessChime,
} from './sound-engine.js';
import {
  isNativeAndroid,
  initNativeBridge,
  syncNativeAlarms,
  scheduleNativeTestAlarm,
  getNativeActiveRinging,
  stopNativeRinging,
  snoozeNativeRinging,
  pickNativeCustomAudio,
  previewNativeAudio,
  stopNativePreview,
  getNativePermissionsStatus,
  requestNativeNotificationPermission,
  openNativeExactAlarmSettings,
  openNativeFullScreenSettings,
  openNativeBatterySettings,
} from './native-bridge.js';

const STORAGE_KEY = 'meow_alarm_state_v1';

const DEFAULT_STATE = {
  theme: 'cream',
  coat: 'ginger',
  catName: 'Mochi',
  equipped: { head: 'acc-nightcap', eyes: null, neck: null },
  defaultSoundId: 'alarm_01_sunrise_chip',
  customSounds: [], // { id, name, localPath?, source: 'native'|'web' }
  alarms: createDefaultAlarms(),
};

let state = loadState();
let activeTab = 'alarms';
let activeAccSlot = 'head';
let editingAlarm = null;
let ringingAlarm = null;
let lastWebFiredKey = '';
let toastTimer = null;
let nativePreviewPlayingId = null;

// Cat stages
const heroStage = createCatStage(document.getElementById('heroCatCanvas'), 'sleep');
const customStage = createCatStage(document.getElementById('customizeCatCanvas'), 'idle');
const ringStage = createCatStage(document.getElementById('ringCatCanvas'), 'alarm');
const nightstandStage = createCatStage(document.getElementById('nightstandCatCanvas'), 'sleep');

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      equipped: { ...DEFAULT_STATE.equipped, ...(parsed.equipped || {}) },
      alarms: Array.isArray(parsed.alarms) ? parsed.alarms : createDefaultAlarms(),
      customSounds: Array.isArray(parsed.customSounds) ? parsed.customSounds : [],
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

function saveState({ syncNative = true } = {}) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota error
  }
  if (syncNative && isNativeAndroid()) {
    syncNativeAlarms(state.alarms, { catName: state.catName, coat: state.coat });
  }
}

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
}

function applyThemeAndCat() {
  document.documentElement.dataset.theme = state.theme;
  const themeObj = THEMES.find((t) => t.id === state.theme) || THEMES[0];
  document.getElementById('metaThemeColor')?.setAttribute('content', themeObj.bg);
  document.getElementById('brandSub').textContent = `${state.catName} siap bangunin kamu`;

  for (const s of [heroStage, customStage, ringStage, nightstandStage]) {
    s.setCoat(state.coat);
    s.setEquipped(state.equipped);
  }
  const hour = new Date().getHours();
  const isNight = hour >= 21 || hour < 6;
  heroStage.setBasePose(isNight ? 'sleep' : 'idle');
}

/* =========================================================================
 * AUDIO PREVIEW (UNIFIED NATIVE + WEB)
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
    if (!custom) {
      showToast('File audio custom tidak ditemukan');
      return;
    }
    if (isNativeAndroid() && custom.localPath) {
      nativePreviewPlayingId = key;
      await previewNativeAudio({ soundType: 'custom', localPath: custom.localPath, volume });
    } else {
      const ok = await playWebCustomSound(custom.id, {
        loop: false,
        volume: volume / 100,
        onEnded: () => {
          renderStudioSounds();
          if (editingAlarm) renderEditSoundList();
        },
      });
      if (!ok) showToast('Gagal memutar file audio custom');
    }
  } else {
    if (isNativeAndroid()) {
      nativePreviewPlayingId = key;
      await previewNativeAudio({ soundType: 'preset', soundId, volume });
    } else {
      playPresetSound(soundId, {
        loop: false,
        volume: volume / 100,
        onEnded: () => {
          renderStudioSounds();
          if (editingAlarm) renderEditSoundList();
        },
      });
    }
  }

  renderStudioSounds();
  if (editingAlarm) renderEditSoundList();
}

function isPreviewPlaying(soundType, id) {
  const key = soundType === 'custom' ? `custom:${id}` : `preset:${id}`;
  if (isNativeAndroid()) return nativePreviewPlayingId === key;
  return getCurrentlyPlayingId() === id;
}

/* =========================================================================
 * IMPORT CUSTOM AUDIO (MP3 / WAV / OGG FROM PHONE OR BROWSER)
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
 * RENDER TAB 1: ALARM LIST & LIVE CLOCK
 * ========================================================================= */
function updateLiveClock() {
  const now = new Date();
  const timeStr = formatTime(now.getHours(), now.getMinutes());
  const dateStr = now.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });

  document.getElementById('liveClock').textContent = timeStr;
  document.getElementById('liveDate').textContent = dateStr;
  document.getElementById('nightstandClock').textContent = timeStr;
  document.getElementById('nightstandDate').textContent = dateStr;
  if (ringingAlarm) {
    document.getElementById('ringClock').textContent = timeStr;
  }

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

  // Update mini countdown labels without re-rendering full DOM
  document.querySelectorAll('[data-countdown-id]').forEach((el) => {
    const alarm = state.alarms.find((a) => a.id === el.dataset.countdownId);
    if (!alarm || !alarm.enabled) {
      el.textContent = 'Nonaktif';
      return;
    }
    const nextAt = computeNextTrigger(alarm, now);
    el.textContent = formatCountdown(nextAt, now);
  });

  // Web/PWA fallback trigger (when running in browser while open)
  if (!isNativeAndroid() && !ringingAlarm && now.getSeconds() === 0) {
    const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}:${now.getMinutes()}`;
    if (minuteKey !== lastWebFiredKey) {
      const due = state.alarms.find((a) => {
        if (!a.enabled) return false;
        if (a.hour !== now.getHours() || a.minute !== now.getMinutes()) return false;
        if (Array.isArray(a.days) && a.days.length > 0 && !a.days.includes(now.getDay())) return false;
        return true;
      });
      if (due) {
        lastWebFiredKey = minuteKey;
        if (!due.days || due.days.length === 0) {
          due.enabled = false;
          saveState({ syncNative: false });
          renderAlarmList();
        }
        startRingingUI(due, { fromNative: false });
      }
    }
  }
}

function renderAlarmList() {
  const listEl = document.getElementById('alarmList');
  const emptyEl = document.getElementById('emptyAlarms');
  listEl.innerHTML = '';

  if (!state.alarms.length) {
    emptyEl.classList.remove('hidden');
    return;
  }
  emptyEl.classList.add('hidden');

  const sorted = [...state.alarms].sort((a, b) => a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
  const now = new Date();

  for (const alarm of sorted) {
    const card = document.createElement('div');
    card.className = 'alarm-card' + (alarm.enabled ? '' : ' disabled');
    const soundName = getSoundDisplayName(alarm, state.customSounds);
    const mission = MISSION_BY_ID[alarm.mission] || MISSION_MODES[0];
    const nextAt = computeNextTrigger(alarm, now);
    const cdText = alarm.enabled ? formatCountdown(nextAt, now) : 'Nonaktif';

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
      const target = state.alarms.find((a) => a.id === input.dataset.toggle);
      if (!target) return;
      target.enabled = input.checked;
      saveState();
      renderAlarmList();
      updateLiveClock();
      if (target.enabled) {
        const nextAt = computeNextTrigger(target, new Date());
        showToast(`⏰ Alarm aktif (${formatCountdown(nextAt)})`);
      } else {
        showToast('Alarm dimatikan');
      }
    });
  });

  listEl.querySelectorAll('[data-edit]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = state.alarms.find((a) => a.id === el.dataset.edit);
      if (target) openAlarmEditor(target);
    });
  });

  listEl.querySelectorAll('[data-ring-test]').forEach((el) => {
    el.addEventListener('click', () => {
      const target = state.alarms.find((a) => a.id === el.dataset.ringTest);
      if (target) startRingingUI(target, { fromNative: false });
    });
  });
}

/* =========================================================================
 * RENDER TAB 2: STUDIO SUARA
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
    btn.addEventListener('click', () => {
      togglePreviewSound({ soundType: 'preset', soundId: btn.dataset.playPreset, volume: 90 });
    });
  });

  presetEl.querySelectorAll('[data-default-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.defaultSoundId = btn.dataset.defaultPreset;
      saveState({ syncNative: false });
      renderStudioSounds();
      showToast(`★ ${PRESET_SOUNDS_BY_ID[state.defaultSoundId]?.name} jadi suara default!`);
    });
  });

  // Custom audio list
  const customEl = document.getElementById('studioCustomList');
  customEl.innerHTML = '';
  if (!state.customSounds.length) {
    customEl.innerHTML = `
      <div class="empty-state">
        <div class="empty-emoji">🎧</div>
        <div class="empty-title">Belum ada audio custom</div>
        <div class="empty-sub">Ketuk <strong>+ Pilih MP3/WAV</strong> untuk memakai lagu atau rekaman suaramu sendiri sebagai nada alarm!</div>
      </div>
    `;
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
    btn.addEventListener('click', () => {
      togglePreviewSound({ soundType: 'custom', customSoundId: btn.dataset.playCustom, volume: 90 });
    });
  });

  customEl.querySelectorAll('[data-del-custom]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.delCustom;
      stopAnyPreview();
      state.customSounds = state.customSounds.filter((x) => x.id !== id);
      await deleteWebCustomAudioBlob(id);
      for (const a of state.alarms) {
        if (a.customSoundId === id) {
          a.soundType = 'preset';
          a.soundId = state.defaultSoundId;
          a.customSoundId = null;
          a.customSoundName = '';
          a.customSoundPath = '';
        }
      }
      saveState();
      renderStudioSounds();
      renderAlarmList();
      showToast('Audio custom dihapus');
    });
  });
}

/* =========================================================================
 * RENDER TAB 3: KUCING, TEMA & AKSESORIS
 * ========================================================================= */
function renderCustomizeTab() {
  document.getElementById('catNameInput').value = state.catName;

  // 7 workspace cats
  const catGrid = document.getElementById('catGrid');
  catGrid.innerHTML = '';
  for (const id of PALETTE_IDS) {
    const p = PALETTES[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-pick-btn' + (state.coat === id ? ' active' : '');
    const cv = document.createElement('canvas');
    cv.width = 72;
    cv.height = 72;
    drawCatFrame(cv.getContext('2d'), { coat: id, pose: 'idle', frameIdx: 0 });
    const lbl = document.createElement('span');
    lbl.className = 'cat-pick-lbl';
    lbl.textContent = p.name.split(' ')[0];
    btn.append(cv, lbl);
    btn.addEventListener('click', () => {
      state.coat = id;
      applyThemeAndCat();
      saveState();
      renderCustomizeTab();
      playCuteMeowSfx(1.05);
      showToast(`🐱 Kucing diganti ke ${p.name}!`);
    });
    catGrid.appendChild(btn);
  }

  // 4 themes
  const themeGrid = document.getElementById('themeGrid');
  themeGrid.innerHTML = '';
  for (const t of THEMES) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'theme-btn' + (state.theme === t.id ? ' active' : '');
    btn.innerHTML = `<span class="theme-dot" style="background:${t.accent}"></span><span>${t.emoji} ${t.name}</span>`;
    btn.addEventListener('click', () => {
      state.theme = t.id;
      applyThemeAndCat();
      saveState({ syncNative: false });
      renderCustomizeTab();
    });
    themeGrid.appendChild(btn);
  }

  // Accessories by slot
  const accGrid = document.getElementById('accGrid');
  accGrid.innerHTML = '';
  const noneBtn = document.createElement('button');
  noneBtn.type = 'button';
  noneBtn.className = 'acc-btn' + (!state.equipped[activeAccSlot] ? ' active' : '');
  noneBtn.innerHTML = `<span class="acc-emoji">✖️</span><span class="acc-name">Lepas</span>`;
  noneBtn.addEventListener('click', () => {
    state.equipped[activeAccSlot] = null;
    applyThemeAndCat();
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
      applyThemeAndCat();
      saveState({ syncNative: false });
      renderCustomizeTab();
      customStage.triggerTemporaryPose('purr', 1200);
      customStage.spawnParticles('star', 4);
    });
    accGrid.appendChild(btn);
  }
}

/* =========================================================================
 * RENDER TAB 4: ANDROID PERMISSIONS & NATIVE TEST
 * ========================================================================= */
async function renderApkTab() {
  const status = await getNativePermissionsStatus();
  const desc = document.getElementById('nativeModeDesc');
  const permList = document.getElementById('permList');

  if (!status.native) {
    desc.textContent = 'Sedang berjalan di Mode Browser/Web. Semua fitur UI, 6 suara, dan custom audio bisa langsung dicoba. Setelah dibungkus APK Android, engine AlarmManager + Lock-Screen aktif otomatis!';
    permList.innerHTML = `
      <div class="perm-row">
        <div>
          <div class="perm-name">Mode Preview Web / PWA</div>
          <div class="perm-desc">Build APK via GitHub Actions untuk mengaktifkan Exact Alarm & Full-Screen Lock Screen Android.</div>
        </div>
        <span class="tag-chip">Web Mode</span>
      </div>
    `;
    return;
  }

  desc.textContent = 'Berjalan di Android APK Native! Aktifkan izin di bawah agar alarm pasti berbunyi tepat waktu meski layar HP mati.';
  const items = [
    {
      name: 'Izin Notifikasi (Android 13+)',
      desc: 'Wajib untuk memunculkan layar & kontrol alarm',
      ok: status.notifications === 'granted',
      actionLabel: 'Izinkan',
      action: async () => { await requestNativeNotificationPermission(); renderApkTab(); },
    },
    {
      name: 'Alarm Tepat Waktu (Exact Alarm)',
      desc: 'Agar alarm bunyi tepat di detiknya menembus Doze Mode',
      ok: status.exactAlarm === 'granted',
      actionLabel: 'Buka Pengaturan',
      action: () => openNativeExactAlarmSettings(),
    },
    {
      name: 'Layar Penuh Lock Screen (Android 14+)',
      desc: 'Langsung menampilkan kucing pixel saat layar terkunci',
      ok: status.fullScreenIntent === 'granted',
      actionLabel: 'Buka Pengaturan',
      action: () => openNativeFullScreenSettings(),
    },
    {
      name: 'Optimasi Baterai',
      desc: 'Pilih "Tidak Dibatasi" agar sistem HP tidak mematikan alarm',
      ok: status.batteryOptimized === false,
      actionLabel: 'Atur Baterai',
      action: () => openNativeBatterySettings(),
    },
  ];

  permList.innerHTML = '';
  for (const it of items) {
    const row = document.createElement('div');
    row.className = 'perm-row';
    row.innerHTML = `
      <div>
        <div class="perm-name">${it.ok ? '✅' : '⚠️'} ${it.name}</div>
        <div class="perm-desc">${it.desc}</div>
      </div>
      <button class="btn-ghost-sm" type="button">${it.ok ? 'Aktif' : it.actionLabel}</button>
    `;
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
        id: `alarm-${Date.now()}`,
        hour: 6,
        minute: 0,
        label: '',
        days: [1, 2, 3, 4, 5],
        enabled: true,
        soundType: 'preset',
        soundId: state.defaultSoundId || 'alarm_01_sunrise_chip',
        customSoundId: null,
        customSoundName: '',
        customSoundPath: '',
        volume: 85,
        fadeIn: true,
        vibrate: true,
        snoozeMinutes: 5,
        mission: 'pet',
        _isNew: true,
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
    const active = editingAlarm.days.includes(idx);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'day-pill' + (active ? ' active' : '');
    btn.textContent = lbl;
    btn.addEventListener('click', () => {
      if (editingAlarm.days.includes(idx)) {
        editingAlarm.days = editingAlarm.days.filter((d) => d !== idx);
      } else {
        editingAlarm.days = [...editingAlarm.days, idx].sort((a, b) => a - b);
      }
      renderEditDays();
    });
    wrap.appendChild(btn);
  });
}

function renderEditSoundList() {
  const wrap = document.getElementById('editSoundList');
  wrap.innerHTML = '';

  const rows = [
    ...PRESET_SOUNDS.map((s) => ({
      soundType: 'preset',
      id: s.id,
      title: `${s.num}. ${s.name}`,
      sub: s.vibe,
    })),
    ...state.customSounds.map((c) => ({
      soundType: 'custom',
      id: c.id,
      title: `🎵 ${c.name}`,
      sub: 'Audio Custom HP',
      localPath: c.localPath || '',
      rawName: c.name,
    })),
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
        editingAlarm.soundType = 'preset';
        editingAlarm.soundId = r.id;
        editingAlarm.customSoundId = null;
        editingAlarm.customSoundName = '';
        editingAlarm.customSoundPath = '';
      } else {
        editingAlarm.soundType = 'custom';
        editingAlarm.customSoundId = r.id;
        editingAlarm.customSoundName = r.rawName;
        editingAlarm.customSoundPath = r.localPath;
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
    btn.innerHTML = `
      <div class="mission-title">${m.emoji} ${m.name}</div>
      <div class="mission-desc">${m.desc}</div>
    `;
    btn.addEventListener('click', () => {
      editingAlarm.mission = m.id;
      renderEditMissions();
    });
    wrap.appendChild(btn);
  }
}

function saveEditingAlarm() {
  if (!editingAlarm) return;
  const hour = Math.max(0, Math.min(23, Number(document.getElementById('inputHour').value) || 0));
  const minute = Math.max(0, Math.min(59, Number(document.getElementById('inputMinute').value) || 0));
  editingAlarm.hour = hour;
  editingAlarm.minute = minute;
  editingAlarm.label = document.getElementById('inputLabel').value.trim() || 'Alarm Kucing';
  editingAlarm.volume = Number(document.getElementById('inputVolume').value) || 85;
  editingAlarm.fadeIn = document.getElementById('inputFadeIn').checked;
  editingAlarm.vibrate = document.getElementById('inputVibrate').checked;
  editingAlarm.enabled = true;

  const isNew = editingAlarm._isNew;
  delete editingAlarm._isNew;

  if (isNew) {
    state.alarms.push(editingAlarm);
  } else {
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
 * FULL-SCREEN ALARM RINGING + 4 WAKE-UP MISSIONS
 * ========================================================================= */
let fishMoveTimer = null;

async function startRingingUI(alarm, { fromNative = false } = {}) {
  stopAnyPreview();
  ringingAlarm = alarm;

  const now = new Date();
  document.getElementById('ringClock').textContent = formatTime(now.getHours(), now.getMinutes());
  document.getElementById('ringLabel').textContent = alarm.label || `MEONG!! Bangun Cuy!`;
  document.getElementById('ringSoundName').textContent = getSoundDisplayName(alarm, state.customSounds);
  document.getElementById('btnRingSnooze').textContent = `😴 Tunda ${alarm.snoozeMinutes || 5} mnt`;

  ringStage.setBasePose('alarm');
  ringStage.start();
  document.getElementById('ringOverlay').classList.remove('hidden');

  // If triggered inside Web/Simulation (not already playing via Android Foreground Service), play audio here
  if (!fromNative) {
    unlockAudio();
    const vol = (alarm.volume ?? 85) / 100;
    if (alarm.soundType === 'custom' && alarm.customSoundId) {
      const ok = await playWebCustomSound(alarm.customSoundId, { loop: true, volume: vol, fadeIn: !!alarm.fadeIn });
      if (!ok) {
        playPresetSound(alarm.soundId || 'alarm_01_sunrise_chip', { loop: true, volume: vol, fadeIn: !!alarm.fadeIn });
      }
    } else {
      playPresetSound(alarm.soundId || 'alarm_01_sunrise_chip', { loop: true, volume: vol, fadeIn: !!alarm.fadeIn });
    }
    startAlarmVibration(alarm.vibrate !== false);
  }

  setupMission(alarm.mission || 'normal');
}

function dismissRingingAlarm(message = '☀️ Selamat pagi! Alarm dimatikan.') {
  clearInterval(fishMoveTimer);
  fishMoveTimer = null;
  stopAllAudio();
  if (isNativeAndroid()) stopNativeRinging();
  ringStage.stop();
  ringingAlarm = null;
  document.getElementById('ringOverlay').classList.add('hidden');
  playSuccessChime();
  heroStage.triggerTemporaryPose('purr', 2200);
  heroStage.spawnParticles('heart', 8);
  showToast(message);
}

function setupMission(mode) {
  clearInterval(fishMoveTimer);
  fishMoveTimer = null;
  const box = document.getElementById('missionBox');

  if (mode === 'pet') {
    let count = 0;
    const goal = 5;
    box.innerHTML = `
      <div class="mission-heading">🐾 Elus kepala ${escapeHtml(state.catName)} (${count}/${goal})</div>
      <div class="progress-track"><div class="progress-fill" id="petBar" style="width:0%"></div></div>
      <button class="btn-primary" id="btnPetMission" type="button">🐾 Elus ${escapeHtml(state.catName)}!</button>
    `;
    const handlePet = () => {
      if (!ringingAlarm) return;
      count++;
      ringStage.spawnParticles('heart', 5);
      playCuteMeowSfx(0.95 + count * 0.06);
      box.querySelector('.mission-heading').textContent = `🐾 Elus kepala ${state.catName} (${count}/${goal})`;
      document.getElementById('petBar').style.width = `${Math.min(100, (count / goal) * 100)}%`;
      if (count >= goal) {
        dismissRingingAlarm(`🐾 ${state.catName} senang! Selamat pagi!`);
      }
    };
    document.getElementById('btnPetMission').addEventListener('click', handlePet);
    document.getElementById('ringCatTapZone').onclick = handlePet;
    return;
  }

  document.getElementById('ringCatTapZone').onclick = null;

  if (mode === 'fish') {
    let caught = 0;
    const goal = 5;
    box.innerHTML = `
      <div class="mission-heading">🐟 Tangkap Ikan Pixel (${caught}/${goal})</div>
      <div class="progress-track"><div class="progress-fill" id="fishBar" style="width:0%"></div></div>
      <div class="fish-pond" id="fishPond">
        <button class="fish-target" id="fishTarget" type="button">🐟</button>
      </div>
    `;
    const pond = document.getElementById('fishPond');
    const fish = document.getElementById('fishTarget');
    const moveFish = () => {
      const maxX = Math.max(10, pond.clientWidth - 56);
      const maxY = Math.max(10, pond.clientHeight - 56);
      fish.style.left = `${Math.floor(Math.random() * maxX)}px`;
      fish.style.top = `${Math.floor(Math.random() * maxY)}px`;
    };
    moveFish();
    fishMoveTimer = setInterval(moveFish, 1150);
    fish.addEventListener('click', () => {
      caught++;
      ringStage.spawnParticles('star', 4);
      playCuteMeowSfx(1.1);
      box.querySelector('.mission-heading').textContent = `🐟 Tangkap Ikan Pixel (${caught}/${goal})`;
      document.getElementById('fishBar').style.width = `${Math.min(100, (caught / goal) * 100)}%`;
      if (caught >= goal) {
        dismissRingingAlarm('🐟 Mantap! 5 ikan tertangkap, selamat pagi!');
      } else {
        moveFish();
      }
    });
    return;
  }

  if (mode === 'math') {
    let solved = 0;
    const goal = 2;
    let currentQ = generateMathQuestion();
    const renderMath = () => {
      box.innerHTML = `
        <div class="mission-heading">🧮 Hitung Cepat (${solved}/${goal})</div>
        <div class="math-q">${currentQ.text}</div>
        <div class="math-row">
          <input class="pixel-input" id="mathAns" type="number" inputmode="numeric" placeholder="Jawaban..." />
          <button class="btn-primary-sm" id="btnMathCheck" type="button">Jawab</button>
        </div>
      `;
      const input = document.getElementById('mathAns');
      const check = () => {
        if (Number(input.value) === currentQ.answer) {
          solved++;
          ringStage.spawnParticles('star', 5);
          if (solved >= goal) {
            dismissRingingAlarm('🧮 Otak langsung melek! Selamat pagi!');
          } else {
            currentQ = generateMathQuestion();
            renderMath();
          }
        } else {
          input.value = '';
          input.placeholder = 'Salah, coba lagi!';
          input.focus();
        }
      };
      document.getElementById('btnMathCheck').addEventListener('click', check);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
      setTimeout(() => input.focus(), 60);
    };
    renderMath();
    return;
  }

  // Default: Normal Stop button
  box.innerHTML = `
    <div class="mission-heading">☀️ Ketuk tombol di bawah untuk matikan alarm</div>
    <button class="btn-primary" id="btnNormalStop" type="button">✅ MATIKAN ALARM</button>
  `;
  document.getElementById('btnNormalStop').addEventListener('click', () => {
    dismissRingingAlarm();
  });
}

/* =========================================================================
 * NAVIGATION & GLOBAL EVENT WIRING
 * ========================================================================= */
function switchTab(tabId) {
  activeTab = tabId;
  stopAnyPreview();
  document.querySelectorAll('.tab-panel').forEach((p) => p.classList.toggle('active', p.id === `tab-${tabId}`));
  document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.tab === tabId));

  if (tabId === 'sounds') renderStudioSounds();
  if (tabId === 'cat') { renderCustomizeTab(); customStage.start(); } else { customStage.stop(); }
  if (tabId === 'apk') renderApkTab();
}

document.querySelectorAll('.nav-item').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// Hero cat interaction
document.getElementById('heroCatBtn').addEventListener('click', () => {
  unlockAudio();
  playCuteMeowSfx(1.0);
  heroStage.triggerTemporaryPose('purr', 1600);
  heroStage.spawnParticles('heart', 6);
  const lines = [
    `${state.catName}: Meong~ siap bangunin!`,
    `${state.catName}: Jangan begadang ya cuy!`,
    `${state.catName}: Purrr~ enak dielus!`,
  ];
  document.getElementById('catSpeech').textContent = lines[Math.floor(Math.random() * lines.length)];
});

// Topbar & add alarm buttons
document.getElementById('btnAddAlarmTop').addEventListener('click', () => openAlarmEditor(null));
document.getElementById('btnQuickTest').addEventListener('click', () => {
  const sample = state.alarms[0] || createDefaultAlarms()[0];
  startRingingUI(sample, { fromNative: false });
});
document.getElementById('btnNightstand').addEventListener('click', () => {
  document.getElementById('nightstandOverlay').classList.remove('hidden');
  nightstandStage.start();
});
document.getElementById('btnCloseNightstand').addEventListener('click', () => {
  document.getElementById('nightstandOverlay').classList.add('hidden');
  nightstandStage.stop();
});

// Studio buttons
document.getElementById('btnStopStudioAudio').addEventListener('click', stopAnyPreview);
document.getElementById('btnImportCustomSound').addEventListener('click', () => triggerCustomAudioImport(false));
document.getElementById('btnEditImportAudio').addEventListener('click', () => triggerCustomAudioImport(true));

// Customize tab buttons
document.getElementById('btnSaveCatName').addEventListener('click', () => {
  const val = document.getElementById('catNameInput').value.trim() || 'Mochi';
  state.catName = val;
  applyThemeAndCat();
  saveState();
  showToast(`🐾 Nama kucing jadi ${val}!`);
});
document.querySelectorAll('.pose-test-row .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    customStage.setBasePose(btn.dataset.pose);
    if (btn.dataset.pose === 'alarm') playCuteMeowSfx(1.15);
  });
});
document.querySelectorAll('#accSlotTabs .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    activeAccSlot = btn.dataset.slot;
    document.querySelectorAll('#accSlotTabs .chip-btn').forEach((b) => b.classList.toggle('active', b === btn));
    renderCustomizeTab();
  });
});

// Editor modal wiring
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
  const cur = Number(el.value) || 0;
  el.value = pad2((cur + delta + mod) % mod);
}
document.getElementById('btnHourUp').addEventListener('click', () => adjustTimeInput('inputHour', 1, 24));
document.getElementById('btnHourDown').addEventListener('click', () => adjustTimeInput('inputHour', -1, 24));
document.getElementById('btnMinUp').addEventListener('click', () => adjustTimeInput('inputMinute', 1, 60));
document.getElementById('btnMinDown').addEventListener('click', () => adjustTimeInput('inputMinute', -1, 60));

document.getElementById('inputVolume').addEventListener('input', (e) => {
  document.getElementById('editVolumeVal').textContent = `${e.target.value}%`;
});

document.querySelectorAll('.day-shortcuts .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!editingAlarm) return;
    const preset = btn.dataset.days;
    if (preset === 'once') editingAlarm.days = [];
    if (preset === 'weekdays') editingAlarm.days = [1, 2, 3, 4, 5];
    if (preset === 'weekend') editingAlarm.days = [0, 6];
    if (preset === 'everyday') editingAlarm.days = [0, 1, 2, 3, 4, 5, 6];
    renderEditDays();
  });
});

document.querySelectorAll('#editSnoozeRow .chip-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!editingAlarm) return;
    editingAlarm.snoozeMinutes = Number(btn.dataset.snooze) || 5;
    renderEditSnooze();
  });
});

// Ring overlay snooze button
document.getElementById('btnRingSnooze').addEventListener('click', async () => {
  if (!ringingAlarm) return;
  const mins = ringingAlarm.snoozeMinutes || 5;
  const alarmCopy = structuredClone(ringingAlarm);
  clearInterval(fishMoveTimer);
  stopAllAudio();
  ringStage.stop();
  ringingAlarm = null;
  document.getElementById('ringOverlay').classList.add('hidden');

  if (isNativeAndroid()) {
    await snoozeNativeRinging(alarmCopy, mins, state.catName);
  } else {
    setTimeout(() => startRingingUI(alarmCopy, { fromNative: false }), mins * 60 * 1000);
  }
  showToast(`😴 Ditunda ${mins} menit!`);
});

// APK Test buttons
document.getElementById('btnTestNative5s').addEventListener('click', async () => {
  const sample = state.alarms.find((a) => a.enabled) || state.alarms[0] || createDefaultAlarms()[0];
  if (isNativeAndroid()) {
    const res = await scheduleNativeTestAlarm(sample, 5, { catName: state.catName });
    if (res?.ok) showToast('⏰ Tes alarm 5 detik dijadwalkan! Coba kunci layar HP-mu.');
    else showToast('Gagal menjadwalkan tes alarm — cek izin Exact Alarm!');
  } else {
    showToast('⏰ Mode Web: Simulasi alarm berbunyi dalam 5 detik...');
    setTimeout(() => startRingingUI(sample, { fromNative: false }), 5000);
  }
});
document.getElementById('btnTestNow').addEventListener('click', () => {
  const sample = state.alarms.find((a) => a.enabled) || state.alarms[0] || createDefaultAlarms()[0];
  startRingingUI(sample, { fromNative: false });
});

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/* =========================================================================
 * BOOTSTRAP
 * ========================================================================= */
async function bootstrap() {
  applyThemeAndCat();
  renderAlarmList();
  updateLiveClock();
  heroStage.start();
  setInterval(updateLiveClock, 1000);

  if (isNativeAndroid()) {
    await initNativeBridge({
      onAlarmRinging: (payload) => {
        try {
          const alarm = payload?.alarmJson ? JSON.parse(payload.alarmJson) : state.alarms[0];
          if (alarm) startRingingUI(alarm, { fromNative: true });
        } catch {
          // ignore
        }
      },
      onAlarmStopped: () => {
        if (ringingAlarm) {
          clearInterval(fishMoveTimer);
          stopAllAudio();
          ringStage.stop();
          ringingAlarm = null;
          document.getElementById('ringOverlay').classList.add('hidden');
        }
      },
    });
    await syncNativeAlarms(state.alarms, { catName: state.catName, coat: state.coat });
    const active = await getNativeActiveRinging();
    if (active) {
      startRingingUI(active, { fromNative: true });
    }
  } else if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

bootstrap();
