/**
 * MeowAlarm v2.0.0 MEGA Asset Generator:
 *  1. cat-data.js (10 pixel cats: 7 workspace + 3 new legendary cats, 6 animations, 24 wearables)
 *  2. icons/icon-192.png, icon-512.png, icon-maskable-512.png & android-resources/ic_stat_alarm.png
 *  3. scenes/scene_*.png — 6 crisp 540x960 HD pixel-art bedroom & landscape backdrops
 */
import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ICONS_DIR = path.join(ROOT, 'icons');
const RES_DIR = path.join(ROOT, 'android-resources');
const SCENES_DIR = path.join(ROOT, 'scenes');

// Pure-Node PNG RGBA encoder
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
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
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
  if (a >= 255) { buf[idx] = r; buf[idx + 1] = g; buf[idx + 2] = b; buf[idx + 3] = 255; return; }
  const sA = a / 255, dA = buf[idx + 3] / 255, oA = sA + dA * (1 - sA);
  if (oA <= 0) return;
  buf[idx] = Math.round((r * sA + buf[idx] * dA * (1 - sA)) / oA);
  buf[idx + 1] = Math.round((g * sA + buf[idx + 1] * dA * (1 - sA)) / oA);
  buf[idx + 2] = Math.round((b * sA + buf[idx + 2] * dA * (1 - sA)) / oA);
  buf[idx + 3] = Math.round(oA * 255);
}

function patchFrame(base, edits) {
  const rows = base.slice();
  for (const [r, c, str] of edits) rows[r] = rows[r].slice(0, c) + str + rows[r].slice(c + str.length);
  return rows;
}

function buildAlarmAnimation(idleBase) {
  const wakeMouthOpen = patchFrame(idleBase, [[8,7,'GE'],[8,15,'GE'],[11,10,'OPO.'],[12,10,'OPPO']]);
  const f0 = patchFrame(wakeMouthOpen, [
    [1,2,'Y'],[2,2,'Y'],[4,2,'Y'],[1,20,'HH'],[2,20,'H.'],[3,19,'HH'],
    [13,19,'.OO..'],[14,19,'OLBO.'],[15,19,'OMBO.'],
  ]);
  const hopBase = [...wakeMouthOpen.slice(1, 22), '........................', '.....DDDDDDDDDDDDDD.....', '........................'];
  const f1 = patchFrame(hopBase, [
    [0,2,'H.H'],[1,2,'HHH'],[2,3,'H'],[0,21,'Y'],[1,21,'Y'],[3,21,'Y'],
    [12,1,'.OO.'],[13,1,'OWWO'],[14,1,'OWPO'],[15,2,'OBBO'],
  ]);
  const f2 = patchFrame(wakeMouthOpen, [
    [1,1,'YY'],[2,1,'Y.'],[3,0,'YY'],[1,21,'H'],[2,20,'HHH'],[3,21,'H'],
    [13,10,'CCYY'],[14,10,'WWYY'],
  ]);
  const f3 = patchFrame(hopBase, [
    [0,19,'Z.Z'],[1,20,'Z'],[1,2,'Y'],[2,1,'YYY'],[3,2,'Y'],
    [11,1,'.OO.'],[12,1,'OWWO'],[13,1,'OPWO'],[14,2,'OBBO'],
  ]);
  return { label: 'Alarm', fps: 6, frames: [f0, f1, f2, f3] };
}

// 3 New Legendary Pixel Cat Palettes (extending the 7 workspace cats to 10!)
const EXTRA_PALETTES = {
  cyber: {
    id: 'cyber',
    name: 'Cyber Neon',
    subtitle: 'Midnight synthwave fur with glowing cyan visor eyes',
    colors: {
      '.': null, O: '#0a081e', B: '#1f1b4d', L: '#3b358c', S: '#141136', M: '#ec4899',
      W: '#c4f1ff', P: '#f472b6', E: '#06b6d4', G: '#ffffff', C: '#ec4899', Y: '#22d3ee',
      H: '#f43f5e', Z: '#38bdf8', D: '#0a081e55',
    },
  },
  honey: {
    id: 'honey',
    name: 'Golden Honey',
    subtitle: 'Warm butterscotch gold coat & emerald eyes',
    colors: {
      '.': null, O: '#422808', B: '#f5be4f', L: '#fde28a', S: '#d49226', M: '#b46e14',
      W: '#fffbeb', P: '#fb92a8', E: '#15803d', G: '#ecfdf5', C: '#ea580c', Y: '#fef08a',
      H: '#ff6b8b', Z: '#fde047', D: '#42280840',
    },
  },
  ragdoll: {
    id: 'ragdoll',
    name: 'Cloud Ragdoll',
    subtitle: 'Snow-white fluffy coat, slate points & sapphire eyes',
    colors: {
      '.': null, O: '#252a38', B: '#f8fafc', L: '#ffffff', S: '#dbe4f0', M: '#64748b',
      W: '#ffffff', P: '#f9a8d4', E: '#2563eb', G: '#e0f2fe', C: '#6366f1', Y: '#facc15',
      H: '#fb7185', Z: '#93c5fd', D: '#252a3838',
    },
  },
};

