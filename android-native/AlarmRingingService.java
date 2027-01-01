package com.nurvyymelon.meowalarm;

import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.audiofx.LoudnessEnhancer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

import org.json.JSONObject;

import java.io.File;
import java.util.Calendar;

/**
 * Foreground alarm playback service (v2.3.0):
 *  - Immediate Heads-Up alarm notification banner with direct "MATIKAN" & "TUNDA" buttons
 *    so users can dismiss or snooze WITHOUT opening the app (just like stock Android Clock!).
 *  - Hardware STREAM_ALARM boost + AudioFocus + LoudnessEnhancer (+5.5 to +7.5 dB) for crisp, loud wake-up sound.
 *  - Full-Screen Intent wakes locked screens without forcing activity pop-up when screen is already unlocked.
 */
public class AlarmRingingService extends Service {
    private static final String TAG = "MeowAlarmService";
    public static final String OLD_CHANNEL_ID = "meowalarm_ringing_v1";
    public static final String CHANNEL_ID = "meowalarm_headsup_v3";
    public static final int NOTIF_ID = 42001;

    public static final String ACTION_START = "com.nurvyymelon.meowalarm.SERVICE_START";
    public static final String ACTION_STOP = "com.nurvyymelon.meowalarm.SERVICE_STOP";

    public static volatile boolean isRinging = false;
    public static volatile String activeAlarmJson = null;

    private MediaPlayer mediaPlayer;
    private LoudnessEnhancer loudnessEnhancer;
    private Vibrator vibrator;
    private Handler fadeHandler;
    private Runnable fadeRunnable;

    private AudioManager audioManager;
    private AudioFocusRequest focusRequest;
    private int savedAlarmStreamVol = -1;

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
        ensureHeadsUpChannel();

        Calendar nowCal = Calendar.getInstance();
        int hour = nowCal.get(Calendar.HOUR_OF_DAY);
        int minute = nowCal.get(Calendar.MINUTE);
        String label = "Bangun Pagi!";
        String soundType = "preset";
        String soundId = "alarm_01_sunrise_chip";
        String customPath = "";
        int volumePct = 95;
        boolean fadeIn = false;
        boolean vibrate = true;
        int snoozeMinutes = 5;

        try {
            if (alarmJson != null && !alarmJson.isEmpty()) {
                JSONObject obj = new JSONObject(alarmJson);
                hour = obj.optInt("hour", hour);
                minute = obj.optInt("minute", minute);
                label = obj.optString("label", label);
                if (label.isEmpty()) label = "Bangun Pagi!";
                soundType = obj.optString("soundType", "preset");
                soundId = obj.optString("soundId", soundId);
                customPath = obj.optString("customSoundPath", "");
                volumePct = obj.optInt("volume", 95);
                fadeIn = obj.optBoolean("fadeIn", false);
                vibrate = obj.optBoolean("vibrate", true);
                snoozeMinutes = obj.optInt("snoozeMinutes", 5);
            }
        } catch (Exception e) {
            Log.w(TAG, "Alarm JSON parse fallback", e);
        }

        String timeText = String.format("%02d:%02d", hour, minute);
        isRinging = true;
        activeAlarmJson = alarmJson;

