/**
 * MeowAlarm v2.0.0 — Native Android Capacitor Bridge
 * Connects WebView to:
 *  - Exact AlarmManager.setAlarmClock() + Foreground AlarmRingingService
 *  - Native SleepAmbientService (background stereo sleep soundscapes + auto-stop sleep timer)
 *  - Native Home Screen Widget (MeowAlarmWidgetProvider)
 *  - Native Android Custom Audio Picker (MP3/WAV/OGG) & Android 12-16 Permission Helpers
 */

function getPlugin() {
  if (typeof window === 'undefined') return null;
  const cap = window.Capacitor;
  if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) return null;
  return cap.Plugins?.MeowAlarm || null;
}

export function isNativeAndroid() {
  return !!getPlugin();
}

export async function initNativeBridge({ onAlarmRinging, onAlarmStopped, onSleepStopped } = {}) {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    await plugin.addListener('alarmRinging', (data) => onAlarmRinging?.(data));
    await plugin.addListener('alarmStopped', (data) => onAlarmStopped?.(data));
    await plugin.addListener('sleepStopped', (data) => onSleepStopped?.(data));
  } catch {}
  return true;
}

export async function syncNativeAlarms(alarms, {
  catName = 'Mochi', coat = 'ginger', theme = 'cream', defaultSoundId = 'alarm_01_sunrise_chip',
  streak = 0, level = 1, nextTime = '--:--', nextLabel = '', nextTriggerMs = 0,
} = {}) {
  const plugin = getPlugin();
  if (!plugin) return { ok: false, scheduledCount: 0 };
  try {
    return await plugin.syncAlarms({
      alarmsJson: JSON.stringify(alarms || []),
      catName,
      coat,
      theme,
      defaultSoundId,
      streak: Number(streak) || 0,
      level: Number(level) || 1,
      nextTime,
      nextLabel,
      nextTriggerMs: Number(nextTriggerMs) || 0,
    });
  } catch {
    return { ok: false, scheduledCount: 0 };
  }
}

export async function syncNativeWidget({
  nextTime = '--:--', nextLabel = 'Tidak ada alarm', nextTriggerMs = 0,
  streak = 0, level = 1, catName = 'Mochi', coat = 'ginger', theme = 'cream', defaultSoundId = 'alarm_01_sunrise_chip',
} = {}) {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.syncWidget !== 'function') return false;
  try {
    await plugin.syncWidget({
      nextTime,
      nextLabel,
      nextTriggerMs: Number(nextTriggerMs) || 0,
      streak: Number(streak) || 0,
      level: Number(level) || 1,
      catName,
      coat,
      theme,
      defaultSoundId,
    });
    return true;
  } catch {
    return false;
  }
}

export async function scheduleNativeTestAlarm(alarm, delaySeconds = 5, { catName = 'Mochi' } = {}) {
  const plugin = getPlugin();
  if (!plugin) return { ok: false };
  try {
    return await plugin.scheduleTestAlarm({
      alarmJson: JSON.stringify(alarm),
      delaySeconds: Math.max(2, Math.min(60, Number(delaySeconds) || 5)),
      catName,
    });
  } catch {
    return { ok: false };
  }
}

export async function getNativeActiveRinging() {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    const res = await plugin.getActiveRinging();
    if (res?.ringing && res?.alarmJson) return JSON.parse(res.alarmJson);
    return null;
  } catch {
    return null;
  }
}

export async function stopNativeRinging() {
  const plugin = getPlugin();
  if (!plugin) return false;
  try { await plugin.stopRinging(); return true; } catch { return false; }
}

export async function snoozeNativeRinging(alarm, minutes = 5, catName = 'Mochi') {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    await plugin.snoozeRinging({
      alarmJson: JSON.stringify(alarm),
      minutes: Math.max(1, Math.min(60, Number(minutes) || 5)),
      catName,
    });
    return true;
  } catch {
    return false;
  }
}

export async function startNativeSleepAmbient({ soundId = 'sleep_01_rain_window', volume = 65, timerMinutes = 30 } = {}) {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    await plugin.startSleepAmbient({ soundId, volume: Number(volume) || 65, timerMinutes: Number(timerMinutes) || 0 });
    return true;
  } catch {
    return false;
  }
}

