package com.nurvyymelon.meowalarm;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static final String EXTRA_RINGING_ALARM_JSON = "extra_ringing_alarm_json";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MeowAlarmPlugin.class);
        super.onCreate(savedInstanceState);
        handleLockScreenBehavior(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleLockScreenBehavior(intent);
    }

    private void handleLockScreenBehavior(Intent intent) {
        boolean ringing = AlarmRingingService.isRinging
            || (intent != null && intent.hasExtra(EXTRA_RINGING_ALARM_JSON));

        if (ringing) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
            } else {
                getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                        | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                        | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
                );
            }
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

            String alarmJson = (intent != null && intent.hasExtra(EXTRA_RINGING_ALARM_JSON))
                ? intent.getStringExtra(EXTRA_RINGING_ALARM_JSON)
                : AlarmRingingService.activeAlarmJson;
            if (alarmJson != null && !alarmJson.isEmpty()) {
                MeowAlarmPlugin.emitAlarmRinging(alarmJson);
            }
        }
    }
}
