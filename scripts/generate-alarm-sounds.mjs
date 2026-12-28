/**
 * Generates 6 16-bit PCM mono WAV files in android-resources/sounds/
 * from the shared ../sound-synth.js DSP engine.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SAMPLE_RATE, SYNTH_BUILDERS } from '../sound-synth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '..', 'android-resources', 'sounds');

function encodeWav16(pcm) {
  const n = pcm.length;
  const dataSize = n * 2;
  const wav = Buffer.alloc(44 + dataSize);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + dataSize, 4);
  wav.write('WAVE', 8, 'ascii');
  wav.write('fmt ', 12, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < n; i++) {
    const clamped = Math.max(-0.98, Math.min(0.98, pcm[i]));
    wav.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  return wav;
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true });
  for (const [id, builder] of Object.entries(SYNTH_BUILDERS)) {
    const pcm = builder();
    const wav = encodeWav16(pcm);
    const outPath = path.join(OUT_DIR, `${id}.wav`);
    await writeFile(outPath, wav);
    console.log(`Generated ${id}.wav (${(pcm.length / SAMPLE_RATE).toFixed(2)}s, ${(wav.length / 1024).toFixed(1)} KB)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
