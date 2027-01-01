package com.nurvyymelon.meowalarm;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.audiofx.LoudnessEnhancer;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.OpenableColumns;
import android.provider.Settings;
import android.util.Log;

import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.lang.ref.WeakReference;

/**
 * Capacitor Plugin exposing MeowAlarm native scheduling, lock-screen alarm state,
 * custom audio file import, preview playback, and Android 12-16 permission helpers.
 */
@CapacitorPlugin(
    name = "MeowAlarm",
    permissions = {
        @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class MeowAlarmPlugin extends Plugin {
    private static final String TAG = "MeowAlarmPlugin";
    private static WeakReference<MeowAlarmPlugin> activeInstance = new WeakReference<>(null);
    private MediaPlayer previewPlayer;
    private LoudnessEnhancer previewEnhancer;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        stopPreviewInternal();
        super.handleOnDestroy();
    }

    public static void emitAlarmRinging(String alarmJson) {
        MeowAlarmPlugin plugin = activeInstance.get();
        if (plugin == null) return;
        JSObject obj = new JSObject();
        obj.put("alarmJson", alarmJson != null ? alarmJson : "");
        plugin.notifyListeners("alarmRinging", obj, true);
    }

    public static void emitAlarmStopped() {
        MeowAlarmPlugin plugin = activeInstance.get();
        if (plugin == null) return;
        plugin.notifyListeners("alarmStopped", new JSObject(), true);
    }

    public static void emitSleepStopped() {
        MeowAlarmPlugin plugin = activeInstance.get();
        if (plugin == null) return;
        plugin.notifyListeners("sleepStopped", new JSObject(), true);
    }

    @PluginMethod
    public void syncAlarms(PluginCall call) {
        String alarmsJson = call.getString("alarmsJson", "[]");
        String catName = call.getString("catName", "Mochi");
        String coat = call.getString("coat", "ginger");
        String theme = call.getString("theme", "cream");
        String defaultSoundId = call.getString("defaultSoundId", "alarm_01_sunrise_chip");
        int streak = call.getInt("streak", 0);
        int level = call.getInt("level", 1);
        String nextTime = call.getString("nextTime", "--:--");
        String nextLabel = call.getString("nextLabel", "Tap untuk atur alarm");
        long nextTriggerMs = call.getLong("nextTriggerMs", 0L);

        int count = AlarmScheduler.syncAndScheduleAll(getContext(), alarmsJson, catName);
        updateWidgetPrefs(nextTime, nextLabel, nextTriggerMs, streak, level, catName, coat, theme, defaultSoundId);

        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("scheduledCount", count);
        call.resolve(ret);
    }

    @PluginMethod
    public void syncWidget(PluginCall call) {
        String nextTime = call.getString("nextTime", "--:--");
        String nextLabel = call.getString("nextLabel", "Tidak ada alarm");
        long nextTriggerMs = call.getLong("nextTriggerMs", 0L);
        int streak = call.getInt("streak", 0);
        int level = call.getInt("level", 1);
        String catName = call.getString("catName", "Mochi");
        String coat = call.getString("coat", "ginger");
        String theme = call.getString("theme", "cream");
        String defaultSoundId = call.getString("defaultSoundId", "alarm_01_sunrise_chip");
        updateWidgetPrefs(nextTime, nextLabel, nextTriggerMs, streak, level, catName, coat, theme, defaultSoundId);
        call.resolve();
    }

    private void updateWidgetPrefs(
        String nextTime, String nextLabel, long nextTriggerMs, int streak, int level,
        String catName, String coat, String theme, String defaultSoundId
    ) {
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(
                MeowAlarmWidgetProvider.WIDGET_PREFS, Context.MODE_PRIVATE
            );
            prefs.edit()
                .putString("nextTime", nextTime)
                .putString("nextLabel", nextLabel)
                .putLong("nextTriggerMs", nextTriggerMs)
                .putInt("streak", streak)
                .putInt("level", level)
                .putString("catName", catName)
                .putString("coat", coat)
                .putString("theme", theme)
                .putString("defaultSoundId", defaultSoundId)
                .apply();
            MeowAlarmWidgetProvider.updateAllWidgets(getContext());
        } catch (Exception ignored) {}
    }

    @PluginMethod
    public void startSleepAmbient(PluginCall call) {
        String soundId = call.getString("soundId", "sleep_01_rain_window");
        int volume = call.getInt("volume", 65);
        int timerMinutes = call.getInt("timerMinutes", 30);
        Intent svc = new Intent(getContext(), SleepAmbientService.class);
        svc.setAction(SleepAmbientService.ACTION_START);
        svc.putExtra(SleepAmbientService.EXTRA_SOUND_ID, soundId);
        svc.putExtra(SleepAmbientService.EXTRA_VOLUME, volume);
        svc.putExtra(SleepAmbientService.EXTRA_TIMER_MINS, timerMinutes);
        ContextCompat.startForegroundService(getContext(), svc);
        call.resolve();
    }

    @PluginMethod
    public void setSleepVolume(PluginCall call) {
        int volume = call.getInt("volume", 65);
        Intent svc = new Intent(getContext(), SleepAmbientService.class);
        svc.setAction(SleepAmbientService.ACTION_SET_VOLUME);
        svc.putExtra(SleepAmbientService.EXTRA_VOLUME, volume);
        try { getContext().startService(svc); } catch (Exception ignored) {}
        call.resolve();
    }

    @PluginMethod
    public void stopSleepAmbient(PluginCall call) {
        getContext().stopService(new Intent(getContext(), SleepAmbientService.class));
        call.resolve();
    }

    @PluginMethod
    public void scheduleTestAlarm(PluginCall call) {
        String alarmJson = call.getString("alarmJson", "{}");
        String catName = call.getString("catName", "Mochi");
        int delaySec = Math.max(2, Math.min(60, call.getInt("delaySeconds", 5)));
        long triggerAt = System.currentTimeMillis() + delaySec * 1000L;
        boolean ok = AlarmScheduler.scheduleOneShot(
            getContext(),
            AlarmScheduler.TEST_REQUEST_CODE,
            triggerAt,
            alarmJson,
            catName,
            true,
            false
        );
        JSObject ret = new JSObject();
        ret.put("ok", ok);
        call.resolve(ret);
    }

    @PluginMethod
    public void getActiveRinging(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("ringing", AlarmRingingService.isRinging);
        ret.put("alarmJson", AlarmRingingService.activeAlarmJson != null ? AlarmRingingService.activeAlarmJson : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void stopRinging(PluginCall call) {
        getContext().stopService(new Intent(getContext(), AlarmRingingService.class));
        call.resolve();
    }

    @PluginMethod
    public void snoozeRinging(PluginCall call) {
        String alarmJson = call.getString("alarmJson", "{}");
        String catName = call.getString("catName", "Mochi");
        int mins = Math.max(1, Math.min(60, call.getInt("minutes", 5)));

        getContext().stopService(new Intent(getContext(), AlarmRingingService.class));

        long triggerAt = System.currentTimeMillis() + mins * 60_000L;
        AlarmScheduler.scheduleOneShot(
            getContext(),
            AlarmScheduler.SNOOZE_REQUEST_CODE,
            triggerAt,
            alarmJson,
            catName,
            false,
            true
        );
        call.resolve();
    }

    @PluginMethod
    public void pickCustomAudio(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("audio/*");
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "onCustomAudioPicked");
    }

    @ActivityCallback
    private void onCustomAudioPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.resolve(new JSObject());
            return;
        }
        Uri uri = result.getData().getData();
        if (uri == null) {
            call.resolve(new JSObject());
            return;
        }

        try {
            String displayName = queryDisplayName(uri);
            String id = "native-audio-" + System.currentTimeMillis();
            File dir = new File(getContext().getFilesDir(), "custom_sounds");
            if (!dir.exists()) dir.mkdirs();

            String ext = ".audio";
            int dot = displayName.lastIndexOf('.');
            if (dot > 0 && dot < displayName.length() - 1) {
                ext = displayName.substring(dot).replaceAll("[^a-zA-Z0-9.]", "");
            }
            File dest = new File(dir, id + ext);

            try (InputStream in = getContext().getContentResolver().openInputStream(uri);
                 FileOutputStream out = new FileOutputStream(dest)) {
                if (in == null) {
                    call.reject("Cannot read selected audio file");
                    return;
                }
                byte[] buf = new byte[8192];
                int read;
                while ((read = in.read(buf)) != -1) {
                    out.write(buf, 0, read);
                }
            }

            String cleanName = dot > 0 ? displayName.substring(0, dot) : displayName;
            JSObject ret = new JSObject();
            ret.put("id", id);
            ret.put("name", cleanName);
            ret.put("localPath", dest.getAbsolutePath());
            call.resolve(ret);
        } catch (Exception e) {
            Log.e(TAG, "Failed importing custom audio", e);
            call.reject("Failed to copy audio: " + e.getMessage());
        }
    }

    private String queryDisplayName(Uri uri) {
        String name = "Audio Custom HP";
        try (Cursor cursor = getContext().getContentResolver().query(uri, null, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    String found = cursor.getString(idx);
                    if (found != null && !found.trim().isEmpty()) name = found.trim();
                }
            }
        } catch (Exception ignored) {}
        return name;
    }

    @PluginMethod
    public void previewAudio(PluginCall call) {
        stopPreviewInternal();
        String soundType = call.getString("soundType", "preset");
        String soundId = call.getString("soundId", "alarm_01_sunrise_chip");
        String localPath = call.getString("localPath", "");
        int volPct = call.getInt("volume", 85);
        float vol = Math.max(0.1f, Math.min(1.0f, volPct / 100f));

        try {
            previewPlayer = new MediaPlayer();
            previewPlayer.setAudioAttributes(new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build());

            if ("custom".equals(soundType) && localPath != null && !localPath.isEmpty()) {
                previewPlayer.setDataSource(localPath);
            } else {
                int rawId = getContext().getResources().getIdentifier(soundId, "raw", getContext().getPackageName());
                if (rawId == 0) {
                    rawId = getContext().getResources().getIdentifier("alarm_01_sunrise_chip", "raw", getContext().getPackageName());
                }
                AssetFileDescriptor afd = getContext().getResources().openRawResourceFd(rawId);
                previewPlayer.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                afd.close();
            }

            previewPlayer.setVolume(vol, vol);
            previewPlayer.setOnCompletionListener(mp -> stopPreviewInternal());
            previewPlayer.prepare();
            try {
                previewEnhancer = new LoudnessEnhancer(previewPlayer.getAudioSessionId());
                previewEnhancer.setTargetGain(450);
                previewEnhancer.setEnabled(true);
            } catch (Exception ignored) {}
            previewPlayer.start();
            call.resolve();
        } catch (Exception e) {
            Log.e(TAG, "Preview playback error", e);
            stopPreviewInternal();
            call.reject("Preview failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void stopPreview(PluginCall call) {
        stopPreviewInternal();
        call.resolve();
    }

    private void stopPreviewInternal() {
        if (previewEnhancer != null) {
            try { previewEnhancer.setEnabled(false); previewEnhancer.release(); } catch (Exception ignored) {}
            previewEnhancer = null;
        }
        if (previewPlayer != null) {
            try { if (previewPlayer.isPlaying()) previewPlayer.stop(); } catch (Exception ignored) {}
            try { previewPlayer.release(); } catch (Exception ignored) {}
            previewPlayer = null;
        }
    }

    @PluginMethod
    public void getPermissionsStatus(PluginCall call) {
        Context ctx = getContext();
        String notif = "granted";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            int p = ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS);
            notif = (p == PackageManager.PERMISSION_GRANTED) ? "granted" : "denied";
        }

        String exact = "granted";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            exact = (am != null && am.canScheduleExactAlarms()) ? "granted" : "denied";
        }

        String fullScreen = "granted";
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            fullScreen = (nm != null && nm.canUseFullScreenIntent()) ? "granted" : "denied";
        }

        boolean batteryOptimized = false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                batteryOptimized = !pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
            }
        }

        JSObject ret = new JSObject();
        ret.put("notifications", notif);
        ret.put("exactAlarm", exact);
        ret.put("fullScreenIntent", fullScreen);
        ret.put("batteryOptimized", batteryOptimized);
        call.resolve(ret);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve();
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            call.resolve();
            return;
        }
        requestPermissionForAlias("notifications", call, "onNotifPermResult");
    }

    @PermissionCallback
    private void onNotifPermResult(PluginCall call) {
        call.resolve();
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void openFullScreenSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 34) {
            Intent intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
        } else {
            openAppDetailsSettings();
        }
        call.resolve();
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
        } catch (Exception e) {
            openAppDetailsSettings();
        }
        call.resolve();
    }

    @PluginMethod
    public void getMeowMinumStatus(PluginCall call) {
        JSObject ret = new JSObject();
        String pkg = "com.nurvyymelon.meowminum";
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(pkg, 0);
            ret.put("installed", true);
            ret.put("packageName", pkg);
            ret.put("versionName", info.versionName != null ? info.versionName : "installed");
        } catch (Exception e) {
            ret.put("installed", false);
            ret.put("packageName", pkg);
            ret.put("versionName", "");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void openMeowMinum(PluginCall call) {
        String pkg = "com.nurvyymelon.meowminum";
        String catName = call.getString("catName", "Mochi");
        String coat = call.getString("coat", "ginger");
        int drinkMl = call.getInt("drinkMl", 250);
        String fallbackUrl = call.getString(
            "fallbackUrl",
            "https://github.com/NurvyyMelon/meow-minum/releases/latest/download/MeowMinum.apk"
        );

        JSObject ret = new JSObject();
        try {
            Intent launch = getContext().getPackageManager().getLaunchIntentForPackage(pkg);
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                launch.putExtra("meowverse_from", "meowalarm");
                launch.putExtra("meowverse_cat_name", catName);
                launch.putExtra("meowverse_coat", coat);
                launch.putExtra("meowverse_morning_ml", drinkMl);
                getContext().startActivity(launch);
                ret.put("opened", true);
                ret.put("mode", "app");
                call.resolve(ret);
                return;
            }
        } catch (Exception e) {
            Log.w(TAG, "MeowMinum direct launch fallback", e);
        }

        try {
            Intent web = new Intent(Intent.ACTION_VIEW, Uri.parse(fallbackUrl));
            web.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(web);
            ret.put("opened", true);
            ret.put("mode", "browser");
        } catch (Exception e) {
            ret.put("opened", false);
            ret.put("mode", "error");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void openExternalUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (url != null && !url.isEmpty()) {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            } catch (Exception e) {
                Log.w(TAG, "Failed opening external URL", e);
            }
        }
        call.resolve();
    }

    private void openAppDetailsSettings() {
        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
    }
}
