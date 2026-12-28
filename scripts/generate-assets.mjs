/**
 * Generates self-contained MeowAlarm assets:
 *  1. cat-data.js (7 workspace cat palettes, 6 animations incl. 'alarm', & pixel wearables)
 *  2. icons/icon-192.png, icon-512.png, icon-maskable-512.png (Ginger cat + pixel alarm clock badge)
 *  3. android-resources/ic_stat_alarm.png (96x96 pure-white cat silhouette for Android status bar)
 *
 * Can run standalone in CI (falls back to existing cat-data.js if ../meow-minum isn't present).
 */
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ICONS_DIR = path.join(ROOT, 'icons');
const RES_DIR = path.join(ROOT, 'android-resources');

// Pure-Node PNG RGBA encoder (no external dependency)
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

function hexToRgba(hex) {
  if (!hex) return null;
  let s = hex.startsWith('#') ? hex.slice(1) : hex;
  if (s.length === 6) s += 'ff';
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16),
    parseInt(s.slice(6, 8), 16),
  ];
}

function blendPixel(buf, idx, r, g, b, a) {
  if (a <= 0) return;
  if (a >= 255) {
    buf[idx] = r; buf[idx + 1] = g; buf[idx + 2] = b; buf[idx + 3] = 255;
    return;
  }
  const sA = a / 255;
  const dA = buf[idx + 3] / 255;
  const oA = sA + dA * (1 - sA);
  if (oA <= 0) return;
  buf[idx] = Math.round((r * sA + buf[idx] * dA * (1 - sA)) / oA);
  buf[idx + 1] = Math.round((g * sA + buf[idx + 1] * dA * (1 - sA)) / oA);
  buf[idx + 2] = Math.round((b * sA + buf[idx + 2] * dA * (1 - sA)) / oA);
  buf[idx + 3] = Math.round(oA * 255);
}

function patchFrame(base, edits) {
  const rows = base.slice();
  for (const [r, c, str] of edits) {
    rows[r] = rows[r].slice(0, c) + str + rows[r].slice(c + str.length);
  }
  return rows;
}

function buildAlarmAnimation(idleBase) {
  const wakeMouthOpen = patchFrame(idleBase, [
    [8, 7, 'GE'],
    [8, 15, 'GE'],
    [11, 10, 'OPO.'],
    [12, 10, 'OPPO'],
  ]);
  const f0 = patchFrame(wakeMouthOpen, [
    [1, 2, 'Y'], [2, 2, 'Y'], [4, 2, 'Y'],
    [1, 20, 'HH'], [2, 20, 'H.'], [3, 19, 'HH'],
    [13, 19, '.OO..'], [14, 19, 'OLBO.'], [15, 19, 'OMBO.'],
  ]);
  const hopBase = [
    ...wakeMouthOpen.slice(1, 22),
    '........................',
    '.....DDDDDDDDDDDDDD.....',
    '........................',
  ];
  const f1 = patchFrame(hopBase, [
    [0, 2, 'H.H'], [1, 2, 'HHH'], [2, 3, 'H'],
    [0, 21, 'Y'], [1, 21, 'Y'], [3, 21, 'Y'],
    [12, 1, '.OO.'], [13, 1, 'OWWO'], [14, 1, 'OWPO'], [15, 2, 'OBBO'],
  ]);
  const f2 = patchFrame(wakeMouthOpen, [
    [1, 1, 'YY'], [2, 1, 'Y.'], [3, 0, 'YY'],
    [1, 21, 'H'], [2, 20, 'HHH'], [3, 21, 'H'],
    [13, 10, 'CCYY'], [14, 10, 'WWYY'],
  ]);
  const f3 = patchFrame(hopBase, [
    [0, 19, 'Z.Z'], [1, 20, 'Z'],
    [1, 2, 'Y'], [2, 1, 'YYY'], [3, 2, 'Y'],
    [11, 1, '.OO.'], [12, 1, 'OWWO'], [13, 1, 'OPWO'], [14, 2, 'OBBO'],
  ]);
  return { label: 'Alarm', fps: 6, frames: [f0, f1, f2, f3] };
}

// 9x9 pixel-art mini alarm clock badge for launcher icon
const CLOCK_BADGE = [
  '.OO...OO.',
  'OYYO.OYYO',
  '.O.OOO.O.',
  '..OWWWO..',
  '.OWWOWWO.',
  '.OWWOOOW.',
  '.OWWWWWO.',
  '..OOOOO..',
  '.O.....O.',
];
const CLOCK_COLORS = {
  '.': null,
  O: [54, 33, 29, 255],
  Y: [247, 209, 84, 255],
  W: [255, 250, 240, 255],
};

