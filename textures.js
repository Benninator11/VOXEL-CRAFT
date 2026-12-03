'use strict';
// ===== Ultra-hochaufloesender 256x256-Materialatlas mit prozeduralen Mikrodetails =====
// 16x so viele Texel pro Blockseite; Grundmuster plus hochaufloesender Material-Detail-Layer.
// Touch-Geräte bekommen einen 2048²-Atlas: einige mobile WebGL-Treiber
// verlieren bei 4096²-Texturen den Kontext oder rendern nur noch schwarz.
const TOUCH_RENDERER = (navigator.maxTouchPoints || 0) > 0 ||
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
const TS = TOUCH_RENDERER ? 128 : 256, AT = 16, PIXEL_SCALE = TS / 16;
const atlas = document.createElement('canvas');
atlas.width = atlas.height = TS * AT;
const actx = atlas.getContext('2d', { willReadFrequently: true });
let _s = 987654321;
const R = () => { _s = (Math.imul(_s, 1664525) + 1013904223) >>> 0; return _s / 4294967296; };
const cl = (v) => Math.max(0, Math.min(255, v | 0));
function px(t, x, y, c, a) {
  if (x < 0 || y < 0 || x >= 16 || y >= 16) return;
  const ox = (t % AT) * TS, oy = Math.floor(t / AT) * TS;
  const dx = ox + x * PIXEL_SCALE, dy = oy + y * PIXEL_SCALE;
  actx.clearRect(dx, dy, PIXEL_SCALE, PIXEL_SCALE);
  actx.fillStyle = 'rgba(' + cl(c[0]) + ',' + cl(c[1]) + ',' + cl(c[2]) + ',' + (a === undefined ? 1 : a / 255) + ')';
  actx.fillRect(dx, dy, PIXEL_SCALE, PIXEL_SCALE);
}
function tile(t, fn) {
  const ox = (t % AT) * TS, oy = Math.floor(t / AT) * TS;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const c = fn(x, y); if (!c) continue;
    const alpha = c[3] === undefined ? 255 : c[3];
    const dx = ox + x * PIXEL_SCALE, dy = oy + y * PIXEL_SCALE;
    actx.clearRect(dx, dy, PIXEL_SCALE, PIXEL_SCALE);
    if (alpha <= 0) continue;
    for (let sy = 0; sy < PIXEL_SCALE; sy++) for (let sx = 0; sx < PIXEL_SCALE; sx++) {
      const grain = (R() - 0.5) * 8;
      actx.fillStyle = 'rgba(' + cl(c[0] + grain) + ',' + cl(c[1] + grain) + ',' + cl(c[2] + grain * 0.85) + ',' + (alpha / 255) + ')';
      actx.fillRect(dx + sx, dy + sy, 1, 1);
    }
  }
}
const jit = (b, v) => { const n = (R() - 0.5) * 2 * v; return [b[0] + n, b[1] + n, b[2] + n * 0.9]; };
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

const T = { white: 0, grassTop: 1, grassSide: 2, dirt: 3, stone: 4, sand: 5, water: 6, logSide: 7, logTop: 8, leaves: 9, planks: 10, coal: 11, iron: 12, cobble: 13, glass: 14, tntSide: 15, tntTop: 16, tntBot: 17, benchTop: 18, benchSide: 19, furnFront: 20, furnSide: 21, furnTop: 22, bedTop: 23, bedSide: 24, enchTop: 25, enchSide: 26, crack: 30, mob: 40, skin: 41 };
const ITEMTILE = { 109: 80, 110: 81, 111: 82, 112: 83, 100: 48, 101: 49, 102: 50, 103: 51, 104: 52, 105: 53, 106: 54, 107: 55, 108: 56, 113: 57, 114: 58, 115: 84, 116: 85, 117: 86, 118: 87, 119: 88, 120: 89, 121: 90, 122: 91, 123: 53, 124: 82, 125: 49, 126: 50, 127: 54, 128: 56, 129: 92, 130: 93 };

