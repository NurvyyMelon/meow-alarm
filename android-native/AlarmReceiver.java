package com.nurvyymelon.meowalarm;

import android.app.AlarmManager;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.Log;
import android.widget.Toast;

import androidx.core.content.ContextCompat;

/**
 * Receives exact alarm triggers, notification action buttons, and device reboot events.
 */
public class AlarmReceiver extends BroadcastReceiver {
    private static final String TAG = "MeowAlarmReceiver";
    public static final String ACTION_SNOOZE_FROM_NOTIF = "com.nurvyymelon.meowalarm.ACTION_SNOOZE_FROM_NOTIF";
    public static final String ACTION_STOP_FROM_NOTIF = "com.nurvyymelon.meowalarm.ACTION_STOP_FROM_NOTIF";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (action == null) return;

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action)
            || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
            || AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED.equals(action)) {
            AlarmScheduler.rescheduleAllFromPrefs(context);
            return;
        }

        if (ACTION_STOP_FROM_NOTIF.equals(action)) {
            context.stopService(new Intent(context, AlarmRingingService.class));
            try {
                NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.cancel(AlarmRingingService.NOTIF_ID);
            } catch (Exception ignored) {}
            MeowAlarmPlugin.emitAlarmStopped();
            new Handler(Looper.getMainLooper()).post(() ->
                Toast.makeText(context.getApplicationContext(), "🐾 MeowAlarm dimatikan!", Toast.LENGTH_SHORT).show()
            );
            return;
        }

        if (ACTION_SNOOZE_FROM_NOTIF.equals(action)) {
            String alarmJson = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_JSON);
            String catName = intent.getStringExtra(AlarmScheduler.EXTRA_CAT_NAME);
            int snoozeMins = intent.getIntExtra("snooze_minutes", 5);

            context.stopService(new Intent(context, AlarmRingingService.class));
            try {
                NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null) nm.cancel(AlarmRingingService.NOTIF_ID);
            } catch (Exception ignored) {}
            MeowAlarmPlugin.emitAlarmStopped();

            if (alarmJson != null) {
                long triggerAt = System.currentTimeMillis() + Math.max(1, snoozeMins) * 60_000L;
                AlarmScheduler.scheduleOneShot(
                    context,
                    AlarmScheduler.SNOOZE_REQUEST_CODE,
                    triggerAt,
                    alarmJson,
                    catName != null ? catName : "Mochi",
                    false,
                    true
                );
                final int minsFinal = Math.max(1, snoozeMins);
                new Handler(Looper.getMainLooper()).post(() ->
                    Toast.makeText(context.getApplicationContext(), "😴 MeowAlarm ditunda " + minsFinal + " menit", Toast.LENGTH_SHORT).show()
                );
            }
            return;
        }

        if (AlarmScheduler.ACTION_FIRE_ALARM.equals(action)) {
            PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
            PowerManager.WakeLock wl = null;
            try {
                if (pm != null) {
                    wl = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "MeowAlarm:TriggerWakeLock");
                    wl.acquire(10_000L);
                }
            } catch (Exception e) {
                Log.w(TAG, "WakeLock acquire warning", e);
            }

            try {
                String alarmId = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_ID);
                String alarmJson = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_JSON);
                String catName = intent.getStringExtra(AlarmScheduler.EXTRA_CAT_NAME);
                boolean isTest = intent.getBooleanExtra(AlarmScheduler.EXTRA_IS_TEST, false);
                boolean isSnooze = intent.getBooleanExtra(AlarmScheduler.EXTRA_IS_SNOOZE, false);

                Intent svc = new Intent(context, AlarmRingingService.class);
                svc.setAction(AlarmRingingService.ACTION_START);
                svc.putExtra(AlarmScheduler.EXTRA_ALARM_ID, alarmId);
                svc.putExtra(AlarmScheduler.EXTRA_ALARM_JSON, alarmJson);
                svc.putExtra(AlarmScheduler.EXTRA_CAT_NAME, catName != null ? catName : "Mochi");
                ContextCompat.startForegroundService(context, svc);

                if (!isTest && !isSnooze) {
                    AlarmScheduler.handleAlarmFired(context, alarmId);
                }
            } catch (Exception e) {
                Log.e(TAG, "Failed to start AlarmRingingService", e);
            } finally {
                if (wl != null && wl.isHeld()) {
                    try { wl.release(); } catch (Exception ignored) {}
                }
            }
        }
    }
}
