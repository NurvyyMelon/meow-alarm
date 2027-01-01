/**
 * Generates ALL 16 True-Stereo 16-bit 44.1kHz WAV files in android-resources/sounds/
 *  - 12 Pixel-Cat Alarm Ringtones (alarm_01..12.wav)
 *  - 4 Seamless Sleep Soundscapes (sleep_01..04.wav)
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_RATE, ALL_SYNTH_BUILDERS } from '../sound-synth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'android-resources', 'sounds');

function encodeStereoWav16({ left, right }) {
  const n = left.length;
  const channels = 2;
  const bytesPerSample = 2;
  const blockAlign = channels * bytesPerSample;
  const dataSize = n * blockAlign;
  const wav = Buffer.alloc(44 + dataSize);

  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8, 'ascii');
  wav.write('fmt ', 12, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(channels, 22); // Stereo (2 channels)
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * blockAlign, 28);
  wav.writeUInt16LE(blockAlign, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < n; i++) {
    const l = Math.max(-0.98, Math.min(0.98, left[i]));
    const r = Math.max(-0.98, Math.min(0.98, right[i]));
    wav.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
    wav.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
  }
  return wav;
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  let totalBytes = 0;
  for (const [id, builder] of Object.entries(ALL_SYNTH_BUILDERS)) {
    const stereo = builder();
    const wav = encodeStereoWav16(stereo);
    const outPath = path.join(OUT_DIR, `${id}.wav`);
    await writeFile(outPath, wav);
    totalBytes += wav.length;
    console.log(`Generated ${id}.wav (${(stereo.left.length / SAMPLE_RATE).toFixed(2)}s stereo, ${(wav.length / 1024).toFixed(0)} KB)`);
  }
  // Tiny 80ms crisp chime trigger specifically for Android IMPORTANCE_HIGH Heads-Up NotificationChannel
  // (Android 10-16 / HyperOS / OneUI require non-null channel sound + vibration to display Heads-Up banners!)
  const tickSamples = Math.floor(0.08 * SAMPLE_RATE);
  const tickL = new Float32Array(tickSamples);
  const tickR = new Float32Array(tickSamples);
  for (let i = 0; i < tickSamples; i++) {
    const t = i / SAMPLE_RATE;
    const env = Math.min(1, t / 0.005) * Math.exp(-t * 48);
    const sig = Math.sin(2 * Math.PI * 1046.5 * t) * env * 0.22;
    tickL[i] = sig;
    tickR[i] = sig;
  }
  const tickWav = encodeStereoWav16({ left: tickL, right: tickR });
  await writeFile(path.join(OUT_DIR, 'alarm_trigger_tick.wav'), tickWav);
  console.log(`Generated alarm_trigger_tick.wav (0.08s Heads-Up channel trigger, ${(tickWav.length / 1024).toFixed(1)} KB)`);
  console.log(`TOTAL 16 STEREO HD WAVs: ${(totalBytes / 1024 / 1024).toFixed(2)} MB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