// 7 Extra Pixel Wearables (Nightcap + 6 new v2.0 accessories -> 24 total!)
const EXTRA_WEARABLES = [
  {
    id: 'acc-nightcap', slot: 'head', name: 'Topi Tidur', emoji: '🌙',
    desc: 'Topi tidur pixel bintang buat alarm malam',
    colors: { O: '#1e1b4b', B: '#4f46e5', L: '#818cf8', Y: '#fde047', W: '#ffffff' },
    rows: [[0,14,'.OO.'],[1,12,'OOBWO'],[2,9,'OOOBLBO'],[3,7,'OOBYBBBO'],[4,6,'OWWWWWWWWO'],[5,6,'.OOOOOOOO.']],
  },
  {
    id: 'acc-astronaut', slot: 'head', name: 'Helm Astronot', emoji: '🧑‍🚀',
    desc: 'Helm luar angkasa kaca transparan',
    colors: { O: '#334155', W: '#f8fafc', G: '#bae6fd77', L: '#ffffffbb' },
    rows: [[1,6,'.OOOOOOOOOO.'],[2,4,'OOWWWWWWWWWWO'],[3,3,'OWGLLGGGGGGGW0'.replace('0','O')],[4,3,'OWGLLGGGGGGGWO'],[5,3,'OWGGGGGGGGGGWO']],
  },
  {
    id: 'acc-moon', slot: 'head', name: 'Mahkota Bulan', emoji: '🌛',
    desc: 'Bulan sabit emas berkilau di dahi',
    colors: { O: '#713f12', Y: '#fde047', W: '#fef9c3' },
    rows: [[1,10,'OO.'],[2,9,'OYO'],[3,9,'OYWO'],[4,10,'OOYO'],[5,10,'.OO.']],
  },
  {
    id: 'acc-3d', slot: 'eyes', name: 'Kacamata 3D', emoji: '🎬',
    desc: 'Kacamata retro merah-biru pixel!',
    colors: { O: '#1e293b', W: '#ffffff', R: '#ef4444', C: '#06b6d4' },
    rows: [[7,5,'WWWWWW..WWWWWW'],[8,5,'WRRRRWWWWWCCCCW'.slice(0,14)],[9,6,'WRRRW..WCCCW'],[10,6,'WWWWW..WWWWW']],
  },
  {
    id: 'acc-monocle', slot: 'eyes', name: 'Monokel Sultan', emoji: '🧐',
    desc: 'Monokel emas elegan untuk kucing bangsawan',
    colors: { O: '#92400e', Y: '#fbbf24', G: '#e0f2fe88' },
    rows: [[7,14,'YYYY'],[8,13,'YGGGY'],[9,13,'YGGGY'],[10,14,'YYYY'],[11,17,'Y'],[12,17,'Y']],
  },
  {
    id: 'acc-cape', slot: 'neck', name: 'Jubah Pahlawan', emoji: '🦸',
    desc: 'Jubah merah berkibar anti-telat bangun!',
    colors: { O: '#7f1d1d', R: '#dc2626', L: '#f87171', Y: '#fbbf24' },
    rows: [[13,4,'OO..OYYYYO..OO'],[14,3,'ORRO........ORRO'],[15,2,'OLRRO......ORRLO'],[16,2,'ORRRO......ORRRO'],[17,2,'ORRO........ORRO']],
  },
  {
    id: 'acc-bellgold', slot: 'neck', name: 'Lonceng Jumbo', emoji: '🔔',
    desc: 'Lonceng emas raksasa ekstra nyaring',
    colors: { O: '#713f12', Y: '#facc15', L: '#fef08a', S: '#ca8a04' },
    rows: [[13,10,'OOOO'],[14,9,'OLYSO'],[15,9,'OYYSO'],[16,10,'OOOO']],
  },
];

