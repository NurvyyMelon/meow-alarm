/**
 * Configures the generated Capacitor Android project for MeowAlarm APK:
 *  - Bundles ALL 6 pixel-cat WAV alarm sounds into res/raw/
 *  - Copies monochrome pixel-cat status bar icon & launcher mipmap icons
 *  - Installs native Java AlarmManager + Foreground MediaPlayer Service + LockScreen plugin
 *  - Patches AndroidManifest.xml with exact-alarm, full-screen-intent, boot & foreground permissions
 *  - Patches values/styles.xml & build.gradle (optional permanent release signingConfig)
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
];

const JAVA_FILES = [
  'MainActivity.java',
  'MeowAlarmPlugin.java',
  'AlarmScheduler.java',
  'AlarmReceiver.java',
  'AlarmRingingService.java',
];

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function copyResources() {
  const rawDir = path.join(androidRes, 'raw');
  const drawableDir = path.join(androidRes, 'drawable');
  await fs.mkdir(rawDir, { recursive: true });
  await fs.mkdir(drawableDir, { recursive: true });

  for (const file of SOUND_FILES) {
    await fs.copyFile(
      path.join(rootDir, 'android-resources', 'sounds', file),
      path.join(rawDir, file),
    );
  }
  await fs.copyFile(
    path.join(rootDir, 'android-resources', 'ic_stat_alarm.png'),
    path.join(drawableDir, 'ic_stat_alarm.png'),
  );
  console.log(`Copied ${SOUND_FILES.length} WAV alarm sounds to res/raw/ and ic_stat_alarm.png.`);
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

  const bgPath = path.join(androidRes, 'values', 'ic_launcher_background.xml');
  await fs.writeFile(
    bgPath,
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#FDF6EA</color>\n</resources>\n`,
    'utf8',
  );
  console.log('Updated Android launcher icons with pixel cat alarm icon.');
}

async function installNativeAlarmEngine() {
  const srcDir = path.join(rootDir, 'android-native');
  const destDir = path.join(
    rootDir,
    'android',
    'app',
    'src',
    'main',
    'java',
    'com',
    'nurvyymelon',
    'meowalarm',
  );
  await fs.mkdir(destDir, { recursive: true });

  for (const file of JAVA_FILES) {
    await fs.copyFile(path.join(srcDir, file), path.join(destDir, file));
  }
  console.log(`Installed ${JAVA_FILES.length} native Java alarm classes.`);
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

  // Enable lock-screen display on MainActivity
  if (!xml.includes('android:showWhenLocked')) {
    xml = xml.replace(
      'android:name=".MainActivity"',
      'android:name=".MainActivity"\n            android:showWhenLocked="true"\n            android:turnScreenOn="true"',
    );
  }

  // Register AlarmRingingService & AlarmReceiver
  if (!xml.includes('AlarmRingingService')) {
    const components = `        <service
            android:name=".AlarmRingingService"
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
    </application>`;
    xml = xml.replace('    </application>', components);
  }

  await fs.writeFile(manifestPath, xml, 'utf8');
  console.log('Patched AndroidManifest.xml with full alarm permissions, service, receiver & lock-screen flags.');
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
  console.log('Patched values/styles.xml for clean cozy pixel status bar.');
}

async function patchBuildGradle() {
  const gradlePath = path.join(rootDir, 'android', 'app', 'build.gradle');
  if (!(await exists(gradlePath))) return;
  let gradle = await fs.readFile(gradlePath, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, 'versionCode 1');
  gradle = gradle.replace(/versionName\s+"[^"]+"/, 'versionName "1.0.0"');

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
  console.log('Updated android/app/build.gradle (v1.0.0, optional release signing).');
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