function stoneBase(x, y) {
  const strata = Math.sin(x * 1.15 + Math.sin(y * 0.8) * 1.7) * 4.5;
  const grain = (R() - 0.5) * 17;
  const fleck = ((x * 7 + y * 11) % 13 === 0) ? -13 : 0;
  const b = 124 + strata + grain + fleck;
  return [b, b * 0.995, b + 3.5];
}

function addMaterialMicrodetail() {
  // Detail-Layer auf echter Texel-Aufloesung: Poren, Fasern, mineralische Adern,
  // kleine Farbwolken und Materialkanten. Transparente Bereiche bleiben unangetastet.
  const materialTiles = [
    [1, 'grass'], [2, 'grassSide'], [3, 'dirt'], [4, 'stone'],
    [5, 'sand'], [6, 'water'], [7, 'wood'], [8, 'woodEnd'],
    [9, 'leaves'], [10, 'planks'], [11, 'oreCoal'], [12, 'oreIron'],
    [13, 'cobble'], [14, 'glass'], [60, 'snow'], [61, 'ice'],
    [62, 'redSand'], [63, 'clay'], [64, 'gravel'], [68, 'wood'], [69, 'woodEnd']
  ];
  const hash = (x, y, t) => {
    let n = Math.imul(x + t * 131, 374761393) ^ Math.imul(y + t * 977, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  for (const [id, type] of materialTiles) {
    const ox = (id % AT) * TS, oy = Math.floor(id / AT) * TS;
    const image = actx.getImageData(ox, oy, TS, TS), d = image.data;
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) {
      const i = (y * TS + x) * 4, a = d[i + 3];
      if (a < 12) continue;
      const n = hash(x, y, id), broad = hash(x >> 2, y >> 2, id + 31) - 0.5;
      // Große, zusammenhängende Farbcluster statt gleichförmigem Pixelrauschen.
      const region = hash(x >> 4, y >> 4, id + 83);
      let patchTone = [0.84, 0.92, 1.0, 1.08, 1.16][Math.min(4, Math.floor(region * 5))];
      if (type === 'water' || type === 'ice' || type === 'glass') patchTone = 1 + (patchTone - 1) * 0.48;
      let v = (n - 0.5) * 8 + broad * 6;
      let r = 0, g = 0, b = 0;
      if (type === 'grass' || type === 'grassSide') {
        const blade = Math.sin(x * 0.1075 + Math.sin(y * 0.04) * 2.2);
        v += blade * 2.8;
        if (n > 0.985) { r += 16; g += 22; b -= 5; }
        else if (n < 0.018) { r -= 14; g -= 19; b -= 8; }
        if (type === 'grassSide' && y < 15 && hash(x >> 1, y, id + 7) > 0.88) g += 7;
      } else if (type === 'dirt' || type === 'clay' || type === 'redSand') {
        const pore = hash(x >> 1, y >> 1, id + 5);
        v += pore > 0.93 ? -12 : pore < 0.07 ? 8 : 0;
        if (n > 0.986) { r += 18; g += 9; b -= 3; }
      } else if (type === 'stone' || type === 'gravel' || type === 'oreCoal' || type === 'oreIron') {
        const vein = Math.sin(x * 0.0525 + Math.sin(y * 0.0325) * 1.8);
        v += vein * 3.2;
        if (n > 0.976) { r += 18; g += 17; b += 15; }
        if (n < 0.022) { r -= 24; g -= 23; b -= 21; }
        if (type === 'oreIron' && n > 0.88) { r += 11; g += 4; b -= 5; }
      } else if (type === 'sand') {
        const ripple = Math.sin(y * 0.105 + Math.sin(x * 0.03) * 2.5);
        v += ripple * 4;
        if (n > 0.985) { r += 13; g += 11; b += 5; }
      } else if (type === 'water' || type === 'ice') {
        v += Math.sin(x * 0.045 + y * 0.03) * 2;
        if (n > 0.994) { r += 18; g += 22; b += 25; }
      } else if (type === 'wood' || type === 'woodEnd' || type === 'planks') {
        const grain = Math.sin(x * 0.155 + Math.sin(y * 0.02) * 2.6);
        v += grain * 5;
        if (n > 0.989) { r -= 18; g -= 13; b -= 8; }
        if (type === 'woodEnd') v += Math.sin(Math.hypot(x - TS / 2, y - TS / 2) * 0.18) * 3;
      } else if (type === 'leaves') {
        const cluster = Math.sin(x * 0.21) * Math.cos(y * 0.18);
        v += cluster * 4;
        if (n > 0.94) { r += 9; g += 18; b -= 4; }
      } else if (type === 'cobble') {
        const edge = Math.min(x % 16, 15 - (x % 16), y % 16, 15 - (y % 16));
        v += edge < 2 ? -7 : 2;
        if (n > 0.982) { r += 20; g += 20; b += 21; }
      } else if (type === 'glass') {
        if ((x + y * 2) % 29 === 0) { r += 8; g += 12; b += 16; }
      } else if (type === 'snow') {
        if (n > 0.98) { r -= 12; g -= 8; b -= 2; }
      }
      d[i] = cl(d[i] * patchTone + v + r);
      d[i + 1] = cl(d[i + 1] * patchTone + v + g);
      d[i + 2] = cl(d[i + 2] * patchTone + v * 0.88 + b);
    }
    actx.putImageData(image, ox, oy);
  }
}

function genTextures() {
  tile(T.white, () => [255, 255, 255]);
  tile(T.grassTop, (x, y) => {
    const base = jit([91, 157, 53], 17);
    if ((x * 13 + y * 7) % 29 === 0) return shade(base, 0.62);
    if ((x * 5 + y * 11) % 31 === 0) return mixc(base, [165, 190, 83], 0.48);
    if (R() < 0.055) return shade(base, 0.76);
    return base;
  });
  const drop = []; for (let x = 0; x < 16; x++) drop[x] = 3 + Math.floor(R() * 3);
  tile(T.grassSide, (x, y) => {
    if (y < drop[x]) return jit([88, 151, 50], 15);
    const soil = jit([116, 80, 53], 14);
    if ((x * 3 + y * 5) % 23 === 0) return shade(soil, 0.65);
    if (y > 7 && (x + y * 2) % 17 === 0) return mixc(soil, [75, 58, 42], 0.35);
    return soil;
  });
  tile(T.dirt, (x, y) => {
    const c = jit([119, 82, 55], 14);
    if ((x * 9 + y * 5) % 19 === 0) return shade(c, 0.62);
    if ((x * 3 + y * 7) % 27 === 0) return mixc(c, [161, 121, 82], 0.42);
    return R() < 0.05 ? shade(c, 0.78) : c;
  });
  tile(T.stone, (x, y) => {
    let c = stoneBase(x, y);
    if ((x * 5 + y * 9) % 37 === 0) c = shade(c, 0.65);
    else if ((x * 11 + y * 3) % 41 === 0) c = mixc(c, [190, 190, 184], 0.28);
    return R() < 0.035 ? shade(c, 0.76) : c;
  });
  tile(T.sand, (x, y) => {
    const ripple = Math.sin(y * 1.15 + Math.sin(x * 0.45) * 1.4) * 5;
    const c = jit([218 + ripple, 204 + ripple, 143 + ripple * 0.65], 8);
    return (x + y * 3) % 31 === 0 ? shade(c, 0.82) : c;
  });
  tile(T.water, (x, y) => {
    const wave = Math.sin(x * 0.9 + Math.sin(y * 0.7) * 1.6) * 0.5 + 0.5;
    const c = jit([35 + wave * 10, 91 + wave * 17, 183 + wave * 29], 9);
    if ((x * 2 + y * 5) % 17 === 0) return mixc(c, [148, 198, 245], 0.48);
    return c;
  });
  tile(T.logSide, (x, y) => {
    const groove = Math.sin(x * 1.75 + Math.sin(y * 0.35) * 0.8);
    let k = 0.76 + 0.22 * groove + (R() - 0.5) * 0.14;
    if ((x * 7 + y * 3) % 37 === 0) k *= 0.68;
    return shade([112, 80, 47], k);
  });
  tile(T.logTop, (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); if (d > 6.5) return jit([92, 66, 38], 8); return Math.floor(Math.hypot(x - 7.5, y - 7.5)) % 2 ? jit([158, 122, 74], 8) : jit([132, 100, 60], 8); });
  tile(T.leaves, (x, y) => {
    const cluster = Math.sin(x * 0.82 + Math.cos(y * 0.54) * 2) * Math.cos(y * 0.9);
    if (R() < 0.11 || cluster < -0.78) return [0, 0, 0, 0];
    const base = mixc([34, 102, 34], [77, 157, 48], Math.max(0, cluster) * 0.62);
    if ((x * 3 + y * 5) % 23 === 0) return mixc(base, [142, 185, 71], 0.3);
    return jit(base, 19);
  });
  tile(T.planks, (x, y) => {
    const row = Math.floor(y / 4), line = y % 4 === 3;
    let c = jit([169, 130, 73], 9);
    const knot = Math.hypot(x - (row % 2 ? 5 : 11), y - (row * 4 + 1.5));
    if (knot < 1.2) c = shade(c, 0.68);
    else if (row % 2 ? x === 5 : x === 11) c = shade(c, 0.82);
    if (line) return shade(c, 0.68);
    if ((x * 7 + y * 3) % 37 === 0) return mixc(c, [205, 166, 103], 0.22);
    return c;
  });
  const ore = (t, col) => { const sp = []; for (let i = 0; i < 6; i++) sp.push([2 + R() * 12, 2 + R() * 12]); tile(t, (x, y) => { for (const s of sp) if (Math.hypot(x - s[0], y - s[1]) < 1.9 + R() * 0.5) return jit(col, 14); return stoneBase(x, y); }); };
  ore(T.coal, [36, 36, 38]); ore(T.iron, [214, 166, 126]);
  const seeds = []; for (let i = 0; i < 7; i++) seeds.push([R() * 16, R() * 16, 0.75 + R() * 0.3]);
  const cob = (x, y) => { let b = 1e9, b2 = 1e9, bi = 0; for (let i = 0; i < seeds.length; i++) for (const ox of [-16, 0, 16]) for (const oy of [-16, 0, 16]) { const d = Math.hypot(x - seeds[i][0] - ox, y - seeds[i][1] - oy); if (d < b) { b2 = b; b = d; bi = i; } else if (d < b2) b2 = d; } return b2 - b < 1.1 ? shade([70, 70, 74], 1) : shade(jit([128, 128, 132], 8), seeds[bi][2]); };
  tile(T.cobble, cob);
  tile(T.glass, (x, y) => { const e = x === 0 || y === 0 || x === 15 || y === 15; if (e) return [205, 232, 240, 255]; if ((x === y || x === y + 1) && x > 2 && x < 8) return [235, 248, 255, 255]; return [200, 230, 240, 0]; });
  const font = { T: ['111', '010', '010', '010', '010'], N: ['101', '111', '111', '101', '101'] };
  tile(T.tntSide, (x, y) => { if (y >= 5 && y <= 10) { const lx = x - 2; const L = ['T', 'N', 'T']; const ci = Math.floor(lx / 4); if (y >= 6 && y <= 10 && lx >= 0 && lx < 12 && lx % 4 < 3 && ci < 3 && font[L[ci]][y - 6][lx % 4] === '1') return [30, 30, 30]; return jit([228, 224, 214], 6); } return jit([196, 38, 30], 10); });
  tile(T.tntTop, (x, y) => (Math.hypot(x - 7.5, y - 7.5) < 1.6 ? [30, 30, 30] : jit([186, 36, 28], 9)));
  tile(T.tntBot, () => jit([160, 30, 24], 8));
  tile(T.benchTop, (x, y) => (x % 8 === 0 || y % 8 === 0 ? jit([100, 70, 36], 6) : jit([176, 138, 80], 8)));
  tile(T.benchSide, (x, y) => (y < 3 ? jit([96, 66, 34], 6) : (x === 2 || x === 13) && y > 3 ? jit([120, 120, 128], 6) : jit([168, 130, 74], 8)));
  tile(T.furnSide, cob);
  tile(T.furnTop, (x, y) => shade(cob(x, y), 0.85));
  tile(T.furnFront, (x, y) => { if (x > 3 && x < 12 && y > 4 && y < 12) return y > 9 ? [230, 120 + (x % 3) * 25, 30] : [24, 24, 26]; if (x > 4 && x < 11 && y > 1 && y < 4) return [40, 40, 44]; return cob(x, y); });
  tile(T.bedTop, (x, y) => (y < 5 ? jit([240, 240, 240], 5) : jit([190, 40, 48], 10)));
  tile(T.bedSide, (x, y) => (y > 10 ? jit([150, 110, 60], 8) : y < 5 ? jit([205, 50, 58], 8) : jit([230, 230, 230], 6)));
  tile(T.enchTop, (x, y) => { const e = x < 2 || y < 2 || x > 13 || y > 13; if (e) return [150, 30, 40]; if ((x + y) % 5 === 0) return [90, 220, 230]; return jit([28, 18, 42], 6); });
  tile(T.enchSide, (x, y) => (y < 4 ? [150, 30, 40] : (x * 3 + y) % 11 === 0 ? [140, 90, 220] : jit([32, 22, 46], 6)));
  tile(27, (x, y) => x > 1 && x < 14 && y > 1 && y < 14 ? (y === 7 || y === 8 ? [82, 45, 18] : jit([146, 92, 48], 9)) : [72, 43, 22]);
  tile(28, (x, y) => (y === 3 || y === 12 || x === 3 || x === 12) ? [80, 48, 23] : jit([128, 77, 38], 8));
  // Risse (Abbau-Animation), 10 Stufen
  const pts = []; for (let w = 0; w < 5; w++) { let x = 7 + (R() - 0.5) * 6, y = 7 + (R() - 0.5) * 6, a = R() * 6.28; for (let i = 0; i < 28; i++) { a += (R() - 0.5) * 1.2; x += Math.cos(a) * 0.9; y += Math.sin(a) * 0.9; pts.push([Math.round(x), Math.round(y), i]); } }
  for (let s = 0; s < 10; s++) { const lim = 3 + s * 3; for (const p of pts) if (p[2] < lim) px(T.crack + s, p[0], p[1], [10, 10, 10], 215); }
  tile(T.mob, () => { const n = 205 + R() * 50; return [n, n, n]; });
  tile(T.skin, () => jit([208, 152, 118], 10));
  // ---- Item-Icons ----
  const ol = [24, 18, 14];
  const circle = (t, cx, cy, r, c, v) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r) px(t, x, y, d > r - 0.9 ? shade(c, 0.7) : jit(c, v)); } };
  circle(48, 8, 8, 5, [34, 34, 36], 8); for (const [x, y] of [[6, 6], [9, 7], [7, 10], [10, 5]]) px(48, x, y, [90, 90, 96]);
  circle(49, 8, 8, 5.4, [236, 150, 150], 10); circle(49, 8, 8, 2.5, [250, 200, 200], 6);
  circle(53, 8, 8, 5.4, [150, 90, 50], 10); circle(53, 8, 8, 2.5, [190, 130, 80], 6);
  circle(50, 8, 9, 5, [210, 36, 36], 10); px(50, 6, 7, [255, 150, 150]); px(50, 8, 3, [90, 60, 30]); px(50, 8, 4, [90, 60, 30]); for (const [x, y] of [[9, 3], [10, 3], [10, 4]]) px(50, x, y, [60, 170, 50]);
  const ingot = (t, c) => { for (let y = 5; y < 12; y++) for (let x = 3; x < 14; x++) { const sh = x - 3 > 10 - (y - 5) * 1 ? 0.8 : 1; if (x - (11 - y) >= -4 && x - (11 - y) <= 4 + 3) px(t, x, y, y === 5 || x === 3 ? shade(c, 1.15) : shade(c, sh * (0.85 + (R() - 0.5) * 0.1))); } };
  ingot(54, [226, 226, 232]);
  const handle = (t) => { for (let i = 3; i < 14; i++) { px(t, i - 1, 15 - i, [92, 64, 34]); px(t, i, 15 - i, [128, 92, 50]); } };
  const pick = (t, c) => { handle(t); for (const [x, y] of [[4, 4], [5, 3], [6, 2], [7, 2], [8, 2], [9, 2], [10, 3], [11, 4], [12, 5], [12, 6], [4, 5], [3, 6], [5, 4], [6, 3], [7, 3], [8, 3], [9, 3], [10, 4], [11, 5]]) px(t, x, y, jit(c, 10)); };
  pick(51, [176, 138, 80]); pick(55, [226, 226, 232]);
  const sword = (t, c) => { for (let i = 0; i < 9; i++) { px(t, 13 - i, 2 + i, shade(c, 1.1)); px(t, 12 - i, 2 + i, jit(c, 8)); px(t, 13 - i, 3 + i, shade(c, 0.8)); } for (let i = 0; i < 4; i++) { px(t, 3 + i, 10 + i - 2 + 0, [110, 78, 40]); px(t, 5 + i, 8 + i - 2 + 2, [110, 78, 40]); } px(t, 3, 12, [92, 64, 34]); px(t, 2, 13, [92, 64, 34]); px(t, 2, 14, [92, 64, 34]); };
  sword(52, [176, 138, 80]); sword(56, [226, 226, 232]);
  const toolIcon = (t, col, kind) => {
    for (let i = 3; i < 14; i++) px(t, i - 1, 15 - i, [112, 78, 42]);
    if (kind === 'sword') { for (let i = 0; i < 9; i++) px(t, 13 - i, 2 + i, jit(col, 8)); return; }
    if (kind === 'shovel') { for (const [x, y] of [[6, 2], [7, 2], [5, 3], [6, 3], [7, 3], [8, 3], [5, 4], [6, 4], [7, 4], [8, 4], [6, 5], [7, 5]]) px(t, x, y, jit(col, 8)); return; }
    const points = kind === 'axe' ? [[4, 3], [5, 2], [6, 2], [7, 3], [7, 4], [6, 5], [5, 5]] : [[4, 4], [5, 3], [6, 2], [7, 2], [8, 2], [9, 2], [10, 3], [11, 4], [4, 5], [3, 6], [5, 4], [6, 3], [7, 3], [8, 3], [9, 3], [10, 4]];
    for (const [x, y] of points) px(t, x, y, jit(col, 8));
  };
  toolIcon(57, [112, 112, 118], 'pick'); toolIcon(58, [112, 112, 118], 'sword');
  toolIcon(84, [112, 112, 118], 'axe'); toolIcon(85, [112, 112, 118], 'shovel');
  for (let y = 3; y < 14; y++) px(86, 7, y, [132, 92, 48]);
  tile(87, (x, y) => y > 3 && y < 13 && x > 5 && x < 10 ? (y < 7 ? [255, 224, 112] : [190, 112, 36]) : [0, 0, 0, 0]);
  toolIcon(88, [176, 138, 80], 'axe'); toolIcon(89, [176, 138, 80], 'shovel');
  toolIcon(90, [226, 226, 232], 'axe'); toolIcon(91, [226, 226, 232], 'shovel');
  const bottleIcon = (t, filled) => {
    const glass = [186, 218, 234], edge = [104, 151, 174];
    for (let y = 1; y <= 4; y++) for (let x = 6; x <= 9; x++) px(t, x, y, y === 1 || x === 6 || x === 9 ? edge : glass);
    for (let y = 4; y <= 14; y++) for (let x = 4; x <= 11; x++) {
      const rim = x === 4 || x === 11 || y === 14;
      if (rim) px(t, x, y, edge);
      else if (filled && y >= 8) px(t, x, y, y === 8 ? [93, 177, 235] : [42, 116, 204]);
      else px(t, x, y, [218, 239, 248]);
    }
    for (let y = 5; y <= 7; y++) px(t, 6, y, [250, 255, 255]);
    px(t, 5, 13, [250, 255, 255]);
  };
  bottleIcon(92, false); bottleIcon(93, true);

  // ---- neue Biom-Blöcke ----
  tile(60, () => jit([246, 249, 253], 5));
  tile(61, (x, y) => ((x + y) % 7 === 0 ? [214, 238, 255] : jit([160, 200, 240], 8)));
  tile(62, () => jit([192, 102, 52], 10));
  tile(63, () => jit([152, 88, 66], 6));
  tile(64, () => { const c = jit([138, 132, 130], 24); return R() < 0.15 ? shade(c, 0.7) : c; });
  tile(65, (x, y) => (x === 0 || x === 15 ? [18, 84, 30] : x % 4 === 2 && y % 3 === 1 ? [232, 242, 205] : jit([34, 132, 52], 10)));
  tile(66, (x, y) => (Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) > 6.5 ? [18, 84, 30] : jit([54, 152, 62], 10)));
  tile(67, () => (R() < 0.14 ? [0, 0, 0, 0] : jit([30, 88, 56], 18)));
  tile(68, (x) => shade([72, 54, 36], 0.8 + 0.2 * Math.sin(x * 2.3) + (R() - 0.5) * 0.15));
  tile(69, (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); if (d > 6.5) return jit([60, 44, 28], 6); return Math.floor(Math.hypot(x - 7.5, y - 7.5)) % 2 ? jit([112, 84, 54], 6) : jit([90, 66, 42], 6); });
  { const bl = []; for (let x = 0; x < 16; x++) bl[x] = R() < 0.65 ? 5 + Math.floor(R() * 9) : 0;
    tile(70, (x, y) => (bl[x] && y >= 16 - bl[x] ? jit([84, 150, 48], 22) : [0, 0, 0, 0])); }
  const flower = (t, pet) => tile(t, (x, y) => { if ((x === 7 || x === 8) && y >= 8) return jit([60, 130, 40], 10); if (x >= 5 && x <= 10 && y >= 3 && y <= 8 && !((x === 5 || x === 10) && (y === 3 || y === 8)) ) return (x === 7 || x === 8) && (y === 5 || y === 6) ? [250, 230, 90] : jit(pet, 10); if ((x === 4 || x === 11) && y >= 4 && y <= 6) return [0, 0, 0, 0]; if (y > 11 && (x === 5 || x === 10)) return jit([60, 130, 40], 10); return [0, 0, 0, 0]; });
  flower(71, [214, 30, 36]); flower(72, [248, 214, 40]);
  tile(73, () => jit([216, 182, 142], 6));
  tile(74, () => jit([166, 168, 76], 14));
  { const dr = []; for (let x = 0; x < 16; x++) dr[x] = 3 + Math.floor(R() * 3); tile(75, (x, y) => (y < dr[x] ? jit([166, 168, 76], 14) : jit([121, 85, 58], 12))); }
  const circ2 = (t, cx, cy, r, c, v) => { for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const d = Math.hypot(x - cx, y - cy); if (d <= r) px(t, x, y, d > r - 0.9 ? shade(c, 0.7) : jit(c, v)); } };
  circ2(80, 8, 8, 5.4, [176, 56, 56], 10); for (const [x, y] of [[6, 6], [9, 8], [7, 10]]) px(80, x, y, [236, 190, 190]);
  circ2(81, 8, 8, 5.4, [112, 62, 36], 10); for (const [x, y] of [[6, 7], [9, 9]]) px(81, x, y, [60, 30, 18]);
  circ2(82, 7, 6, 4.2, [238, 204, 176], 8); for (let i = 0; i < 5; i++) px(82, 10 + i, 9 + i, [235, 235, 225]); px(82, 14, 13, [245, 245, 240]); px(82, 15, 14, [245, 245, 240]);
  circ2(83, 7, 6, 4.2, [200, 130, 50], 10); for (let i = 0; i < 5; i++) px(83, 10 + i, 9 + i, [235, 235, 225]); px(83, 14, 13, [245, 245, 240]); px(83, 15, 14, [245, 245, 240]);
  void ol;
  addMaterialMicrodetail();
  atlasReady();
}
function atlasReady() { }
genTextures();

