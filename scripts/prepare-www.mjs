import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const wwwDir = path.join(rootDir, 'www');

const WEB_FILES = [
  'index.html',
  'styles.css',
  'app.js',
  'alarm-logic.js',
  'cat-data.js',
  'cat-canvas.js',
  'sound-synth.js',
  'sound-engine.js',
  'native-bridge.js',
  'manifest.webmanifest',
  'sw.js',
];

const SCENE_FILES = [
  'scene_cozy_bedroom.png',
  'scene_tokyo_night.png',
  'scene_sakura_garden.png',
  'scene_matcha_cafe.png',
  'scene_pixel_galaxy.png',
  'scene_beach_sunrise.png',
];

async function main() {
  await fs.rm(wwwDir, { recursive: true, force: true });
  await fs.mkdir(path.join(wwwDir, 'icons'), { recursive: true });
  await fs.mkdir(path.join(wwwDir, 'scenes'), { recursive: true });

  for (const f of WEB_FILES) {
    await fs.copyFile(path.join(rootDir, f), path.join(wwwDir, f));
  }
  for (const icon of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png']) {
    await fs.copyFile(path.join(rootDir, 'icons', icon), path.join(wwwDir, 'icons', icon));
  }
  for (const sc of SCENE_FILES) {
    await fs.copyFile(path.join(rootDir, 'scenes', sc), path.join(wwwDir, 'scenes', sc));
  }
  console.log(`Prepared www/ with ${WEB_FILES.length} web modules, 3 icons & ${SCENE_FILES.length} HD pixel scenes.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