// =========================================================================
// 6 HD PIXEL-ART BACKDROP SCENES (90x160 grid upscaled 6x -> 540x960 PNG!)
// =========================================================================
function createPixelGrid(w, h) {
  return { w, h, data: new Uint8Array(w * h * 4) };
}

function setPx(g, x, y, r, gv, b, a = 255) {
  if (x < 0 || x >= g.w || y < 0 || y >= g.h) return;
  blendPixel(g.data, (y * g.w + x) * 4, r, gv, b, a);
}

function fillRect(g, x0, y0, rw, rh, hex) {
  const c = hexToRgba(hex);
  if (!c) return;
  for (let y = y0; y < y0 + rh; y++) {
    for (let x = x0; x < x0 + rw; x++) setPx(g, x, y, c[0], c[1], c[2], c[3]);
  }
}

function fillGradV(g, y0, y1, hexA, hexB, bands = 14) {
  const a = hexToRgba(hexA), b = hexToRgba(hexB);
  const span = Math.max(1, y1 - y0);
  for (let y = y0; y < y1; y++) {
    const rawT = (y - y0) / span;
    const t = Math.floor(rawT * bands) / Math.max(1, bands - 1);
    const r = Math.round(a[0] + (b[0] - a[0]) * t);
    const gv = Math.round(a[1] + (b[1] - a[1]) * t);
    const bl = Math.round(a[2] + (b[2] - a[2]) * t);
    for (let x = 0; x < g.w; x++) setPx(g, x, y, r, gv, bl, 255);
  }
}

function drawCircle(g, cx, cy, rad, hex) {
  const c = hexToRgba(hex);
  for (let y = cy - rad; y <= cy + rad; y++) {
    for (let x = cx - rad; x <= cx + rad; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad) setPx(g, x, y, c[0], c[1], c[2], c[3]);
    }
  }
}

function drawStars(g, seedInit, count, maxY, colors) {
  let seed = seedInit >>> 0;
  for (let i = 0; i < count; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const x = seed % g.w;
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const y = seed % maxY;
    const c = hexToRgba(colors[i % colors.length]);
    setPx(g, x, y, c[0], c[1], c[2], c[3]);
    if (i % 7 === 0) {
      setPx(g, x - 1, y, c[0], c[1], c[2], 140);
      setPx(g, x + 1, y, c[0], c[1], c[2], 140);
      setPx(g, x, y - 1, c[0], c[1], c[2], 140);
      setPx(g, x, y + 1, c[0], c[1], c[2], 140);
    }
  }
}

function upscaleGridToPng(grid, scale = 6) {
  const W = grid.w * scale, H = grid.h * scale;
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < grid.h; y++) {
    for (let x = 0; x < grid.w; x++) {
      const sIdx = (y * grid.w + x) * 4;
      const r = grid.data[sIdx], gv = grid.data[sIdx + 1], b = grid.data[sIdx + 2], a = grid.data[sIdx + 3];
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const dIdx = ((y * scale + dy) * W + (x * scale + dx)) * 4;
          out[dIdx] = r; out[dIdx + 1] = gv; out[dIdx + 2] = b; out[dIdx + 3] = a;
        }
      }
    }
  }
  return encodePngRgba(W, H, out);
}