export async function setNativeSleepVolume(volume = 65) {
  const plugin = getPlugin();
  if (!plugin) return false;
  try { await plugin.setSleepVolume({ volume: Number(volume) || 65 }); return true; } catch { return false; }
}

export async function stopNativeSleepAmbient() {
  const plugin = getPlugin();
  if (!plugin) return false;
  try { await plugin.stopSleepAmbient(); return true; } catch { return false; }
}

export async function pickNativeCustomAudio() {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    const res = await plugin.pickCustomAudio();
    if (!res?.localPath) return null;
    return { id: res.id || `custom-${Date.now()}`, name: res.name || 'Audio Custom HP', localPath: res.localPath, source: 'native' };
  } catch {
    return null;
  }
}

export async function previewNativeAudio({ soundType = 'preset', soundId = 'alarm_01_sunrise_chip', localPath = '', volume = 85 } = {}) {
  const plugin = getPlugin();
  if (!plugin) return false;
  try { await plugin.previewAudio({ soundType, soundId, localPath, volume }); return true; } catch { return false; }
}

export async function stopNativePreview() {
  const plugin = getPlugin();
  if (!plugin) return false;
  try { await plugin.stopPreview(); return true; } catch { return false; }
}

export async function getNativePermissionsStatus() {
  const plugin = getPlugin();
  if (!plugin) return { native: false, notifications: 'web', exactAlarm: 'web', fullScreenIntent: 'web', batteryOptimized: false };
  try {
    const res = await plugin.getPermissionsStatus();
    return { native: true, ...res };
  } catch {
    return { native: true, notifications: 'unknown', exactAlarm: 'unknown', fullScreenIntent: 'unknown' };
  }
}

export async function requestNativeNotificationPermission() {
  const plugin = getPlugin();
  if (!plugin) return false;
  try { await plugin.requestNotificationPermission(); return true; } catch { return false; }
}

export async function openNativeExactAlarmSettings() {
  const plugin = getPlugin();
  if (!plugin) return false;
  try { await plugin.openExactAlarmSettings(); return true; } catch { return false; }
}

export async function openNativeFullScreenSettings() {
  const plugin = getPlugin();
  if (!plugin) return false;
  try { await plugin.openFullScreenSettings(); return true; } catch { return false; }
}

export const MEOWMINUM_PACKAGE = 'com.nurvyymelon.meowminum';
export const MEOWMINUM_APK_URL = 'https://github.com/NurvyyMelon/meow-minum/releases/latest/download/MeowMinum.apk';
export const MEOWMINUM_WEB_URL = 'https://nurvyymelon.github.io/meow-minum/';

export async function getNativeMeowMinumStatus() {
  const plugin = getPlugin();
  if (!plugin || typeof plugin.getMeowMinumStatus !== 'function') {
    return { native: false, installed: false, versionName: '' };
  }
  try {
    const res = await plugin.getMeowMinumStatus();
    return { native: true, installed: !!res?.installed, versionName: res?.versionName || '' };
  } catch {
    return { native: true, installed: false, versionName: '' };
  }
}

export async function openMeowMinumBridge({
  catName = 'Mochi', coat = 'ginger', drinkMl = 250, preferWeb = false,
} = {}) {
  const plugin = getPlugin();
  const fallbackUrl = preferWeb ? MEOWMINUM_WEB_URL : MEOWMINUM_APK_URL;
  if (plugin && typeof plugin.openMeowMinum === 'function') {
    try {
      return await plugin.openMeowMinum({ catName, coat, drinkMl, fallbackUrl });
    } catch {
      // fall through
    }
  }
  if (typeof window !== 'undefined') {
    window.open(MEOWMINUM_WEB_URL, '_blank', 'noopener');
  }
  return { opened: true, mode: 'web' };
}

export async function openExternalUrl(url) {
  const plugin = getPlugin();
  if (plugin && typeof plugin.openExternalUrl === 'function') {
    try { await plugin.openExternalUrl({ url }); return true; } catch {}
  }
  if (typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener');
  }
  return true;
}

export async function openNativeBatterySettings() {
  const plugin = getPlugin();
  if (!plugin) return false;
  try { await plugin.openBatterySettings(); return true; } catch { return false; }
}
