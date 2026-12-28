package com.nurvyymelon.meowalarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.io.File;

/**
 * Foreground alarm playback service:
 * - Loops built-in res/raw/alarm_01..06 WAV or user's custom MP3/WAV on USAGE_ALARM stream
 * - Supports gradual volume fade-in & rhythmic vibration
 * - Posts high-priority Full-Screen Intent notification to wake locked Android screens
 */
public class AlarmRingingService extends Service {
    private static final String TAG = "MeowAlarmService";
    public static final String CHANNEL_ID = "meowalarm_ringing_v1";
    public static final int NOTIF_ID = 42001;

    public static final String ACTION_START = "com.nurvyymelon.meowalarm.SERVICE_START";
    public static final String ACTION_STOP = "com.nurvyymelon.meowalarm.SERVICE_STOP";

    public static volatile boolean isRinging = false;
    public static volatile String activeAlarmJson = null;

    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;
    private Handler fadeHandler;
    private Runnable fadeRunnable;

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            stopAlarmAndSelf();
            return START_NOT_STICKY;
        }

        String alarmJson = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_JSON);
        String catName = intent.getStringExtra(AlarmScheduler.EXTRA_CAT_NAME);
        if (catName == null || catName.isEmpty()) catName = "Mochi";

        startRinging(alarmJson, catName);
        return START_NOT_STICKY;
    }

    private void startRinging(String alarmJson, String catName) {
        stopPlaybackOnly();
        ensureChannel();

        String label = "Bangun Pagi!";
        String soundType = "preset";
        String soundId = "alarm_01_sunrise_chip";
        String customPath = "";
        int volumePct = 85;
        boolean fadeIn = true;
        boolean vibrate = true;
        int snoozeMinutes = 5;

        try {
            if (alarmJson != null && !alarmJson.isEmpty()) {
                JSONObject obj = new JSONObject(alarmJson);
                label = obj.optString("label", label);
                if (label.isEmpty()) label = "Bangun Pagi!";
                soundType = obj.optString("soundType", "preset");
                soundId = obj.optString("soundId", soundId);
                customPath = obj.optString("customSoundPath", "");
                volumePct = obj.optInt("volume", 85);
                fadeIn = obj.optBoolean("fadeIn", true);
                vibrate = obj.optBoolean("vibrate", true);
                snoozeMinutes = obj.optInt("snoozeMinutes", 5);
            }
        } catch (Exception e) {
            Log.w(TAG, "Alarm JSON parse fallback", e);
        }

        isRinging = true;
        activeAlarmJson = alarmJson;

        Notification notif = buildAlarmNotification(label, catName, alarmJson, snoozeMinutes);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, notif);
        }

        startMediaPlayback(soundType, soundId, customPath, volumePct, fadeIn);
        if (vibrate) startVibration();

        // Notify WebView if alive & launch full-screen activity
        MeowAlarmPlugin.emitAlarmRinging(alarmJson);
        try {
            Intent launch = new Intent(this, MainActivity.class);
            launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            launch.putExtra(MainActivity.EXTRA_RINGING_ALARM_JSON, alarmJson);
            startActivity(launch);
        } catch (Exception e) {
            Log.d(TAG, "Direct activity launch deferred to FullScreenIntent", e);
        }
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;

        NotificationChannel ch = new NotificationChannel(
            CHANNEL_ID,
            "Alarm Bangun MeowAlarm",
            NotificationManager.IMPORTANCE_HIGH
        );
        ch.setDescription("Alarm layar penuh dengan suara kucing pixel custom");
        ch.setSound(null, null); // Audio is played directly via looping MediaPlayer on USAGE_ALARM
        ch.enableVibration(false);
        ch.setBypassDnd(true);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    private Notification buildAlarmNotification(String label, String catName, String alarmJson, int snoozeMinutes) {
        Intent fullIntent = new Intent(this, MainActivity.class);
        fullIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        fullIntent.putExtra(MainActivity.EXTRA_RINGING_ALARM_JSON, alarmJson);
        PendingIntent fullPI = PendingIntent.getActivity(
            this,
            5001,
            fullIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent snoozeIntent = new Intent(this, AlarmReceiver.class);
        snoozeIntent.setAction(AlarmReceiver.ACTION_SNOOZE_FROM_NOTIF);
        snoozeIntent.putExtra(AlarmScheduler.EXTRA_ALARM_JSON, alarmJson);
        snoozeIntent.putExtra(AlarmScheduler.EXTRA_CAT_NAME, catName);
        snoozeIntent.putExtra("snooze_minutes", snoozeMinutes);
        PendingIntent snoozePI = PendingIntent.getBroadcast(
            this,
            5002,
            snoozeIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Intent stopIntent = new Intent(this, AlarmReceiver.class);
        stopIntent.setAction(AlarmReceiver.ACTION_STOP_FROM_NOTIF);
        PendingIntent stopPI = PendingIntent.getBroadcast(
            this,
            5003,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        int smallIcon = getResources().getIdentifier("ic_stat_alarm", "drawable", getPackageName());
        if (smallIcon == 0) smallIcon = android.R.drawable.ic_lock_idle_alarm;

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(smallIcon)
            .setContentTitle("🐾 " + catName + " membangunkanmu!")
            .setContentText(label)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(fullPI)
            .setFullScreenIntent(fullPI, true)
            .addAction(0, "😴 Tunda " + snoozeMinutes + " mnt", snoozePI)
            .addAction(0, "🛑 Matikan", stopPI)
            .build();
    }

    private void startMediaPlayback(String soundType, String soundId, String customPath, int volumePct, boolean fadeIn) {
        float targetVol = Math.max(0.15f, Math.min(1.0f, volumePct / 100f));
        try {
            mediaPlayer = new MediaPlayer();
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            mediaPlayer.setAudioAttributes(attrs);

            boolean loadedCustom = false;
            if ("custom".equals(soundType) && customPath != null && !customPath.isEmpty()) {
                File f = new File(customPath);
                if (f.exists() && f.canRead()) {
                    mediaPlayer.setDataSource(f.getAbsolutePath());
                    loadedCustom = true;
                }
            }

            if (!loadedCustom) {
                int rawId = getResources().getIdentifier(soundId, "raw", getPackageName());
                if (rawId == 0) {
                    rawId = getResources().getIdentifier("alarm_01_sunrise_chip", "raw", getPackageName());
                }
                AssetFileDescriptor afd = getResources().openRawResourceFd(rawId);
                if (afd != null) {
                    mediaPlayer.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                    afd.close();
                }
            }

            mediaPlayer.setLooping(true);
            mediaPlayer.prepare();

            if (fadeIn) {
                float startVol = Math.max(0.12f, targetVol * 0.15f);
                mediaPlayer.setVolume(startVol, startVol);
                mediaPlayer.start();
                startFadeIn(startVol, targetVol);
            } else {
                mediaPlayer.setVolume(targetVol, targetVol);
                mediaPlayer.start();
            }
        } catch (Exception e) {
            Log.e(TAG, "Error playing alarm audio", e);
        }
    }

    private void startFadeIn(final float startVol, final float targetVol) {
        fadeHandler = new Handler(Looper.getMainLooper());
        final int totalSteps = 24; // 12 seconds
        final int[] step = {0};
        fadeRunnable = new Runnable() {
            @Override
            public void run() {
                if (mediaPlayer == null || !isRinging) return;
                step[0]++;
                float frac = Math.min(1f, step[0] / (float) totalSteps);
                float v = startVol + (targetVol - startVol) * frac;
                try { mediaPlayer.setVolume(v, v); } catch (Exception ignored) {}
                if (step[0] < totalSteps && fadeHandler != null) {
                    fadeHandler.postDelayed(this, 500L);
                }
            }
        };
        fadeHandler.postDelayed(fadeRunnable, 500L);
    }

    private void startVibration() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) vibrator = vm.getDefaultVibrator();
            } else {
                vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator == null || !vibrator.hasVibrator()) return;

            long[] pattern = new long[]{0, 500, 300, 500, 600};
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                VibrationEffect effect = VibrationEffect.createWaveform(pattern, 0);
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
                vibrator.vibrate(effect, attrs);
            } else {
                vibrator.vibrate(pattern, 0);
            }
        } catch (Exception e) {
            Log.w(TAG, "Vibration error", e);
        }
    }

    private void stopPlaybackOnly() {
        if (fadeHandler != null && fadeRunnable != null) {
            fadeHandler.removeCallbacks(fadeRunnable);
        }
        fadeHandler = null;
        fadeRunnable = null;

        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
            } catch (Exception ignored) {}
            try { mediaPlayer.release(); } catch (Exception ignored) {}
            mediaPlayer = null;
        }
        if (vibrator != null) {
            try { vibrator.cancel(); } catch (Exception ignored) {}
            vibrator = null;
        }
    }

    private void stopAlarmAndSelf() {
        stopPlaybackOnly();
        isRinging = false;
        activeAlarmJson = null;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
        } catch (Exception ignored) {}
        stopSelf();
    }

    @Override
    public void onDestroy() {
        stopPlaybackOnly();
        isRinging = false;
        activeAlarmJson = null;
        super.onDestroy();
    }
}
