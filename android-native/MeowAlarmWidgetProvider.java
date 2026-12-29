package com.nurvyymelon.meowalarm;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.widget.RemoteViews;

import org.json.JSONObject;

import java.util.Calendar;

/**
 * Unique Interactive Pixel-Cat Sanctuary Home Screen Widget (MeowAlarm v2.1.0):
 *  - Live-rendered 24x24 pixel cat matching user's chosen coat (all 10 coats!) & dynamic pose (sleep/idle/purr)
 *  - Retro Pixel-OS / Tamagotchi console frame adapting to all 5 app themes
 *  - Interactive Tap-to-Pet Cat directly on Home Screen (switches to Purr + Hearts, rotates speech bubble & counts pets!)
 *  - 1-Tap Quick Power-Nap 20m alarm button right from Home Screen (schedules exact AlarmManager alarm or cancels it!)
 */
public class MeowAlarmWidgetProvider extends AppWidgetProvider {
    public static final String WIDGET_PREFS = "meow_alarm_widget_prefs";
    public static final String ACTION_PET_CAT = "com.nurvyymelon.meowalarm.WIDGET_PET_CAT";
    public static final String ACTION_TOGGLE_NAP = "com.nurvyymelon.meowalarm.WIDGET_TOGGLE_NAP";

    private static final String[] PET_QUOTES = new String[]{
        "Purrr~ semangat ya cuy!",
        "Meong! Enak dielus~ ♥",
        "Jangan telat bangun ya!",
        "Hehe geli tauu~ 🐾",
        "Kucing siap jaga tidurmu!",
        "Meow~ kasih ikan dong 🐟",
    };

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent == null || intent.getAction() == null) return;

        String action = intent.getAction();
        SharedPreferences prefs = context.getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);

        if (ACTION_PET_CAT.equals(action)) {
            int pets = prefs.getInt("petCount", 0) + 1;
            String quote = PET_QUOTES[pets % PET_QUOTES.length];
            prefs.edit()
                .putInt("petCount", pets)
                .putLong("lastPetMs", System.currentTimeMillis())
                .putString("speech", quote)
                .apply();
            updateAllWidgets(context);
            return;
        }

        if (ACTION_TOGGLE_NAP.equals(action)) {
            long now = System.currentTimeMillis();
            long napEndMs = prefs.getLong("napEndMs", 0L);

            if (napEndMs > now) {
                // Cancel active Power Nap
                AlarmScheduler.cancelOneShot(context, AlarmScheduler.NAP_REQUEST_CODE);
                prefs.edit()
                    .putLong("napEndMs", 0L)
                    .putString("speech", "Power Nap dibatalkan~")
                    .apply();
            } else {
                // Schedule exact 20-minute Power Nap!
                long triggerAt = now + 20 * 60_000L;
                String catName = prefs.getString("catName", "Mochi");
                String soundId = prefs.getString("defaultSoundId", "alarm_01_sunrise_chip");
                try {
                    Calendar cal = Calendar.getInstance();
                    cal.setTimeInMillis(triggerAt);
                    JSONObject napAlarm = new JSONObject();
                    napAlarm.put("id", "widget-nap-20");
                    napAlarm.put("hour", cal.get(Calendar.HOUR_OF_DAY));
                    napAlarm.put("minute", cal.get(Calendar.MINUTE));
                    napAlarm.put("label", "😴 Power Nap 20 mnt Selesai!");
                    napAlarm.put("soundType", "preset");
                    napAlarm.put("soundId", soundId);
                    napAlarm.put("volume", 90);
                    napAlarm.put("fadeIn", true);
                    napAlarm.put("vibrate", true);
                    napAlarm.put("snoozeMinutes", 5);
                    napAlarm.put("mission", "pet");

                    AlarmScheduler.scheduleOneShot(
                        context,
                        AlarmScheduler.NAP_REQUEST_CODE,
                        triggerAt,
                        napAlarm.toString(),
                        catName,
                        true,
                        false
                    );
                    prefs.edit()
                        .putLong("napEndMs", triggerAt)
                        .putString("speech", "Zzz~ bangun 20 mnt lagi!")
                        .apply();
                } catch (Exception ignored) {}
            }
            updateAllWidgets(context);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int widgetId : appWidgetIds) {
            updateOneWidget(context, appWidgetManager, widgetId);
        }
    }

    public static void updateAllWidgets(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        if (mgr == null) return;
        int[] ids = mgr.getAppWidgetIds(new ComponentName(context, MeowAlarmWidgetProvider.class));
        for (int id : ids) {
            updateOneWidget(context, mgr, id);
        }
    }

    private static String formatRemaining(long targetMs, long nowMs) {
        long diff = targetMs - nowMs;
        if (diff <= 0) return "";
        long mins = (diff + 59_999L) / 60_000L;
        if (mins < 60) return "⏳ " + mins + "m lagi";
        long h = mins / 60;
        long m = mins % 60;
        return m > 0 ? ("⏳ " + h + "j " + m + "m") : ("⏳ " + h + " jam");
    }

    private static void updateOneWidget(Context context, AppWidgetManager mgr, int widgetId) {
        SharedPreferences prefs = context.getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();

        String nextTime = prefs.getString("nextTime", "--:--");
        String nextLabel = prefs.getString("nextLabel", "Tap untuk atur alarm");
        String catName = prefs.getString("catName", "Mochi");
        String coat = prefs.getString("coat", "ginger");
        String theme = prefs.getString("theme", "cream");
        int streak = prefs.getInt("streak", 0);
        int level = prefs.getInt("level", 1);
        int petCount = prefs.getInt("petCount", 0);
        long lastPetMs = prefs.getLong("lastPetMs", 0L);
        long nextTriggerMs = prefs.getLong("nextTriggerMs", 0L);
        long napEndMs = prefs.getLong("napEndMs", 0L);
        String speech = prefs.getString("speech", "Tap kucingku untuk elus!");

        boolean napActive = napEndMs > now;
        boolean recentlyPetted = (now - lastPetMs) < 90_000L;

        int hourNow = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        boolean isNight = hourNow >= 21 || hourNow < 6;
        String pose = napActive ? "sleep" : (recentlyPetted ? "purr" : (isNight ? "sleep" : "idle"));

        int layoutId = context.getResources().getIdentifier("meow_alarm_widget", "layout", context.getPackageName());
        if (layoutId == 0) return;

        RemoteViews views = new RemoteViews(context.getPackageName(), layoutId);
        PixelCatWidgetRenderer.ThemePalette tp = PixelCatWidgetRenderer.getThemePalette(theme);

        // Render pixel-art retro frame + live pixel cat bitmap
        Bitmap frameBmp = PixelCatWidgetRenderer.renderRetroFrameBitmap(theme);
        Bitmap catBmp = PixelCatWidgetRenderer.renderCatBitmap(coat, pose, theme);

        int idBg = resId(context, "widget_bg_art");
        int idCatImg = resId(context, "widget_cat_img");
        int idHeader = resId(context, "widget_header_title");
        int idSpeech = resId(context, "widget_cat_speech");
        int idTime = resId(context, "widget_time");
        int idCountdown = resId(context, "widget_countdown");
        int idLabel = resId(context, "widget_label");
        int idStats = resId(context, "widget_stats");
        int idBtnPet = resId(context, "widget_btn_pet");
        int idBtnNap = resId(context, "widget_btn_nap");
        int idCatZone = resId(context, "widget_cat_zone");
        int idMainZone = resId(context, "widget_main_zone");

        if (idBg != 0) views.setImageViewBitmap(idBg, frameBmp);
        if (idCatImg != 0) views.setImageViewBitmap(idCatImg, catBmp);

        if (idHeader != 0) {
            views.setTextViewText(idHeader, "🐾 MEOW.OS • " + catName.toUpperCase() + " Lv." + level);
            views.setTextColor(idHeader, tp.textPrimary);
        }
        if (idSpeech != 0) {
            views.setTextViewText(idSpeech, speech);
            views.setTextColor(idSpeech, tp.textMuted);
        }

        if (napActive) {
            Calendar napCal = Calendar.getInstance();
            napCal.setTimeInMillis(napEndMs);
            String napClock = String.format("%02d:%02d", napCal.get(Calendar.HOUR_OF_DAY), napCal.get(Calendar.MINUTE));
            if (idTime != 0) { views.setTextViewText(idTime, napClock); views.setTextColor(idTime, tp.accent); }
            if (idCountdown != 0) { views.setTextViewText(idCountdown, "😴 Nap " + formatRemaining(napEndMs, now)); views.setTextColor(idCountdown, tp.textPrimary); }
            if (idLabel != 0) { views.setTextViewText(idLabel, "Power Nap 20m Aktif"); views.setTextColor(idLabel, tp.textMuted); }
        } else {
            if (idTime != 0) { views.setTextViewText(idTime, nextTime); views.setTextColor(idTime, tp.textTime); }
            String cd = nextTriggerMs > now ? formatRemaining(nextTriggerMs, now) : "Siaga";
            if (idCountdown != 0) { views.setTextViewText(idCountdown, cd); views.setTextColor(idCountdown, tp.accent); }
            if (idLabel != 0) { views.setTextViewText(idLabel, nextLabel); views.setTextColor(idLabel, tp.textPrimary); }
        }

        if (idStats != 0) {
            views.setTextViewText(idStats, "🔥 " + streak + "h  •  ♥ " + petCount);
            views.setTextColor(idStats, tp.textMuted);
        }

        if (idBtnPet != 0) {
            views.setTextViewText(idBtnPet, recentlyPetted ? "♥ Purr!" : "🐾 Elus");
            views.setTextColor(idBtnPet, tp.textPrimary);
        }
        if (idBtnNap != 0) {
            views.setTextViewText(idBtnNap, napActive ? "✖ Batal Nap" : "😴 Nap 20m");
            views.setTextColor(idBtnNap, tp.accent);
        }

        // Click intents: Tap Cat / Elus button -> Pet Cat directly on Home Screen!
        Intent petIntent = new Intent(context, MeowAlarmWidgetProvider.class);
        petIntent.setAction(ACTION_PET_CAT);
        PendingIntent petPI = PendingIntent.getBroadcast(
            context, 7101, petIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        if (idCatZone != 0) views.setOnClickPendingIntent(idCatZone, petPI);
        if (idBtnPet != 0) views.setOnClickPendingIntent(idBtnPet, petPI);

        // Click intent: 1-Tap Quick Power Nap 20m!
        Intent napIntent = new Intent(context, MeowAlarmWidgetProvider.class);
        napIntent.setAction(ACTION_TOGGLE_NAP);
        PendingIntent napPI = PendingIntent.getBroadcast(
            context, 7102, napIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        if (idBtnNap != 0) views.setOnClickPendingIntent(idBtnNap, napPI);

        // Click intent: Main clock/info area -> Open MeowAlarm App
        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPI = PendingIntent.getActivity(
            context, 7103, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        if (idMainZone != 0) views.setOnClickPendingIntent(idMainZone, openPI);

        mgr.updateAppWidget(widgetId, views);
    }

    private static int resId(Context context, String name) {
        return context.getResources().getIdentifier(name, "id", context.getPackageName());
    }
}