function renderSceneCozyBedroom() {
  const g = createPixelGrid(90, 160);
  // Warm cream wall + wood wainscot + floor
  fillGradV(g, 0, 105, '#ffe7c4', '#f7d6a8', 10);
  fillRect(g, 0, 105, 90, 4, '#c48b55');
  fillRect(g, 0, 109, 90, 51, '#d9a46c');
  for (let y = 114; y < 160; y += 8) fillRect(g, 0, y, 90, 1, '#c48b55');
  // Big sunrise window
  fillRect(g, 16, 18, 58, 54, '#8c562c');
  fillRect(g, 19, 21, 52, 48, '#ffd49b');
  fillGradV(g, 21, 69, '#87cefa', '#ffbe86', 8);
  // Clip outside window back to wall
  fillRect(g, 0, 18, 16, 54, '#fce0b8');
  fillRect(g, 74, 18, 16, 54, '#fce0b8');
  // Rising sun & clouds in window
  drawCircle(g, 45, 58, 12, '#fff099');
  fillRect(g, 23, 32, 14, 4, '#ffffffcc');
  fillRect(g, 52, 38, 15, 4, '#ffffffcc');
  // Window mullions & curtains
  fillRect(g, 44, 21, 2, 48, '#8c562c');
  fillRect(g, 19, 44, 52, 2, '#8c562c');
  fillRect(g, 16, 18, 7, 54, '#f4a261');
  fillRect(g, 67, 18, 7, 54, '#f4a261');
  // Shelf + potted plant + rug
  fillRect(g, 8, 84, 26, 3, '#9c6334');
  fillRect(g, 12, 76, 5, 8, '#e76f51');
  fillRect(g, 18, 78, 4, 6, '#2a9d8f');
  fillRect(g, 24, 75, 5, 9, '#e9c46a');
  // Cozy round cat rug on floor
  drawCircle(g, 45, 134, 28, '#f4a261');
  drawCircle(g, 45, 134, 23, '#ffedd5');
  drawCircle(g, 45, 134, 16, '#fed7aa');
  // Potted monstera plant right
  fillRect(g, 72, 95, 10, 12, '#c85a32');
  drawCircle(g, 77, 90, 7, '#2f855a');
  drawCircle(g, 73, 88, 5, '#48bb78');
  return upscaleGridToPng(g, 6);
}

function renderSceneTokyoNight() {
  const g = createPixelGrid(90, 160);
  fillGradV(g, 0, 118, '#090b1e', '#241e54', 16);
  drawStars(g, 101, 55, 78, ['#ffffff', '#fde68a', '#93c5fd', '#f9a8d4']);
  // Glowing crescent moon
  drawCircle(g, 68, 28, 11, '#fef08a');
  drawCircle(g, 63, 25, 10, '#10122c');
  // Distant neon skyline
  const buildings = [[2,68,14],[16,56,12],[29,72,11],[41,50,15],[57,64,13],[71,58,17]];
  for (const [bx, by, bw] of buildings) {
    fillRect(g, bx, by, bw, 120 - by, '#121530');
    for (let wy = by + 4; wy < 114; wy += 5) {
      for (let wx = bx + 2; wx < bx + bw - 2; wx += 4) {
        if ((wx * 7 + wy * 13) % 5 !== 0) {
          fillRect(g, wx, wy, 2, 3, (wx + wy) % 3 === 0 ? '#38bdf8' : '#fde047');
        }
      }
    }
  }
  // Neon pink sign
  fillRect(g, 43, 62, 10, 4, '#ec4899');
  fillRect(g, 18, 66, 8, 3, '#22d3ee');
  // Balcony railing & floor
  fillRect(g, 0, 116, 90, 44, '#1a1e3d');
  fillRect(g, 0, 106, 90, 3, '#3b4278');
  for (let x = 4; x < 90; x += 8) fillRect(g, x, 109, 2, 9, '#2c325e');
  return upscaleGridToPng(g, 6);
}

function renderSceneSakuraGarden() {
  const g = createPixelGrid(90, 160);
  fillGradV(g, 0, 108, '#ffd4e6', '#fff2f7', 12);
  // Soft hills & pond
  drawCircle(g, 20, 118, 34, '#bbf7d0');
  drawCircle(g, 74, 120, 36, '#86efac');
  fillRect(g, 0, 112, 90, 48, '#a7f3d0');
  fillRect(g, 0, 126, 90, 34, '#fce7f3');
  // Mini Torii gate center-left
  fillRect(g, 20, 74, 30, 4, '#dc2626');
  fillRect(g, 23, 81, 24, 3, '#dc2626');
  fillRect(g, 26, 78, 3, 34, '#b91c1c');
  fillRect(g, 41, 78, 3, 34, '#b91c1c');
  // Blooming sakura tree on right
  fillRect(g, 66, 62, 9, 52, '#6b3e26');
  drawCircle(g, 68, 52, 22, '#f9a8d4');
  drawCircle(g, 54, 46, 15, '#fbcfe8');
  drawCircle(g, 78, 42, 16, '#f472b6');
  drawCircle(g, 64, 34, 14, '#fce7f3');
  // Falling sakura petals
  drawStars(g, 555, 45, 145, ['#f472b6', '#fbcfe8', '#ffffff']);
  return upscaleGridToPng(g, 6);
}

