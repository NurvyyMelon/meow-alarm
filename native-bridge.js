/**
 * Native Android Capacitor Bridge for MeowAlarm APK.
 * Connects the web UI to our custom Android AlarmManager.setAlarmClock +
 * Foreground MediaPlayer AlarmRingingService + Lock-Screen FullScreenIntent +
 * Native Android Audio File Picker (MP3/WAV/OGG).
 * Safely no-ops when running in a standard desktop/mobile browser.
 */

function getPlugin() {
  if (typeof window === 'undefined') return null;
  const cap = window.Capacitor;
  if (!cap || typeof cap.isNativePlatform !== 'function' || !cap.isNativePlatform()) {
    return null;
  }
  return cap.Plugins?.MeowAlarm || null;
}

export function isNativeAndroid() {
  return !!getPlugin();
}

export async function initNativeBridge({ onAlarmRinging, onAlarmStopped } = {}) {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    await plugin.addListener('alarmRinging', (data) => {
      if (typeof onAlarmRinging === 'function') onAlarmRinging(data);
    });
    await plugin.addListener('alarmStopped', (data) => {
      if (typeof onAlarmStopped === 'function') onAlarmStopped(data);
    });
  } catch {
    // ignore listener error
  }
  return true;
}

export async function syncNativeAlarms(alarms, { catName = 'Mochi', coat = 'ginger' } = {}) {
  const plugin = getPlugin();
  if (!plugin) return { ok: false, scheduledCount: 0 };
  try {
    return await plugin.syncAlarms({
      alarmsJson: JSON.stringify(alarms || []),
      catName,
      coat,
    });
  } catch {
    return { ok: false, scheduledCount: 0 };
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
    if (res?.ringing && res?.alarmJson) {
      return JSON.parse(res.alarmJson);
    }
    return null;
  } catch {
    return null;
  }
}

export async function stopNativeRinging() {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    await plugin.stopRinging();
    return true;
  } catch {
    return false;
  }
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

export async function pickNativeCustomAudio() {
  const plugin = getPlugin();
  if (!plugin) return null;
  try {
    const res = await plugin.pickCustomAudio();
    if (!res?.localPath) return null;
    return {
      id: res.id || `custom-${Date.now()}`,
      name: res.name || 'Audio Custom HP',
      localPath: res.localPath,
      source: 'native',
    };
  } catch {
    return null;
  }
}

export async function previewNativeAudio({ soundType = 'preset', soundId = 'alarm_01_sunrise_chip', localPath = '', volume = 85 } = {}) {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    await plugin.previewAudio({ soundType, soundId, localPath, volume });
    return true;
  } catch {
    return false;
  }
}

export async function stopNativePreview() {
  const plugin = getPlugin();
  if (!plugin) return false;
  try {
    await plugin.stopPreview();
    return true;
  } catch {
    return false;
  }
}

export async function getNativePermissionsStatus() {
  const plugin = getPlugin();
  if (!plugin) {
    return {
      native: false,
      notifications: 'web',
      exactAlarm: 'web',
      fullScreenIntent: 'web',
      batteryOptimized: false,
    };
  }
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
  try {
    await plugin.requestNotificationPermission();
    return true;
  } catch {
    return false;
  }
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

export async function openNativeBatterySettings() {
  const plugin = getPlugin();
  if (!plugin) return false;
  try { await plugin.openBatterySettings(); return true; } catch { return false; }
}
