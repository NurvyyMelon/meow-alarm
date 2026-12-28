import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PRESET_SOUNDS,
  computeNextTrigger,
  getSoonestAlarm,
  formatCountdown,
  formatDaysSummary,
  generateMathQuestion,
} from '../alarm-logic.js';
import { GRID_WIDTH, GRID_HEIGHT, PALETTE_IDS, PALETTES, SPRITE_PACK, WEARABLES } from '../cat-data.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

async function runTests() {
  // 1. All 6 preset sounds exist as valid 44.1kHz 16-bit mono WAV files
  assert.equal(PRESET_SOUNDS.length, 6, 'Must include all 6 preset alarm sounds');
  for (const s of PRESET_SOUNDS) {
    const wavPath = path.join(ROOT, 'android-resources', 'sounds', `${s.rawName}.wav`);
    const buf = await readFile(wavPath);
    assert.equal(buf.toString('ascii', 0, 4), 'RIFF', `${s.rawName}.wav RIFF header`);
    assert.equal(buf.toString('ascii', 8, 12), 'WAVE', `${s.rawName}.wav WAVE header`);
    assert.equal(buf.readUInt32LE(24), 44100, `${s.rawName}.wav sample rate`);
    assert.equal(buf.readUInt16LE(34), 16, `${s.rawName}.wav 16-bit PCM`);
    assert.ok(buf.length > 200_000, `${s.rawName}.wav should be multi-second alarm audio`);
  }

  // 2. Self-contained pixel cat pack integrity
  assert.equal(PALETTE_IDS.length, 7, 'Must include all 7 workspace cat palettes');
  for (const id of PALETTE_IDS) {
    assert.ok(PALETTES[id]?.colors?.B, `Palette ${id} must define base fur color`);
  }
  for (const pose of ['idle', 'blink', 'purr', 'paw', 'sleep', 'alarm']) {
    const anim = SPRITE_PACK.animations[pose];
    assert.ok(anim && anim.frames.length === 4, `Animation ${pose} must have 4 frames`);
    for (const frame of anim.frames) {
      assert.equal(frame.length, GRID_HEIGHT, `${pose} height must be ${GRID_HEIGHT}`);
      for (const row of frame) {
        assert.equal(row.length, GRID_WIDTH, `${pose} row width must be ${GRID_WIDTH}`);
      }
    }
  }
  assert.ok(WEARABLES.length >= 16, 'Must include workspace pixel wearables');

  // 3. One-time alarm calculation
  const mondayMorning = new Date(2026, 11, 28, 5, 30, 0); // Mon Dec 28 2026 05:30
  const oneTimeToday = computeNextTrigger({ enabled: true, hour: 6, minute: 0, days: [] }, mondayMorning);
  assert.equal(oneTimeToday.getDate(), 28);
  assert.equal(oneTimeToday.getHours(), 6);
  assert.equal(oneTimeToday.getMinutes(), 0);

  const oneTimeTomorrow = computeNextTrigger({ enabled: true, hour: 5, minute: 0, days: [] }, mondayMorning);
  assert.equal(oneTimeTomorrow.getDate(), 29);
  assert.equal(oneTimeTomorrow.getHours(), 5);

  // 4. Repeating weekdays: Friday 08:00 -> next Monday 06:00
  const fridayLate = new Date(2026, 11, 25, 8, 0, 0); // Fri Dec 25 2026 08:00
  const nextWeekday = computeNextTrigger({ enabled: true, hour: 6, minute: 0, days: [1, 2, 3, 4, 5] }, fridayLate);
  assert.equal(nextWeekday.getDay(), 1, 'Friday past 06:00 must roll over to Monday');
  assert.equal(nextWeekday.getDate(), 28);

  // 5. Disabled alarm returns null
  assert.equal(computeNextTrigger({ enabled: false, hour: 6, minute: 0, days: [1, 2, 3] }, mondayMorning), null);

  // 6. Soonest alarm & countdown formatting
  const soonest = getSoonestAlarm([
    { id: 'a', enabled: true, hour: 7, minute: 0, days: [] },
    { id: 'b', enabled: true, hour: 6, minute: 15, days: [] },
  ], mondayMorning);
  assert.equal(soonest.alarm.id, 'b');
  assert.equal(formatCountdown(soonest.nextAt, mondayMorning), '45 mnt lagi');

  // 7. Day summaries & math questions
  assert.equal(formatDaysSummary([]), 'Sekali');
  assert.equal(formatDaysSummary([1, 2, 3, 4, 5]), 'Hari Kerja (Sen–Jum)');
  assert.equal(formatDaysSummary([0, 6]), 'Akhir Pekan');
  assert.equal(formatDaysSummary([0, 1, 2, 3, 4, 5, 6]), 'Setiap Hari');

  const q = generateMathQuestion(() => 0.2);
  assert.equal(typeof q.answer, 'number');
  assert.ok(q.text.includes('= ?'));

  // 8. Native Android Java files & workflow present
  for (const rel of [
    'android-native/MainActivity.java',
    'android-native/MeowAlarmPlugin.java',
    'android-native/AlarmScheduler.java',
    'android-native/AlarmReceiver.java',
    'android-native/AlarmRingingService.java',
    'android-resources/ic_stat_alarm.png',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/icon-maskable-512.png',
    '.github/workflows/build-apk.yml',
  ]) {
    await access(path.join(ROOT, rel));
  }

  console.log('All MeowAlarm unit & asset integrity tests PASSED!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