        Notification notif = buildAlarmNotification(timeText, label, catName, alarmJson, snoozeMinutes);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, notif);
        }

        // Explicitly post to NotificationManager too so Heads-Up banner triggers immediately on OEM ROMs
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.notify(NOTIF_ID, notif);
        } catch (Exception ignored) {}

        requestAlarmAudioFocusAndBoost(volumePct);
        startMediaPlayback(soundType, soundId, customPath, volumePct, fadeIn);
        if (vibrate) startVibration();

        // Notify WebView if app is already open in foreground
        MeowAlarmPlugin.emitAlarmRinging(alarmJson);

        // Only wake full-screen Activity directly if screen is locked/off;
        // when screen is unlocked, let the Heads-Up notification banner shine so user can dismiss right from notif!
        if (isScreenLockedOrOff()) {
            try {
                Intent launch = new Intent(this, MainActivity.class);
                launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                launch.putExtra(MainActivity.EXTRA_RINGING_ALARM_JSON, alarmJson);
                startActivity(launch);
            } catch (Exception e) {
                Log.d(TAG, "Lock-screen activity launch deferred to FullScreenIntent", e);
            }
        }
    }

    private boolean isScreenLockedOrOff() {
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            boolean interactive = (pm == null) || pm.isInteractive();
            if (!interactive) return true;
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            return km != null && km.isKeyguardLocked();
        } catch (Exception e) {
            return false;
        }
    }

    private void ensureHeadsUpChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        // Clean up old silent v1 channel so Android/HyperOS/OneUI uses the new Heads-Up channel
        try { nm.deleteNotificationChannel(OLD_CHANNEL_ID); } catch (Exception ignored) {}

        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;

        NotificationChannel ch = new NotificationChannel(
            CHANNEL_ID,
            "Alarm Berbunyi (Heads-Up)",
            NotificationManager.IMPORTANCE_HIGH
        );
        ch.setDescription("Notifikasi pop-up alarm dengan tombol Matikan & Tunda langsung");

        // Non-null tiny chime sound + vibration enables true Heads-Up banner pop-up across all Android 10-16 OEMs!
        int tickId = getResources().getIdentifier("alarm_trigger_tick", "raw", getPackageName());
        if (tickId != 0) {
            Uri tickUri = Uri.parse("android.resource://" + getPackageName() + "/" + tickId);
            AudioAttributes chAttrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            ch.setSound(tickUri, chAttrs);
        }
        ch.enableVibration(true);
        ch.setVibrationPattern(new long[]{0, 220});
        ch.enableLights(true);
        ch.setLightColor(0xFFE88B42);
        ch.setBypassDnd(true);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    private Notification buildAlarmNotification(
        String timeText, String label, String catName, String alarmJson, int snoozeMinutes
    ) {
        Intent fullIntent = new Intent(this, MainActivity.class);
        fullIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        fullIntent.putExtra(MainActivity.EXTRA_RINGING_ALARM_JSON, alarmJson);
        PendingIntent fullPI = PendingIntent.getActivity(
            this,
            5001,
            fullIntent,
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

        int smallIcon = getResources().getIdentifier("ic_stat_alarm", "drawable", getPackageName());
        if (smallIcon == 0) smallIcon = android.R.drawable.ic_lock_idle_alarm;

        Bitmap largeIcon = null;
        int catDrawable = getResources().getIdentifier("ic_cat_notif", "drawable", getPackageName());
        if (catDrawable != 0) {
            largeIcon = BitmapFactory.decodeResource(getResources(), catDrawable);
        }

        String title = "⏰ " + timeText + " • " + label;
        String body = "🐾 " + catName + " membangunkanmu! Tekan Matikan atau Tunda langsung di sini.";

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(smallIcon)
            .setColor(0xFFE88B42)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setSubText("MeowAlarm")
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setOngoing(true)
            .setAutoCancel(false)
            .setOnlyAlertOnce(false)
            .setWhen(System.currentTimeMillis())
            .setShowWhen(true)
            .setContentIntent(fullPI)
            .setFullScreenIntent(fullPI, true)
            .addAction(0, "🛑 MATIKAN", stopPI)
            .addAction(0, "😴 TUNDA " + snoozeMinutes + " MNT", snoozePI);

        if (largeIcon != null) {
            b.setLargeIcon(largeIcon);
        }
        return b.build();
    }

    private void requestAlarmAudioFocusAndBoost(int volumePct) {
        try {
            audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (audioManager == null) return;

            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ALARM)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_EXCLUSIVE)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .setWillPauseWhenDucked(false)
                    .build();
                audioManager.requestAudioFocus(focusRequest);
            } else {
                audioManager.requestAudioFocus(null, AudioManager.STREAM_ALARM, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT);
            }

            // Ensure hardware STREAM_ALARM volume is loud enough to match the user's alarm slider!
            int maxVol = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            int curVol = audioManager.getStreamVolume(AudioManager.STREAM_ALARM);
            int desiredVol = Math.max(1, Math.round(maxVol * Math.max(0.55f, Math.min(1.0f, volumePct / 100f))));
            if (curVol < desiredVol) {
                savedAlarmStreamVol = curVol;
                audioManager.setStreamVolume(AudioManager.STREAM_ALARM, desiredVol, 0);
            } else {
                savedAlarmStreamVol = -1;
            }
        } catch (Exception e) {
            Log.w(TAG, "AudioFocus / Stream volume boost note", e);
        }
    }

    private void releaseAudioFocusAndRestoreVolume() {
        if (audioManager == null) return;
        try {
            if (savedAlarmStreamVol >= 0) {
                audioManager.setStreamVolume(AudioManager.STREAM_ALARM, savedAlarmStreamVol, 0);
                savedAlarmStreamVol = -1;
            }
        } catch (Exception ignored) {}
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            } else {
                audioManager.abandonAudioFocus(null);
            }
        } catch (Exception ignored) {}
        focusRequest = null;
    }

    private void startMediaPlayback(String soundType, String soundId, String customPath, int volumePct, boolean fadeIn) {
        float targetVol = Math.max(0.35f, Math.min(1.0f, volumePct / 100f));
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
                if (rawId == 0) rawId = getResources().getIdentifier("alarm_01_sunrise_chip", "raw", getPackageName());
                AssetFileDescriptor afd = getResources().openRawResourceFd(rawId);
                if (afd != null) {
                    mediaPlayer.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                    afd.close();
                }
            }

            mediaPlayer.setLooping(true);
            mediaPlayer.prepare();

            // Hardware LoudnessEnhancer (+5.5 dB normal, +7.5 dB at >=95% volume) for loud phone speaker wake-up!
            try {
                loudnessEnhancer = new LoudnessEnhancer(mediaPlayer.getAudioSessionId());
                int boostMb = volumePct >= 95 ? 750 : (volumePct >= 75 ? 550 : 300);
                loudnessEnhancer.setTargetGain(boostMb);
                loudnessEnhancer.setEnabled(true);
            } catch (Exception e) {
                Log.w(TAG, "LoudnessEnhancer unavailable on device", e);
            }

            if (fadeIn) {
                float startVol = Math.max(0.45f, targetVol * 0.50f);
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
        final int totalSteps = 10; // Fast 5-second fade-in from 50% -> 100%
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

        if (loudnessEnhancer != null) {
            try { loudnessEnhancer.setEnabled(false); loudnessEnhancer.release(); } catch (Exception ignored) {}
            loudnessEnhancer = null;
        }
        if (mediaPlayer != null) {
            try { if (mediaPlayer.isPlaying()) mediaPlayer.stop(); } catch (Exception ignored) {}
            try { mediaPlayer.release(); } catch (Exception ignored) {}
            mediaPlayer = null;
        }
        if (vibrator != null) {
            try { vibrator.cancel(); } catch (Exception ignored) {}
            vibrator = null;
        }
        releaseAudioFocusAndRestoreVolume();
    }

    private void stopAlarmAndSelf() {
        stopPlaybackOnly();
        isRinging = false;
        activeAlarmJson = null;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE);
            else stopForeground(true);
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTIF_ID);
        } catch (Exception ignored) {}
        stopSelf();
    }

    @Override
    public void onDestroy() {
        stopPlaybackOnly();
        isRinging = false;
        activeAlarmJson = null;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.cancel(NOTIF_ID);
        } catch (Exception ignored) {}
        super.onDestroy();
    }
}
