import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PRESET_SOUNDS,
  SLEEP_SOUNDS,
  ROOM_SCENES,
  MISSION_MODES,
  THEMES,
  ACHIEVEMENTS,
  getLevelInfo,
  computeNextTrigger,
  getSoonestAlarm,
  formatCountdown,
  formatDaysSummary,
  computeSleepBedtimes,
  buildMemoryDeck,
  generateMathQuestion,
} from '../alarm-logic.js';
import { GRID_WIDTH, GRID_HEIGHT, PALETTE_IDS, PALETTES, SPRITE_PACK, WEARABLES } from '../cat-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

async function runTests() {
  // 1. All 12 alarm presets + 4 sleep soundscapes exist as valid 44.1kHz 16-bit STEREO WAVs
  assert.equal(PRESET_SOUNDS.length, 12, 'Must include 12 stereo alarm presets');
  assert.equal(SLEEP_SOUNDS.length, 4, 'Must include 4 stereo sleep soundscapes');

  let totalWavBytes = 0;
  for (const id of [...PRESET_SOUNDS.map((s) => s.rawName), ...SLEEP_SOUNDS.map((s) => s.id)]) {
    const wavPath = path.join(ROOT, 'android-resources', 'sounds', `${id}.wav`);
    const buf = await readFile(wavPath);
    totalWavBytes += buf.length;
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF', `${id}.wav RIFF header`);
    assert.equal(buf.toString('ascii', 8, 12), 'WAVE', `${id}.wav WAVE header`);
    assert.equal(buf.readUInt16LE(22), 2, `${id}.wav must be Stereo (2 channels)`);
    assert.equal(buf.readUInt32LE(24), 44100, `${id}.wav sample rate`);
    assert.equal(buf.readUInt16LE(34), 16, `${id}.wav 16-bit PCM`);
    assert.ok(buf.length > 800_000, `${id}.wav should be Stereo HD (>800KB)`);
  }
  const totalWavMb = totalWavBytes / 1024 / 1024;
  assert.ok(totalWavMb >= 15.0, `Expected >= 15.0 MB total stereo WAVs for ~20MB APK, got ${totalWavMb.toFixed(2)} MB`);

  // 2. All 6 HD pixel scenes exist and are valid PNGs
  assert.equal(ROOM_SCENES.length, 6, 'Must include 6 HD pixel scenes');
  for (const sc of ROOM_SCENES) {
    const pngPath = path.join(ROOT, sc.file.replace('./', ''));
    const png = await readFile(pngPath);
    assert.equal(png[0], 137, `${sc.id} PNG signature`);
    assert.equal(png.toString('ascii', 1, 4), 'PNG', `${sc.id} PNG header`);
  }

  // 3. 10 Pixel cats, 6 animations, 24 wearables, 5 themes, 6 missions, 8 achievements
  assert.equal(PALETTE_IDS.length, 10, 'Must include 10 pixel cat coats');
  for (const id of PALETTE_IDS) assert.ok(PALETTES[id]?.colors?.B, `Palette ${id} valid`);
  for (const pose of ['idle', 'blink', 'purr', 'paw', 'sleep', 'alarm']) {
    const anim = SPRITE_PACK.animations[pose];
    assert.equal(anim.frames.length, 4, `${pose} has 4 frames`);
    for (const frame of anim.frames) {
      assert.equal(frame.length, GRID_HEIGHT);
      for (const row of frame) assert.equal(row.length, GRID_WIDTH);
    }
  }
  assert.equal(WEARABLES.length, 24, 'Must include 24 pixel wearables');
  assert.equal(THEMES.length, 5, 'Must include 5 mobile themes');
  assert.equal(MISSION_MODES.length, 6, 'Must include 6 wake-up missions');
  assert.equal(ACHIEVEMENTS.length, 8, 'Must include 8 achievements');

  // 4. Alarm scheduling math
  const mondayMorning = new Date(2026, 11, 28, 5, 30, 0);
  const oneTimeToday = computeNextTrigger({ enabled: true, hour: 6, minute: 0, days: [] }, mondayMorning);
  assert.equal(oneTimeToday.getDate(), 28);
  assert.equal(oneTimeToday.getHours(), 6);

  const fridayLate = new Date(2026, 11, 25, 8, 0, 0);
  const nextWeekday = computeNextTrigger({ enabled: true, hour: 6, minute: 0, days: [1, 2, 3, 4, 5] }, fridayLate);
  assert.equal(nextWeekday.getDay(), 1);
  assert.equal(nextWeekday.getDate(), 28);

  const soonest = getSoonestAlarm([
    { id: 'a', enabled: true, hour: 7, minute: 0, days: [] },
    { id: 'b', enabled: true, hour: 6, minute: 15, days: [] },
  ], mondayMorning);
  assert.equal(soonest.alarm.id, 'b');
  assert.equal(formatCountdown(soonest.nextAt, mondayMorning), '45 mnt lagi');
  assert.equal(formatDaysSummary([1, 2, 3, 4, 5]), 'Hari Kerja (Sen–Jum)');

  // 5. Sleep Cycle Calculator, Memory Deck, Leveling & Math
  const bedtimes = computeSleepBedtimes(6, 0);
  assert.equal(bedtimes.length, 4);
  assert.equal(bedtimes[1].cycles, 5);
  assert.equal(bedtimes[1].time, '22:15'); // 06:00 - 7h45m = 22:15

  const deck = buildMemoryDeck();
  assert.equal(deck.length, 6);

  const lvl = getLevelInfo(200);
  assert.ok(lvl.level >= 3);

  const q = generateMathQuestion(() => 0.2);
  assert.equal(typeof q.answer, 'number');

  // 6. All 7 native Android Java classes + 3 widget XML files present
  for (const rel of [
    'android-native/MainActivity.java',
    'android-native/MeowAlarmPlugin.java',
    'android-native/AlarmScheduler.java',
    'android-native/AlarmReceiver.java',
    'android-native/AlarmRingingService.java',
    'android-native/SleepAmbientService.java',
    'android-native/MeowAlarmWidgetProvider.java',
    'android-native/PixelCatWidgetRenderer.java',
    'android-native/res/meow_alarm_widget.xml',
    'android-native/res/meow_alarm_widget_info.xml',
    'android-native/res/widget_alarm_bg.xml',
    'android-native/res/widget_btn_pill.xml',
    '.github/workflows/build-apk.yml',
  ]) {
    await access(path.join(ROOT, rel));
  }

  console.log(`All MeowAlarm v2.0.0 MEGA tests PASSED! (16 stereo WAVs = ${totalWavMb.toFixed(2)} MB)`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