function renderLauncherIcon(size, spritePack, palettes, { maskable = false } = {}) {
  const buf = new Uint8Array(size * size * 4);
  const bgTop = [255, 246, 232, 255];
  const bgBot = [249, 224, 189, 255];
  const radius = maskable ? 0 : Math.round(size * 0.22);

  for (let y = 0; y < size; y++) {
    const t = y / (size - 1);
    const r = Math.round(bgTop[0] + (bgBot[0] - bgTop[0]) * t);
    const g = Math.round(bgTop[1] + (bgBot[1] - bgTop[1]) * t);
    const b = Math.round(bgTop[2] + (bgBot[2] - bgTop[2]) * t);
    for (let x = 0; x < size; x++) {
      let inside = true;
      if (radius > 0) {
        if (x < radius && y < radius) inside = (radius - x - 0.5) ** 2 + (radius - y - 0.5) ** 2 <= radius ** 2;
        else if (x >= size - radius && y < radius) inside = (x - (size - radius) + 0.5) ** 2 + (radius - y - 0.5) ** 2 <= radius ** 2;
        else if (x < radius && y >= size - radius) inside = (radius - x - 0.5) ** 2 + (y - (size - radius) + 0.5) ** 2 <= radius ** 2;
        else if (x >= size - radius && y >= size - radius) inside = (x - (size - radius) + 0.5) ** 2 + (y - (size - radius) + 0.5) ** 2 <= radius ** 2;
      }
      if (inside) {
        const idx = (y * size + x) * 4;
        buf[idx] = r; buf[idx + 1] = g; buf[idx + 2] = b; buf[idx + 3] = 255;
      }
    }
  }

  // Draw ginger pixel cat in alarm wake pose
  const colors = palettes.ginger.colors;
  const frame = spritePack.animations.alarm.frames[0];
  const gridW = spritePack.width;
  const gridH = spritePack.height;
  const scale = Math.max(1, Math.floor((size * (maskable ? 0.64 : 0.76)) / gridW));
  const offX = Math.floor((size - gridW * scale) / 2);
  const offY = Math.floor((size - gridH * scale) / 2) + Math.round(size * 0.04);

  for (let r = 0; r < gridH; r++) {
    for (let c = 0; c < gridW; c++) {
      const ch = frame[r][c];
      if (ch === '.') continue;
      const rgba = hexToRgba(colors[ch]);
      if (!rgba) continue;
      for (let py = 0; py < scale; py++) {
        for (let px = 0; px < scale; px++) {
          const x = offX + c * scale + px;
          const y = offY + r * scale + py;
          if (x < 0 || x >= size || y < 0 || y >= size) continue;
          blendPixel(buf, (y * size + x) * 4, rgba[0], rgba[1], rgba[2], rgba[3]);
        }
      }
    }
  }

  // Draw pixel alarm clock badge at top-right
  const bScale = Math.max(1, Math.floor(size * (maskable ? 0.024 : 0.032)));
  const bX = size - Math.round(size * (maskable ? 0.16 : 0.08)) - CLOCK_BADGE[0].length * bScale;
  const bY = Math.round(size * (maskable ? 0.15 : 0.08));
  for (let r = 0; r < CLOCK_BADGE.length; r++) {
    for (let c = 0; c < CLOCK_BADGE[r].length; c++) {
      const rgba = CLOCK_COLORS[CLOCK_BADGE[r][c]];
      if (!rgba) continue;
      for (let py = 0; py < bScale; py++) {
        for (let px = 0; px < bScale; px++) {
          const x = bX + c * bScale + px;
          const y = bY + r * bScale + py;
          if (x < 0 || x >= size || y < 0 || y >= size) continue;
          blendPixel(buf, (y * size + x) * 4, rgba[0], rgba[1], rgba[2], rgba[3]);
        }
      }
    }
  }

  return encodePngRgba(size, size, buf);
}

function renderStatusBarIcon(size, spritePack) {
  const buf = new Uint8Array(size * size * 4);
  const frame = spritePack.animations.idle.frames[0];
  const gridW = spritePack.width;
  const gridH = spritePack.height;
  const scale = Math.floor(size / gridW);
  const offX = Math.floor((size - gridW * scale) / 2);
  const offY = Math.floor((size - gridH * scale) / 2);

  for (let r = 0; r < gridH; r++) {
    for (let c = 0; c < gridW; c++) {
      const ch = frame[r][c];
      if (ch === '.' || ch === 'D' || ch === 'E' || ch === 'P') continue;
      for (let py = 0; py < scale; py++) {
        for (let px = 0; px < scale; px++) {
          const x = offX + c * scale + px;
          const y = offY + r * scale + py;
          if (x < 0 || x >= size || y < 0 || y >= size) continue;
          const idx = (y * size + x) * 4;
          buf[idx] = 255; buf[idx + 1] = 255; buf[idx + 2] = 255; buf[idx + 3] = 255;
        }
      }
    }
  }
  return encodePngRgba(size, size, buf);
}