function renderSceneMatchaCafe() {
  const g = createPixelGrid(90, 160);
  fillGradV(g, 0, 110, '#eef5e4', '#dbe9c8', 10);
  // Rainy garden window
  fillRect(g, 12, 16, 66, 62, '#5c4028');
  fillGradV(g, 19, 75, '#a7c99f', '#6b8e58', 8);
  fillRect(g, 0, 16, 12, 62, '#e8f1dc');
  fillRect(g, 78, 16, 12, 62, '#e8f1dc');
  fillRect(g, 44, 19, 2, 56, '#5c4028');
  // Bamboo silhouettes outside
  for (const bx of [22, 34, 56, 68]) fillRect(g, bx, 20, 3, 55, '#3f6226');
  // Warm wooden cafe counter
  fillRect(g, 0, 108, 90, 52, '#a47148');
  fillRect(g, 0, 108, 90, 4, '#c89b6d');
  // Steaming matcha cup left
  fillRect(g, 14, 96, 14, 12, '#ffffff');
  fillRect(g, 16, 97, 10, 3, '#65a30d');
  fillRect(g, 18, 90, 2, 4, '#ffffff99');
  fillRect(g, 23, 88, 2, 5, '#ffffff99');
  // Hanging paper lantern
  fillRect(g, 44, 0, 2, 10, '#44403c');
  drawCircle(g, 45, 14, 6, '#fef3c7');
  return upscaleGridToPng(g, 6);
}

function renderScenePixelGalaxy() {
  const g = createPixelGrid(90, 160);
  fillGradV(g, 0, 160, '#070518', '#1e1145', 18);
  // Nebula clouds
  drawCircle(g, 25, 55, 28, '#7c3aed33');
  drawCircle(g, 65, 95, 34, '#ec489933');
  drawCircle(g, 45, 125, 30, '#06b6d433');
  drawStars(g, 888, 95, 155, ['#ffffff', '#fde047', '#38bdf8', '#f472b6', '#c4b5fd']);
  // Ringed pixel planet
  drawCircle(g, 64, 42, 14, '#8b5cf6');
  drawCircle(g, 60, 38, 9, '#a78bfa');
  fillRect(g, 44, 42, 40, 3, '#fde047cc');
  fillRect(g, 48, 45, 32, 2, '#f472b6cc');
  // Floating moon platform at bottom
  drawCircle(g, 45, 165, 42, '#312e81');
  drawCircle(g, 45, 166, 38, '#4338ca');
  return upscaleGridToPng(g, 6);
}

function renderSceneBeachSunrise() {
  const g = createPixelGrid(90, 160);
  fillGradV(g, 0, 88, '#38bdf8', '#fed7aa', 14);
  // Sun over ocean horizon
  drawCircle(g, 45, 86, 16, '#fef08a');
  // Sparkling ocean
  fillGradV(g, 86, 124, '#0284c7', '#38bdf8', 8);
  for (let y = 89; y < 120; y += 4) {
    const w = Math.max(4, 24 - (y - 88));
    fillRect(g, 45 - Math.floor(w / 2), y, w, 2, '#fef08acc');
  }
  // Golden sandy beach
  fillGradV(g, 124, 160, '#fde68a', '#f59e0b', 6);
  fillRect(g, 0, 122, 90, 3, '#e0f2fe');
  // Palm tree silhouette left
  fillRect(g, 8, 52, 5, 76, '#78350f');
  fillRect(g, 2, 46, 18, 4, '#15803d');
  fillRect(g, 10, 42, 16, 4, '#16a34a');
  fillRect(g, 0, 52, 14, 4, '#166534');
  // Fluffy pastel clouds
  fillRect(g, 56, 26, 20, 6, '#ffffffcc');
  fillRect(g, 60, 22, 12, 4, '#ffffffcc');
  fillRect(g, 18, 34, 16, 5, '#ffffffaa');
  return upscaleGridToPng(g, 6);
}

// Launcher Icon (v2.0)
const CLOCK_BADGE = ['.OO...OO.','OYYO.OYYO','.O.OOO.O.','..OWWWO..','.OWWOWWO.','.OWWOOOW.','.OWWWWWO.','..OOOOO..','.O.....O.'];
const CLOCK_COLORS = { '.': null, O: [54,33,29,255], Y: [247,209,84,255], W: [255,250,240,255] };

