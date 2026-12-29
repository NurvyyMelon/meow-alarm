package com.nurvyymelon.meowalarm;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/**
 * Native Android Home Screen Widget for MeowAlarm v2.0.0:
 * Displays next active alarm time, label, cat name & wake-up streak right on the launcher.
 */
public class MeowAlarmWidgetProvider extends AppWidgetProvider {
    public static final String WIDGET_PREFS = "meow_alarm_widget_prefs";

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

    private static void updateOneWidget(Context context, AppWidgetManager mgr, int widgetId) {
        SharedPreferences prefs = context.getSharedPreferences(WIDGET_PREFS, Context.MODE_PRIVATE);
        String nextTime = prefs.getString("nextTime", "--:--");
        String nextLabel = prefs.getString("nextLabel", "Tap untuk atur alarm");
        String catName = prefs.getString("catName", "Mochi");
        int streak = prefs.getInt("streak", 0);

        int layoutId = context.getResources().getIdentifier("meow_alarm_widget", "layout", context.getPackageName());
        if (layoutId == 0) return;

        RemoteViews views = new RemoteViews(context.getPackageName(), layoutId);
        int idTitle = context.getResources().getIdentifier("widget_title", "id", context.getPackageName());
        int idTime = context.getResources().getIdentifier("widget_time", "id", context.getPackageName());
        int idLabel = context.getResources().getIdentifier("widget_label", "id", context.getPackageName());
        int idStreak = context.getResources().getIdentifier("widget_streak", "id", context.getPackageName());
        int idRoot = context.getResources().getIdentifier("widget_root", "id", context.getPackageName());

        if (idTitle != 0) views.setTextViewText(idTitle, "🐾 MeowAlarm • " + catName);
        if (idTime != 0) views.setTextViewText(idTime, nextTime);
        if (idLabel != 0) views.setTextViewText(idLabel, nextLabel);
        if (idStreak != 0) views.setTextViewText(idStreak, "🔥 Streak " + streak + " hari");

        Intent openIntent = new Intent(context, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPI = PendingIntent.getActivity(
            context, 7001, openIntent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        if (idRoot != 0) views.setOnClickPendingIntent(idRoot, openPI);

        mgr.updateAppWidget(widgetId, views);
    }
}