async function exists(p) {
  try { await access(p); return true; } catch { return false; }
}

const NIGHTCAP_ACCESSORY = {
  id: 'acc-nightcap',
  slot: 'head',
  name: 'Topi Tidur',
  emoji: '🌙',
  desc: 'Topi tidur pixel bintang buat alarm malam',
  colors: { O: '#1e1b4b', B: '#4f46e5', L: '#818cf8', Y: '#fde047', W: '#ffffff' },
  rows: [
    [0, 14, '.OO.'],
    [1, 12, 'OOBWO'],
    [2, 9, 'OOOBLBO'],
    [3, 7, 'OOBYBBBO'],
    [4, 6, 'OWWWWWWWWO'],
    [5, 6, '.OOOOOOOO.'],
  ],
};

async function main() {
  const workspaceCatPath = path.resolve(ROOT, '..', 'meow-minum', 'cat-data.js');
  const localCatPath = path.join(ROOT, 'cat-data.js');

  let GRID_WIDTH, GRID_HEIGHT, PALETTE_IDS, PALETTES, SPRITE_PACK, WEARABLES;

  if (await exists(workspaceCatPath)) {
    const wsCat = await import('file:///' + workspaceCatPath.replace(/\\/g, '/'));
    const wsShop = await import('file:///' + path.resolve(ROOT, '..', 'meow-minum', 'gamification.js').replace(/\\/g, '/'));
    const wsV5 = await import('file:///' + path.resolve(ROOT, '..', 'meow-minum', 'features-v5.js').replace(/\\/g, '/'));

    GRID_WIDTH = wsCat.GRID_WIDTH;
    GRID_HEIGHT = wsCat.GRID_HEIGHT;
    PALETTE_IDS = wsCat.PALETTE_IDS;
    PALETTES = wsCat.PALETTES;
    SPRITE_PACK = {
      ...wsCat.SPRITE_PACK,
      animations: {
        ...wsCat.SPRITE_PACK.animations,
        alarm: buildAlarmAnimation(wsCat.SPRITE_PACK.animations.idle.frames[0]),
      },
    };
    WEARABLES = [
      NIGHTCAP_ACCESSORY,
      ...wsShop.SHOP_ITEMS.filter((i) => i.rows && i.colors),
      ...wsV5.GACHA_ITEMS.filter((i) => i.rows && i.colors),
    ];

    const outJs = `// Auto-generated self-contained pixel cat pack for MeowAlarm (from workspace pixel-cat & meow-minum)
export const GRID_WIDTH = ${GRID_WIDTH};
export const GRID_HEIGHT = ${GRID_HEIGHT};
export const PALETTE_IDS = ${JSON.stringify(PALETTE_IDS, null, 2)};
export const PALETTES = ${JSON.stringify(PALETTES, null, 2)};
export const SPRITE_PACK = ${JSON.stringify(SPRITE_PACK, null, 2)};
export const WEARABLES = ${JSON.stringify(WEARABLES, null, 2)};
export const WEARABLES_BY_ID = Object.fromEntries(WEARABLES.map((w) => [w.id, w]));
`;
    await writeFile(localCatPath, outJs, 'utf8');
    console.log(`Generated self-contained cat-data.js (${PALETTE_IDS.length} cats, ${Object.keys(SPRITE_PACK.animations).length} animations, ${WEARABLES.length} wearables)`);
  } else if (await exists(localCatPath)) {
    const localCat = await import('file:///' + localCatPath.replace(/\\/g, '/'));
    GRID_WIDTH = localCat.GRID_WIDTH;
    GRID_HEIGHT = localCat.GRID_HEIGHT;
    PALETTE_IDS = localCat.PALETTE_IDS;
    PALETTES = localCat.PALETTES;
    SPRITE_PACK = localCat.SPRITE_PACK;
    console.log('Loaded existing self-contained cat-data.js');
  } else {
    throw new Error('cat-data.js not found!');
  }

  await mkdir(ICONS_DIR, { recursive: true });
  await mkdir(RES_DIR, { recursive: true });

  await writeFile(path.join(ICONS_DIR, 'icon-192.png'), renderLauncherIcon(192, SPRITE_PACK, PALETTES));
  await writeFile(path.join(ICONS_DIR, 'icon-512.png'), renderLauncherIcon(512, SPRITE_PACK, PALETTES));
  await writeFile(path.join(ICONS_DIR, 'icon-maskable-512.png'), renderLauncherIcon(512, SPRITE_PACK, PALETTES, { maskable: true }));
  await writeFile(path.join(RES_DIR, 'ic_stat_alarm.png'), renderStatusBarIcon(96, SPRITE_PACK));
  console.log('Generated icons/icon-192.png, icon-512.png, icon-maskable-512.png & android-resources/ic_stat_alarm.png');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