function renderLauncherIcon(size, spritePack, palettes, { maskable = false } = {}) {
  const buf = new Uint8Array(size * size * 4);
  const bgTop = [255, 246, 232, 255], bgBot = [249, 224, 189, 255];
  const radius = maskable ? 0 : Math.round(size * 0.22);
  for (let y = 0; y < size; y++) {
    const t = y / (size - 1);
    const r = Math.round(bgTop[0] + (bgBot[0] - bgTop[0]) * t);
    const gv = Math.round(bgTop[1] + (bgBot[1] - bgTop[1]) * t);
    const b = Math.round(bgTop[2] + (bgBot[2] - bgTop[2]) * t);
    for (let x = 0; x < size; x++) {
      let inside = true;
      if (radius > 0) {
        if (x < radius && y < radius) inside = (radius - x - 0.5)**2 + (radius - y - 0.5)**2 <= radius**2;
        else if (x >= size - radius && y < radius) inside = (x - (size - radius) + 0.5)**2 + (radius - y - 0.5)**2 <= radius**2;
        else if (x < radius && y >= size - radius) inside = (radius - x - 0.5)**2 + (y - (size - radius) + 0.5)**2 <= radius**2;
        else if (x >= size - radius && y >= size - radius) inside = (x - (size - radius) + 0.5)**2 + (y - (size - radius) + 0.5)**2 <= radius**2;
      }
      if (inside) { const idx = (y * size + x) * 4; buf[idx] = r; buf[idx + 1] = gv; buf[idx + 2] = b; buf[idx + 3] = 255; }
    }
  }
  const colors = palettes.ginger.colors;
  const frame = spritePack.animations.alarm.frames[0];
  const scale = Math.max(1, Math.floor((size * (maskable ? 0.64 : 0.76)) / spritePack.width));
  const offX = Math.floor((size - spritePack.width * scale) / 2);
  const offY = Math.floor((size - spritePack.height * scale) / 2) + Math.round(size * 0.04);
  for (let r = 0; r < spritePack.height; r++) {
    for (let c = 0; c < spritePack.width; c++) {
      const ch = frame[r][c];
      if (ch === '.') continue;
      const rgba = hexToRgba(colors[ch]);
      if (!rgba) continue;
      for (let py = 0; py < scale; py++) for (let px = 0; px < scale; px++) {
        const x = offX + c * scale + px, y = offY + r * scale + py;
        if (x >= 0 && x < size && y >= 0 && y < size) blendPixel(buf, (y * size + x) * 4, rgba[0], rgba[1], rgba[2], rgba[3]);
      }
    }
  }
  const bScale = Math.max(1, Math.floor(size * (maskable ? 0.024 : 0.032)));
  const bX = size - Math.round(size * (maskable ? 0.16 : 0.08)) - CLOCK_BADGE[0].length * bScale;
  const bY = Math.round(size * (maskable ? 0.15 : 0.08));
  for (let r = 0; r < CLOCK_BADGE.length; r++) for (let c = 0; c < CLOCK_BADGE[r].length; c++) {
    const rgba = CLOCK_COLORS[CLOCK_BADGE[r][c]];
    if (!rgba) continue;
    for (let py = 0; py < bScale; py++) for (let px = 0; px < bScale; px++) {
      const x = bX + c * bScale + px, y = bY + r * bScale + py;
      if (x >= 0 && x < size && y >= 0 && y < size) blendPixel(buf, (y * size + x) * 4, rgba[0], rgba[1], rgba[2], rgba[3]);
    }
  }
  return encodePngRgba(size, size, buf);
}

function renderStatusBarIcon(size, spritePack) {
  const buf = new Uint8Array(size * size * 4);
  const frame = spritePack.animations.idle.frames[0];
  const scale = Math.floor(size / spritePack.width);
  const offX = Math.floor((size - spritePack.width * scale) / 2);
  const offY = Math.floor((size - spritePack.height * scale) / 2);
  for (let r = 0; r < spritePack.height; r++) for (let c = 0; c < spritePack.width; c++) {
    const ch = frame[r][c];
    if (ch === '.' || ch === 'D' || ch === 'E' || ch === 'P') continue;
    for (let py = 0; py < scale; py++) for (let px = 0; px < scale; px++) {
      const x = offX + c * scale + px, y = offY + r * scale + py;
      if (x >= 0 && x < size && y >= 0 && y < size) {
        const idx = (y * size + x) * 4;
        buf[idx] = 255; buf[idx + 1] = 255; buf[idx + 2] = 255; buf[idx + 3] = 255;
      }
    }
  }
  return encodePngRgba(size, size, buf);
}

