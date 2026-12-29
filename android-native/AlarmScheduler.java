package com.nurvyymelon.meowalarm;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;
import java.util.HashSet;
import java.util.Set;

/**
 * Reliable Android AlarmManager.setAlarmClock() scheduler & persistence helper.
 * Survives Doze Mode, App Standby, and device reboots (via BOOT_COMPLETED).
 */
public final class AlarmScheduler {
    private static final String TAG = "MeowAlarmScheduler";
    public static final String PREFS_NAME = "meow_alarm_native_prefs";
    public static final String KEY_ALARMS_JSON = "alarms_json";
    public static final String KEY_CAT_NAME = "cat_name";
    public static final String KEY_SCHEDULED_CODES = "scheduled_codes";

    public static final String ACTION_FIRE_ALARM = "com.nurvyymelon.meowalarm.ACTION_FIRE_ALARM";
    public static final String EXTRA_ALARM_JSON = "extra_alarm_json";
    public static final String EXTRA_ALARM_ID = "extra_alarm_id";
    public static final String EXTRA_CAT_NAME = "extra_cat_name";
    public static final String EXTRA_IS_TEST = "extra_is_test";
    public static final String EXTRA_IS_SNOOZE = "extra_is_snooze";

    public static final int TEST_REQUEST_CODE = 99001;
    public static final int SNOOZE_REQUEST_CODE = 99002;
    public static final int NAP_REQUEST_CODE = 99003;

    private AlarmScheduler() {}

    public static int requestCodeForId(String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return 10001;
        return 10000 + (Math.abs(alarmId.hashCode()) % 80000);
    }

    public static int syncAndScheduleAll(Context context, String alarmsJson, String catName) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        cancelAllPreviouslyScheduled(context, prefs);

        prefs.edit()
            .putString(KEY_ALARMS_JSON, alarmsJson != null ? alarmsJson : "[]")
            .putString(KEY_CAT_NAME, catName != null ? catName : "Mochi")
            .apply();