// Block-Seitenzuordnung: faces 0:+x 1:-x 2:+y 3:-y 4:+z 5:-z
const TILEMAP = {
  1: { t: T.grassTop, s: T.grassSide, b: T.dirt }, 2: T.dirt, 3: T.stone, 4: T.sand, 5: T.water,
  6: { t: T.logTop, s: T.logSide, b: T.logTop }, 7: T.leaves, 8: T.planks, 9: T.coal, 10: T.iron, 11: T.cobble, 12: T.glass,
  13: { t: T.tntTop, s: T.tntSide, b: T.tntBot }, 14: { t: T.benchTop, s: T.benchSide, b: T.planks },
  15: { t: T.furnTop, s: T.furnSide, b: T.furnTop, f: T.furnFront }, 16: { t: T.bedTop, s: T.bedSide, b: T.planks },
  17: { t: T.enchTop, s: T.enchSide, b: T.enchSide }, 31: { t: 27, s: 28, b: 27 },
  18: 60, 19: 61, 20: 62, 21: 63, 22: 64, 23: { t: 66, s: 65, b: 66 }, 24: 67, 25: { t: 69, s: 68, b: 69 },
  26: 70, 27: 71, 28: 72, 29: 73, 30: { t: 74, s: 75, b: 3 },
  32: T.water, 33: T.water, 34: T.water, 35: T.water, 36: T.water, 37: T.water, 38: T.water, 39: T.water,
};
Object.assign(ITEMTILE, { 131: 48, 132: 49, 133: 50, 134: 51, 135: 52, 136: 53, 137: 54, 138: 55, 139: 56, 140: 57, 141: 58, 142: 59, 143: 60, 144: 61, 145: 62, 146: 63, 147: 64, 148: 65, 149: 66, 150: 67, 151: 68, 152: 69, 153: 70, 154: 71, 155: 72, 156: 73, 157: 74, 158: 75, 159: 76, 160: 77, 161: 78, 162: 79, 163: 80, 164: 81, 165: 82, 166: 83, 167: 84, 168: 85, 169: 86, 170: 87, 171: 88, 172: 89, 173: 90, 174: 91, 175: 92 });
function tileFor(id, face) {
  const m = TILEMAP[id]; if (typeof m === 'number') return m;
  if (face === 2) return m.t; if (face === 3) return m.b;
  if (face === 4 && m.f !== undefined) return m.f;
  return m.s;
}
const cubeTiles = (id) => [0, 1, 2, 3, 4, 5].map((f) => tileFor(id, f));

// UI-Icons (Dataurls)
const iconCache = new Map();
function iconURL(id) {
  if (iconCache.has(id)) return iconCache.get(id);
  const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
  const src = (t) => [(t % AT) * TS, Math.floor(t / AT) * TS, TS, TS];
  if (id >= 100) { g.drawImage(atlas, ...src(ITEMTILE[id]), 0, 0, 32, 32); }
  else if (id >= 26 && id <= 28) { g.drawImage(atlas, ...src(tileFor(id, 2)), 0, 0, 32, 32); }
  else {
    const face = (t, m, dark) => { g.save(); g.setTransform(...m); g.drawImage(atlas, ...src(t), 0, 0, TS, TS); if (dark) { g.fillStyle = 'rgba(0,0,0,' + dark + ')'; g.fillRect(0, 0, TS, TS); } g.restore(); };
    face(tileFor(id, 2), [0.5, 0.25, -0.5, 0.25, 16, 0]);
    face(tileFor(id, 4), [0.5, 0.25, 0, 0.5, 0, 8], 0.22);
    face(tileFor(id, 0), [0.5, -0.25, 0, 0.5, 16, 16], 0.4);
  }
  const u = c.toDataURL(); iconCache.set(id, u); return u;
}