async function exists(p) { try { await access(p); return true; } catch { return false; } }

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
    PALETTES = { ...wsCat.PALETTES, ...EXTRA_PALETTES };
    PALETTE_IDS = [...wsCat.PALETTE_IDS, ...Object.keys(EXTRA_PALETTES)];
    SPRITE_PACK = {
      ...wsCat.SPRITE_PACK,
      animations: {
        ...wsCat.SPRITE_PACK.animations,
        alarm: buildAlarmAnimation(wsCat.SPRITE_PACK.animations.idle.frames[0]),
      },
    };
    WEARABLES = [
      ...EXTRA_WEARABLES,
      ...wsShop.SHOP_ITEMS.filter((i) => i.rows && i.colors),
      ...wsV5.GACHA_ITEMS.filter((i) => i.rows && i.colors),
    ];

    const outJs = `// Auto-generated self-contained MeowAlarm v2.0.0 Pixel Cat Pack
export const GRID_WIDTH = ${GRID_WIDTH};
export const GRID_HEIGHT = ${GRID_HEIGHT};
export const PALETTE_IDS = ${JSON.stringify(PALETTE_IDS, null, 2)};
export const PALETTES = ${JSON.stringify(PALETTES, null, 2)};
export const SPRITE_PACK = ${JSON.stringify(SPRITE_PACK, null, 2)};
export const WEARABLES = ${JSON.stringify(WEARABLES, null, 2)};
export const WEARABLES_BY_ID = Object.fromEntries(WEARABLES.map((w) => [w.id, w]));
`;
    await writeFile(localCatPath, outJs, 'utf8');
    console.log(`Generated cat-data.js (${PALETTE_IDS.length} cats, ${Object.keys(SPRITE_PACK.animations).length} animations, ${WEARABLES.length} wearables)`);
  } else {
    const localCat = await import('file:///' + localCatPath.replace(/\\/g, '/'));
    GRID_WIDTH = localCat.GRID_WIDTH;
    GRID_HEIGHT = localCat.GRID_HEIGHT;
    PALETTE_IDS = localCat.PALETTE_IDS;
    PALETTES = localCat.PALETTES;
    SPRITE_PACK = localCat.SPRITE_PACK;
    console.log('Loaded existing self-contained cat-data.js');
  }

  await mkdir(ICONS_DIR, { recursive: true });
  await mkdir(RES_DIR, { recursive: true });
  await mkdir(SCENES_DIR, { recursive: true });

  await writeFile(path.join(ICONS_DIR, 'icon-192.png'), renderLauncherIcon(192, SPRITE_PACK, PALETTES));
  await writeFile(path.join(ICONS_DIR, 'icon-512.png'), renderLauncherIcon(512, SPRITE_PACK, PALETTES));
  await writeFile(path.join(ICONS_DIR, 'icon-maskable-512.png'), renderLauncherIcon(512, SPRITE_PACK, PALETTES, { maskable: true }));
  await writeFile(path.join(RES_DIR, 'ic_stat_alarm.png'), renderStatusBarIcon(96, SPRITE_PACK));

  const scenes = [
    ['scene_cozy_bedroom.png', renderSceneCozyBedroom],
    ['scene_tokyo_night.png', renderSceneTokyoNight],
    ['scene_sakura_garden.png', renderSceneSakuraGarden],
    ['scene_matcha_cafe.png', renderSceneMatchaCafe],
    ['scene_pixel_galaxy.png', renderScenePixelGalaxy],
    ['scene_beach_sunrise.png', renderSceneBeachSunrise],
  ];
  let sceneBytes = 0;
  for (const [name, fn] of scenes) {
    const png = fn();
    sceneBytes += png.length;
    await writeFile(path.join(SCENES_DIR, name), png);
  }
  console.log(`Generated 6 HD pixel-art scenes (${(sceneBytes / 1024).toFixed(1)} KB total) & icons.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
