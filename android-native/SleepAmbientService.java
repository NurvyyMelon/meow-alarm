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
import android.util.Log;

import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;

/**
 * Background Stereo HD Sleep Soundscape Service with Auto-Stop Sleep Timer.
 * Plays res/raw/sleep_01..04.wav seamlessly while the screen is off.
 */
public class SleepAmbientService extends Service {
    private static final String TAG = "MeowSleepService";
    public static final String CHANNEL_ID = "meowalarm_sleep_v1";
    public static final int NOTIF_ID = 42002;

    public static final String ACTION_START = "com.nurvyymelon.meowalarm.SLEEP_START";
    public static final String ACTION_STOP = "com.nurvyymelon.meowalarm.SLEEP_STOP";
    public static final String ACTION_SET_VOLUME = "com.nurvyymelon.meowalarm.SLEEP_SET_VOL";

    public static final String EXTRA_SOUND_ID = "extra_sleep_sound_id";
    public static final String EXTRA_VOLUME = "extra_sleep_volume";
    public static final String EXTRA_TIMER_MINS = "extra_sleep_timer_mins";

    private MediaPlayer player;
    private Handler timerHandler;
    private Runnable stopTimerRunnable;

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null || ACTION_STOP.equals(intent.getAction())) {
            stopEverything();
            MeowAlarmPlugin.emitSleepStopped();
            return START_NOT_STICKY;
        }

        if (ACTION_SET_VOLUME.equals(intent.getAction())) {
            int volPct = intent.getIntExtra(EXTRA_VOLUME, 65);
            float v = Math.max(0.05f, Math.min(1.0f, volPct / 100f));
            if (player != null) {
                try { player.setVolume(v, v); } catch (Exception ignored) {}
            }
            return START_NOT_STICKY;
        }

        String soundId = intent.getStringExtra(EXTRA_SOUND_ID);
        if (soundId == null || soundId.isEmpty()) soundId = "sleep_01_rain_window";
        int volPct = intent.getIntExtra(EXTRA_VOLUME, 65);
        int timerMins = intent.getIntExtra(EXTRA_TIMER_MINS, 30);

        startAmbient(soundId, volPct, timerMins);
        return START_NOT_STICKY;
    }

    private void startAmbient(String soundId, int volPct, int timerMins) {
        stopPlayback();
        ensureChannel();

        Notification notif = buildNotification(soundId, timerMins);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIF_ID, notif);
        }

        float vol = Math.max(0.05f, Math.min(1.0f, volPct / 100f));
        try {
            int rawId = getResources().getIdentifier(soundId, "raw", getPackageName());
            if (rawId == 0) rawId = getResources().getIdentifier("sleep_01_rain_window", "raw", getPackageName());
            AssetFileDescriptor afd = getResources().openRawResourceFd(rawId);
            if (afd != null) {
                player = new MediaPlayer();
                player.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build());
                player.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                afd.close();
                player.setLooping(true);
                player.setVolume(vol, vol);
                player.prepare();
                player.start();
            }
        } catch (Exception e) {
            Log.e(TAG, "Failed playing sleep soundscape", e);
        }

        if (timerMins > 0) {
            timerHandler = new Handler(Looper.getMainLooper());
            stopTimerRunnable = () -> {
                stopEverything();
                MeowAlarmPlugin.emitSleepStopped();
            };
            timerHandler.postDelayed(stopTimerRunnable, timerMins * 60_000L);
        }
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL_ID, "Suara Pengantar Tidur", NotificationManager.IMPORTANCE_LOW);
        ch.setDescription("Kontrol pemutaran audio pengantar tidur MeowAlarm");
        ch.setSound(null, null);
        nm.createNotificationChannel(ch);
    }

    private Notification buildNotification(String soundId, int timerMins) {
        Intent openIntent = new Intent(this, MainActivity.class);
        PendingIntent openPI = PendingIntent.getActivity(this, 6001, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        Intent stopIntent = new Intent(this, SleepAmbientService.class);
        stopIntent.setAction(ACTION_STOP);
        PendingIntent stopPI = PendingIntent.getService(this, 6002, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        int icon = getResources().getIdentifier("ic_stat_alarm", "drawable", getPackageName());
        if (icon == 0) icon = android.R.drawable.ic_lock_idle_alarm;

        String sub = timerMins > 0 ? ("Sleep Timer: " + timerMins + " menit") : "Memutar terus-menerus";
        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(icon)
            .setContentTitle("🌙 MeowAlarm — Pengantar Tidur")
            .setContentText(sub)
            .setOngoing(true)
            .setContentIntent(openPI)
            .addAction(0, "🛑 Matikan", stopPI)
            .build();
    }

    private void stopPlayback() {
        if (timerHandler != null && stopTimerRunnable != null) {
            timerHandler.removeCallbacks(stopTimerRunnable);
        }
        timerHandler = null;
        stopTimerRunnable = null;
        if (player != null) {
            try { if (player.isPlaying()) player.stop(); } catch (Exception ignored) {}
            try { player.release(); } catch (Exception ignored) {}
            player = null;
        }
    }

    private void stopEverything() {
        stopPlayback();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) stopForeground(STOP_FOREGROUND_REMOVE);
            else stopForeground(true);
        } catch (Exception ignored) {}
        stopSelf();
    }

    @Override
    public void onDestroy() {
        stopPlayback();
        super.onDestroy();
    }
}
