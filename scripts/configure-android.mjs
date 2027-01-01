/**
 * Configures the generated Capacitor Android project for MeowAlarm v2.0.0 MEGA APK:
 *  - Bundles ALL 16 True-Stereo HD WAV files (12 alarms + 4 sleep soundscapes) into res/raw/
 *  - Installs 7 native Java classes (AlarmManager, RingingService, SleepAmbientService, Home Widget)
 *  - Copies widget XML resources, status-bar cat icon, and pixel-cat launcher icons
 *  - Patches AndroidManifest.xml with full permissions, services, receivers & lock-screen flags
 *  - Configures aaptOptions { noCompress 'wav' } for instant zero-latency MediaPlayer streaming
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const androidRes = path.join(rootDir, 'android', 'app', 'src', 'main', 'res');
const manifestPath = path.join(rootDir, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');

const SOUND_FILES = [
  'alarm_01_sunrise_chip.wav',
  'alarm_02_cozy_musicbox.wav',
  'alarm_03_pixel_arcade.wav',
  'alarm_04_boss_alarm.wav',
  'alarm_05_kyoto_chime.wav',
  'alarm_06_midnight_lofi.wav',
  'alarm_07_dungeon_boss.wav',
  'alarm_08_tropical_beach.wav',
  'alarm_09_jazz_cafe.wav',
  'alarm_10_sakura_waltz.wav',
  'alarm_11_cyber_meow.wav',
  'alarm_12_cat_choir.wav',
  'sleep_01_rain_window.wav',
  'sleep_02_cat_purr_bed.wav',
  'sleep_03_night_crickets.wav',
  'sleep_04_lullaby_stars.wav',
  'alarm_trigger_tick.wav',
];

const JAVA_FILES = [
  'MainActivity.java',
  'MeowAlarmPlugin.java',
  'AlarmScheduler.java',
  'AlarmReceiver.java',
  'AlarmRingingService.java',
  'SleepAmbientService.java',
  'MeowAlarmWidgetProvider.java',
  'PixelCatWidgetRenderer.java',
];

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

async function copyResources() {
  const rawDir = path.join(androidRes, 'raw');
  const drawableDir = path.join(androidRes, 'drawable');
  const layoutDir = path.join(androidRes, 'layout');
  const xmlDir = path.join(androidRes, 'xml');
  await fs.mkdir(rawDir, { recursive: true });
  await fs.mkdir(drawableDir, { recursive: true });
  await fs.mkdir(layoutDir, { recursive: true });
  await fs.mkdir(xmlDir, { recursive: true });

  for (const file of SOUND_FILES) {
    await fs.copyFile(path.join(rootDir, 'android-resources', 'sounds', file), path.join(rawDir, file));
  }
  await fs.copyFile(path.join(rootDir, 'android-resources', 'ic_stat_alarm.png'), path.join(drawableDir, 'ic_stat_alarm.png'));
  await fs.copyFile(path.join(rootDir, 'icons', 'icon-192.png'), path.join(drawableDir, 'ic_cat_notif.png'));

  // Widget XML resources
  const widgetResSrc = path.join(rootDir, 'android-native', 'res');
  await fs.copyFile(path.join(widgetResSrc, 'meow_alarm_widget.xml'), path.join(layoutDir, 'meow_alarm_widget.xml'));
  await fs.copyFile(path.join(widgetResSrc, 'meow_alarm_widget_info.xml'), path.join(xmlDir, 'meow_alarm_widget_info.xml'));
  await fs.copyFile(path.join(widgetResSrc, 'widget_alarm_bg.xml'), path.join(drawableDir, 'widget_alarm_bg.xml'));
  await fs.copyFile(path.join(widgetResSrc, 'widget_btn_pill.xml'), path.join(drawableDir, 'widget_btn_pill.xml'));

  console.log(`Copied ${SOUND_FILES.length} stereo HD WAVs, status icon & Home Screen Widget XMLs.`);
}

async function copyLauncherIcons() {
  const stdIcon = path.join(rootDir, 'icons', 'icon-512.png');
  const maskIcon = path.join(rootDir, 'icons', 'icon-maskable-512.png');
  const mipmapDirs = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];

  for (const dirName of mipmapDirs) {
    const dir = path.join(androidRes, dirName);
    if (!(await exists(dir))) continue;
    await fs.copyFile(stdIcon, path.join(dir, 'ic_launcher.png'));
    await fs.copyFile(stdIcon, path.join(dir, 'ic_launcher_round.png'));
    await fs.copyFile(maskIcon, path.join(dir, 'ic_launcher_foreground.png'));
  }

  await fs.writeFile(
    path.join(androidRes, 'values', 'ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FDF6EA</color>\n</resources>\n`,
    'utf8',
  );
  console.log('Updated Android launcher icons with pixel cat alarm icon.');
}

async function installNativeAlarmEngine() {
  const srcDir = path.join(rootDir, 'android-native');
  const destDir = path.join(rootDir, 'android', 'app', 'src', 'main', 'java', 'com', 'nurvyymelon', 'meowalarm');
  await fs.mkdir(destDir, { recursive: true });
  for (const file of JAVA_FILES) {
    await fs.copyFile(path.join(srcDir, file), path.join(destDir, file));
  }
  console.log(`Installed ${JAVA_FILES.length} native Java classes.`);
}

async function patchAndroidManifest() {
  let xml = await fs.readFile(manifestPath, 'utf8');

  const requiredPermissions = [
    'android.permission.POST_NOTIFICATIONS',
    'android.permission.SCHEDULE_EXACT_ALARM',
    'android.permission.USE_EXACT_ALARM',
    'android.permission.USE_FULL_SCREEN_INTENT',
    'android.permission.RECEIVE_BOOT_COMPLETED',
    'android.permission.VIBRATE',
    'android.permission.WAKE_LOCK',
    'android.permission.FOREGROUND_SERVICE',
    'android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK',
  ];

  const missing = requiredPermissions.filter((p) => !xml.includes(p));
  if (missing.length > 0) {
    const block = missing.map((p) => `    <uses-permission android:name="${p}" />`).join('\n');
    xml = xml.replace('</manifest>', `${block}\n</manifest>`);
  }

  if (!xml.includes('android:showWhenLocked')) {
    xml = xml.replace(
      'android:name=".MainActivity"',
      'android:name=".MainActivity"\n            android:showWhenLocked="true"\n            android:turnScreenOn="true"',
    );
  }

  if (!xml.includes('AlarmRingingService')) {
    const components = `        <service
            android:name=".AlarmRingingService"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback" />

        <service
            android:name=".SleepAmbientService"
            android:exported="false"
            android:foregroundServiceType="mediaPlayback" />

        <receiver
            android:name=".AlarmReceiver"
            android:exported="true"
            android:directBootAware="true">
            <intent-filter>
                <action android:name="com.nurvyymelon.meowalarm.ACTION_FIRE_ALARM" />
                <action android:name="com.nurvyymelon.meowalarm.ACTION_SNOOZE_FROM_NOTIF" />
                <action android:name="com.nurvyymelon.meowalarm.ACTION_STOP_FROM_NOTIF" />
                <action android:name="android.intent.action.BOOT_COMPLETED" />
                <action android:name="android.intent.action.LOCKED_BOOT_COMPLETED" />
                <action android:name="android.intent.action.TIME_SET" />
                <action android:name="android.intent.action.TIMEZONE_CHANGED" />
                <action android:name="android.app.action.SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED" />
            </intent-filter>
        </receiver>

        <receiver
            android:name=".MeowAlarmWidgetProvider"
            android:exported="true"
            android:label="MeowAlarm MEOW.OS">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
                <action android:name="com.nurvyymelon.meowalarm.WIDGET_PET_CAT" />
                <action android:name="com.nurvyymelon.meowalarm.WIDGET_TOGGLE_NAP" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/meow_alarm_widget_info" />
        </receiver>
    </application>`;
    xml = xml.replace('    </application>', components);
  }

  if (!xml.includes('com.nurvyymelon.meowminum')) {
    const queriesBlock = `    <queries>\n        <package android:name="com.nurvyymelon.meowminum" />\n    </queries>\n</manifest>`;
    xml = xml.replace('</manifest>', queriesBlock);
  }

  await fs.writeFile(manifestPath, xml, 'utf8');
  console.log('Patched AndroidManifest.xml with Alarm + Sleep services, receivers & Home Widget.');
}

async function patchStyles() {
  const stylesPath = path.join(androidRes, 'values', 'styles.xml');
  if (!(await exists(stylesPath))) return;
  const stylesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.Light.DarkActionBar">
        <item name="colorPrimary">#E88B42</item>
        <item name="colorPrimaryDark">#FDF6EA</item>
        <item name="colorAccent">#E88B42</item>
        <item name="android:statusBarColor">#FDF6EA</item>
        <item name="android:windowLightStatusBar">true</item>
        <item name="android:navigationBarColor">#FFFBF5</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowBackground">#FDF6EA</item>
        <item name="android:statusBarColor">#FDF6EA</item>
        <item name="android:windowLightStatusBar">true</item>
        <item name="android:navigationBarColor">#FFFBF5</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">#FDF6EA</item>
    </style>
</resources>
`;
  await fs.writeFile(stylesPath, stylesXml, 'utf8');
}

async function patchBuildGradle() {
  const gradlePath = path.join(rootDir, 'android', 'app', 'build.gradle');
  if (!(await exists(gradlePath))) return;
  let gradle = await fs.readFile(gradlePath, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, 'versionCode 23');
  gradle = gradle.replace(/versionName\s+"[^"]+"/, 'versionName "2.3.0"');

  // Keep Stereo HD WAV files uncompressed in APK for zero-latency MediaPlayer streaming (AGP 8.7+)
  if (!gradle.includes('androidResources')) {
    gradle = gradle.replace(
      /    buildTypes \{/,
      `    androidResources {\n        noCompress += ['wav']\n    }\n    buildTypes {`,
    );
  }

  if (!gradle.includes('signingConfigs')) {
    const signingAndBuildTypes = `    signingConfigs {
        release {
            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")
            if (ksPath != null && new File(ksPath).exists()) {
                storeFile file(ksPath)
                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias System.getenv("ANDROID_KEY_ALIAS")
                keyPassword System.getenv("ANDROID_KEY_PASSWORD")
                storeType "PKCS12"
            }
        }
    }
    buildTypes {
        release {
            signingConfig signingConfigs.release`;
    gradle = gradle.replace(/    buildTypes \{\s*\r?\n\s*release \{/, signingAndBuildTypes);
  }

  await fs.writeFile(gradlePath, gradle, 'utf8');
  console.log('Updated android/app/build.gradle (v2.3.0, code 23, noCompress wav).');
}

async function main() {
  await copyResources();
  await copyLauncherIcons();
  await installNativeAlarmEngine();
  await patchAndroidManifest();
  await patchStyles();
  await patchBuildGradle();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