        return scheduleFromStoredJson(context, prefs);
    }

    public static int rescheduleAllFromPrefs(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        cancelAllPreviouslyScheduled(context, prefs);
        return scheduleFromStoredJson(context, prefs);
    }

    private static void cancelAllPreviouslyScheduled(Context context, SharedPreferences prefs) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        Set<String> oldCodes = prefs.getStringSet(KEY_SCHEDULED_CODES, null);
        if (oldCodes == null) return;
        for (String codeStr : oldCodes) {
            try {
                int code = Integer.parseInt(codeStr);
                PendingIntent pi = buildFirePendingIntent(context, code, null, null, null, false, false);
                am.cancel(pi);
                pi.cancel();
            } catch (Exception ignored) {}
        }
    }

    private static int scheduleFromStoredJson(Context context, SharedPreferences prefs) {
        String raw = prefs.getString(KEY_ALARMS_JSON, "[]");
        String catName = prefs.getString(KEY_CAT_NAME, "Mochi");
        Set<String> newCodes = new HashSet<>();
        int scheduled = 0;

        try {
            JSONArray arr = new JSONArray(raw);
            long now = System.currentTimeMillis();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject alarm = arr.optJSONObject(i);
                if (alarm == null || !alarm.optBoolean("enabled", false)) continue;
                long triggerAt = computeNextTriggerMillis(alarm, now);
                if (triggerAt <= 0) continue;

                String alarmId = alarm.optString("id", "alarm-" + i);
                int code = requestCodeForId(alarmId);
                scheduleExact(context, code, triggerAt, alarmId, alarm.toString(), catName, false, false);
                newCodes.add(String.valueOf(code));
                scheduled++;
            }
        } catch (Exception e) {
            Log.e(TAG, "Failed to parse alarms JSON", e);
        }

        prefs.edit().putStringSet(KEY_SCHEDULED_CODES, newCodes).apply();
        return scheduled;
    }

    public static void handleAlarmFired(Context context, String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return;
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String raw = prefs.getString(KEY_ALARMS_JSON, "[]");
        String catName = prefs.getString(KEY_CAT_NAME, "Mochi");

        try {
            JSONArray arr = new JSONArray(raw);
            boolean modified = false;
            for (int i = 0; i < arr.length(); i++) {
                JSONObject alarm = arr.optJSONObject(i);
                if (alarm == null) continue;
                if (!alarmId.equals(alarm.optString("id", ""))) continue;

                JSONArray days = alarm.optJSONArray("days");
                if (days != null && days.length() > 0) {
                    // Repeating alarm -> schedule next occurrence strictly after now + 2s
                    long nextAt = computeNextTriggerMillis(alarm, System.currentTimeMillis() + 2000L);
                    if (nextAt > 0) {
                        scheduleExact(context, requestCodeForId(alarmId), nextAt, alarmId, alarm.toString(), catName, false, false);
                    }
                } else {
                    // One-time alarm -> mark disabled in native mirror
                    alarm.put("enabled", false);
                    modified = true;
                }
                break;
            }
            if (modified) {
                prefs.edit().putString(KEY_ALARMS_JSON, arr.toString()).apply();
            }
        } catch (Exception e) {
            Log.e(TAG, "Failed handling fired alarm", e);
        }
    }

    public static boolean cancelOneShot(Context context, int requestCode) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;
        try {
            PendingIntent pi = buildFirePendingIntent(context, requestCode, null, null, null, false, false);
            am.cancel(pi);
            pi.cancel();
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean scheduleOneShot(
        Context context,
        int requestCode,
        long triggerAtMs,
        String alarmJson,
        String catName,
        boolean isTest,
        boolean isSnooze
    ) {
        String id = isTest ? "test-alarm" : (isSnooze ? "snooze-alarm" : "oneshot-alarm");
        try {
            JSONObject obj = new JSONObject(alarmJson);
            id = obj.optString("id", id);
        } catch (Exception ignored) {}
        return scheduleExact(context, requestCode, triggerAtMs, id, alarmJson, catName, isTest, isSnooze);
    }

    private static boolean scheduleExact(
        Context context,
        int requestCode,
        long triggerAtMs,
        String alarmId,
        String alarmJson,
        String catName,
        boolean isTest,
        boolean isSnooze
    ) {
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return false;

        PendingIntent fireIntent = buildFirePendingIntent(
            context, requestCode, alarmId, alarmJson, catName, isTest, isSnooze
        );

        Intent showAppIntent = new Intent(context, MainActivity.class);
        showAppIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent showPI = PendingIntent.getActivity(
            context,
            requestCode + 100000,
            showAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        boolean canExact = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            canExact = am.canScheduleExactAlarms();
        }

        try {
            if (canExact) {
                AlarmManager.AlarmClockInfo info = new AlarmManager.AlarmClockInfo(triggerAtMs, showPI);
                am.setAlarmClock(info, fireIntent);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, fireIntent);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, fireIntent);
            }
            return true;
        } catch (SecurityException se) {
            Log.w(TAG, "Exact alarm denied, falling back to setAndAllowWhileIdle", se);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, fireIntent);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, fireIntent);
            }
            return true;
        } catch (Exception e) {
            Log.e(TAG, "Failed to schedule alarm", e);
            return false;
        }
    }

    private static PendingIntent buildFirePendingIntent(
        Context context,
        int requestCode,
        String alarmId,
        String alarmJson,
        String catName,
        boolean isTest,
        boolean isSnooze
    ) {
        Intent intent = new Intent(context, AlarmReceiver.class);
        intent.setAction(ACTION_FIRE_ALARM);
        if (alarmId != null) intent.putExtra(EXTRA_ALARM_ID, alarmId);
        if (alarmJson != null) intent.putExtra(EXTRA_ALARM_JSON, alarmJson);
        if (catName != null) intent.putExtra(EXTRA_CAT_NAME, catName);
        intent.putExtra(EXTRA_IS_TEST, isTest);
        intent.putExtra(EXTRA_IS_SNOOZE, isSnooze);
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    /**
     * Computes next trigger timestamp in ms matching JS alarm-logic.js (0=Sun..6=Sat).
     */
    public static long computeNextTriggerMillis(JSONObject alarm, long nowMs) {
        int hour = Math.max(0, Math.min(23, alarm.optInt("hour", 6)));
        int minute = Math.max(0, Math.min(59, alarm.optInt("minute", 0)));
        JSONArray daysArr = alarm.optJSONArray("days");

        Set<Integer> allowedDays = new HashSet<>();
        if (daysArr != null) {
            for (int i = 0; i < daysArr.length(); i++) {
                int d = daysArr.optInt(i, -1);
                if (d >= 0 && d <= 6) allowedDays.add(d);
            }
        }

        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(nowMs);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);

        if (allowedDays.isEmpty()) {
            cal.set(Calendar.HOUR_OF_DAY, hour);
            cal.set(Calendar.MINUTE, minute);
            if (cal.getTimeInMillis() <= nowMs) {
                cal.add(Calendar.DAY_OF_YEAR, 1);
            }
            return cal.getTimeInMillis();
        }

        for (int offset = 0; offset < 8; offset++) {
            Calendar cand = (Calendar) cal.clone();
            cand.add(Calendar.DAY_OF_YEAR, offset);
            cand.set(Calendar.HOUR_OF_DAY, hour);
            cand.set(Calendar.MINUTE, minute);
            int jsDay = cand.get(Calendar.DAY_OF_WEEK) - 1; // Calendar.SUNDAY(1) -> 0
            if (allowedDays.contains(jsDay) && cand.getTimeInMillis() > nowMs) {
                return cand.getTimeInMillis();
            }
        }
        return -1L;
    }
}
