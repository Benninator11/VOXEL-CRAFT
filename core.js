'use strict';
// ===== Voxel Survival: Welt, Meshing, Rendering (keine Abhängigkeiten) =====
const CS = 16, CH = 96, SEA = 28, VOL = CS * CS * CH;
const BIOMES = ['Ebene', 'Wald', 'Wüste', 'Gebirge', 'Tundra', 'Taiga', 'Dschungel', 'Savanne', 'Mesa', 'Sumpf', 'Ozean', 'Strand', 'Fluss', 'Kristallwald', 'Vulkanland', 'Pilzsumpf'];
// id: [name, farbe, härte]
const BLOCKS = [
  null,
  { n: 'Gras', c: [0.33, 0.62, 0.22], h: 0.6 },
  { n: 'Erde', c: [0.47, 0.33, 0.2], h: 0.5 },
  { n: 'Stein', c: [0.5, 0.5, 0.52], h: 1.5 },
  { n: 'Sand', c: [0.85, 0.8, 0.55], h: 0.5 },
  { n: 'Wasser', c: [0.2, 0.4, 0.85], h: 99 },
  { n: 'Holz', c: [0.4, 0.27, 0.14], h: 1.0 },
  { n: 'Blätter', c: [0.16, 0.45, 0.14], h: 0.25 },
  { n: 'Bretter', c: [0.72, 0.56, 0.3], h: 0.8 },
  { n: 'Kohleerz', c: [0.3, 0.3, 0.32], h: 2 },
  { n: 'Eisenerz', c: [0.65, 0.5, 0.42], h: 2.5 },
  { n: 'Bruchstein', c: [0.42, 0.42, 0.45], h: 1.6 },
  { n: 'Glas', c: [0.72, 0.88, 0.95], h: 0.3 },
  { n: 'TNT', c: [0.85, 0.2, 0.15], h: 0.1 },
  { n: 'Werkbank', c: [0.6, 0.4, 0.2], h: 1 },
  { n: 'Ofen', c: [0.35, 0.35, 0.38], h: 1.5 },
  { n: 'Bett', c: [0.8, 0.2, 0.25], h: 0.3 },
  { n: 'Zaubertisch', c: [0.3, 0.1, 0.45], h: 1.5 },
  { n: 'Schnee', c: [0.95, 0.97, 1], h: 0.2 },
  { n: 'Eis', c: [0.6, 0.78, 0.95], h: 0.5 },
  { n: 'Rotsand', c: [0.75, 0.4, 0.2], h: 0.5 },
  { n: 'Ton', c: [0.59, 0.34, 0.26], h: 1.2 },
  { n: 'Kies', c: [0.52, 0.5, 0.5], h: 0.6 },
  { n: 'Kaktus', c: [0.2, 0.5, 0.2], h: 0.4 },
  { n: 'Fichtennadeln', c: [0.11, 0.33, 0.2], h: 0.25 },
  { n: 'Fichtenholz', c: [0.27, 0.2, 0.13], h: 1 },
  { n: 'Gras', c: [0.35, 0.65, 0.25], h: 0.05 },
  { n: 'Rote Blume', c: [0.8, 0.1, 0.1], h: 0.05 },
  { n: 'Gelbe Blume', c: [0.9, 0.8, 0.1], h: 0.05 },
  { n: 'Heller Ton', c: [0.84, 0.7, 0.55], h: 1.2 },
  { n: 'Trockengras', c: [0.65, 0.65, 0.3], h: 0.6 },
  { n: 'Truhe', c: [0.48, 0.3, 0.14], h: 2.5 },
  { n: 'Fließwasser 1', c: [0.2, 0.4, 0.85], h: 99 },
  { n: 'Fließwasser 2', c: [0.2, 0.4, 0.85], h: 99 },
  { n: 'Fließwasser 3', c: [0.2, 0.4, 0.85], h: 99 },
  { n: 'Fließwasser 4', c: [0.2, 0.4, 0.85], h: 99 },
  { n: 'Fließwasser 5', c: [0.2, 0.4, 0.85], h: 99 },
  { n: 'Fließwasser 6', c: [0.2, 0.4, 0.85], h: 99 },
  { n: 'Fließwasser 7', c: [0.2, 0.4, 0.85], h: 99 },
  { n: 'Fallendes Wasser', c: [0.2, 0.4, 0.85], h: 99 },
  { n: 'Kupfererz', c: [0.62, 0.38, 0.24], h: 3.0 },
  { n: 'Golderz', c: [0.88, 0.68, 0.18], h: 3.5 },
];
const PLANT = (b) => b >= 26 && b <= 28;
const WATER = (b) => b === 5 || (b >= 32 && b <= 39);
const WATER_LEVEL = (b) => b === 5 || b === 39 ? 0 : WATER(b) ? b - 31 : 8;
const WATER_HEIGHT = (b) => !WATER(b) ? 0 : b === 5 || b === 39 ? 0.88 : Math.max(0.18, 0.88 - WATER_LEVEL(b) * 0.1);
const isSolid = (b) => b !== 0 && !WATER(b) && !PLANT(b);

// ---------- Rauschen ----------
let SEED = 1;
function hash3(x, y, z, s = 0) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + (SEED + s) * 1274126177) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
const sm = (t) => t * t * (3 - 2 * t);
function noise2(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = sm(x - ix), fz = sm(z - iz);
  const a = hash3(ix, 0, iz, s), b = hash3(ix + 1, 0, iz, s), c = hash3(ix, 0, iz + 1, s), d = hash3(ix + 1, 0, iz + 1, s);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
function noise3(x, y, z, s) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = sm(x - ix), fy = sm(y - iy), fz = sm(z - iz);
  const l = (dx, dy, dz) => hash3(ix + dx, iy + dy, iz + dz, s);
  const x00 = l(0, 0, 0) + (l(1, 0, 0) - l(0, 0, 0)) * fx, x10 = l(0, 1, 0) + (l(1, 1, 0) - l(0, 1, 0)) * fx;
  const x01 = l(0, 0, 1) + (l(1, 0, 1) - l(0, 0, 1)) * fx, x11 = l(0, 1, 1) + (l(1, 1, 1) - l(0, 1, 1)) * fx;
  const y0 = x00 + (x10 - x00) * fy, y1 = x01 + (x11 - x01) * fy;
  return y0 + (y1 - y0) * fz;
}
function fbm(x, z, oct, s) {
  let v = 0, a = 1, t = 0, f = 1;
  for (let i = 0; i < oct; i++) { v += noise2(x * f, z * f, s + i * 17) * a; t += a; a *= 0.5; f *= 2; }
  return v / t;
}

// ---------- Welt ----------
const chunks = new Map();
const ck = (cx, cz) => (cx + 32768) * 65536 + (cz + 32768);
const allEdits = new Map(); // "cx,cz" -> {idx:id}
const editKey = (cx, cz) => cx + ',' + cz;
const dirtyEditKeys = new Set();
const idx = (x, y, z) => x + z * CS + y * CS * CS;
const getChunk = (cx, cz) => chunks.get(ck(cx, cz));

function getB(x, y, z, missing = 3) {
  if (y < 0) return 3;
  if (y >= CH) return 0;
  const c = chunks.get(ck(x >> 4, z >> 4));
  if (!c) return missing;
  return c.b[idx(x & 15, y, z & 15)];
}
function waterContains(x, y, z) {
  const by = Math.floor(y), id = getB(Math.floor(x), by, Math.floor(z), 0);
  return WATER(id) && y - by < WATER_HEIGHT(id);
}

const ctr = (v) => Math.max(0, Math.min(1, (v - 0.5) * 2.6 + 0.5));
const unit = (v) => Math.max(0, Math.min(1, v));
function* genChunkSteps(cx, cz) {
  const b = new Uint8Array(VOL), hm = new Uint8Array(256), bm = new Uint8Array(256);
  const ch = { cx, cz, b, hm, bm, mesh: null, dirty: false, cabin: null };
  for (let z = 0; z < CS; z++) {
    for (let x = 0; x < CS; x++) {
    const wx = cx * CS + x, wz = cz * CS + z, ci = x + z * CS;
    const warpX = (noise2(wx * 0.0035, wz * 0.0035, 71) - 0.5) * 56;
    const warpZ = (noise2(wx * 0.0035 + 80, wz * 0.0035 - 80, 73) - 0.5) * 56;
    const tx = wx + warpX, tz = wz + warpZ;
    const c = fbm(tx * 0.0022, tz * 0.0022, 4, 7);
    const t2 = ctr(fbm(tx * 0.0035 + 300, tz * 0.0035, 3, 11)), m2 = ctr(fbm(tx * 0.0045, tz * 0.0045 + 300, 3, 13));
    const rough = fbm(tx * 0.008, tz * 0.008, 3, 17), hills = fbm(tx * 0.009, tz * 0.009, 4, 5), mval = fbm(tx * 0.0045, tz * 0.0045, 4, 23);
    const rareBiome = fbm(tx * 0.0065 + 1700, tz * 0.0065 - 1700, 3, 131);
    const ridgeNoise = fbm(tx * 0.010, tz * 0.010, 4, 83), ridge = Math.pow(1 - Math.abs(ridgeNoise * 2 - 1), 1.25);
    const mountainMask = sm(unit((mval - 0.49) / 0.20));
    let mt = mountainMask * (0.18 + ridge * 1.05), h, biome, waterLevel = SEA;
    const ocean = c < 0.4;
    if (ocean) { h = Math.max(4, SEA - 2 - (0.4 - c) * 70); mt = 0; }
    else {
      const inl = sm(unit((c - 0.385) / 0.13));
      const plainRoll = (hills - 0.5) * (3.5 + rough * 11);
      const mountainRidge = Math.pow(ridge, 1.45) * mt * 9;
      const foothills = (fbm(tx * 0.022, tz * 0.022, 3, 117) - 0.5) * (2 + mt * 5);
      const valley = (fbm(tx * 0.014 + 420, tz * 0.014 - 420, 4, 151) - 0.5) * (4 + 8 * mt);
      const microRelief = (fbm(tx * 0.055, tz * 0.055, 3, 157) - 0.5) * (2.5 + 2 * mt);
      const sharpRidges = Math.pow(Math.max(0, 1 - Math.abs(noise2(tx * 0.018, tz * 0.018, 163) - 0.5) * 2), 2) * mt * 7;
      h = SEA - 1 + inl * 3 + (c - 0.4) * 22 + plainRoll * inl + mt * 39 * inl + mountainRidge * inl + (foothills + valley + microRelief + sharpRidges) * inl;
      h += (fbm(tx * 0.035, tz * 0.035, 3, 87) - 0.5) * (1.5 + 2.5 * mt) * inl;
      mt *= inl;
    }
    if (ocean) biome = 10;
    else if (mt > 0.3) biome = 3;
    else if (t2 < 0.3) biome = m2 > 0.5 ? 5 : 4;
    else if (t2 > 0.7) biome = m2 < 0.22 ? 8 : m2 < 0.4 ? 2 : m2 < 0.62 ? 7 : 6;
    else biome = m2 > 0.7 ? 9 : m2 > 0.52 ? 1 : 0;
    // Drei seltene, großflächige Sonderbiome – über ein eigenes Seed-Rauschen verteilt.
    if (!ocean && mt < 0.3 && rareBiome > 0.76) {
      if (rareBiome > 0.91 && t2 > 0.38 && t2 < 0.72) biome = 13;
      else if (rareBiome > 0.84 && t2 > 0.58) biome = 14;
      else if (rareBiome > 0.79 && t2 < 0.58) biome = 15;
    }
    if (biome === 2) h += (fbm(tx * 0.03, tz * 0.015, 2, 3) - 0.5) * 9;
    else if (biome === 8) h = Math.floor((h - SEA) / 4) * 4 + SEA + 3;
    else if (biome === 9) h += (fbm(tx * 0.035, tz * 0.035, 2, 29) - 0.5) * 4;
    else if (biome === 4) h = SEA + (h - SEA) * 0.6;
    else if (biome === 13) h += (fbm(tx * 0.026, tz * 0.026, 3, 137) - 0.5) * 10;
    else if (biome === 14) h += Math.abs(fbm(tx * 0.018, tz * 0.018, 3, 139) - 0.5) * 24;
    else if (biome === 15) h += (fbm(tx * 0.03, tz * 0.03, 3, 141) - 0.5) * 5;
    let river = false, lake = false;
    if (!ocean && biome !== 3) {
      const lakeNoise = fbm(tx * 0.0045 + 900, tz * 0.0045 - 900, 2, 97);
      const basin = sm(unit((lakeNoise - 0.68) / 0.12));
      const lakeLevel = SEA + Math.floor(Math.max(0, Math.min(6, (c - 0.4) * 22)));
      if (basin > 0.25 && h > lakeLevel - 3) {
        h = Math.min(h, lakeLevel + 3 - basin * 7);
        lake = basin > 0.55 && h < lakeLevel;
        if (lake) waterLevel = lakeLevel;
      }
    }
    if (!ocean) {
      const rv = Math.abs(fbm(tx * 0.006 + 700, tz * 0.006, 2, 61) - 0.5);
      const riverLevel = SEA + Math.floor(Math.max(0, Math.min(8, (c - 0.4) * 28)));
      if (rv < 0.018 && h > riverLevel - 2) {
        const f = sm(unit((0.018 - rv) / 0.018));
        h -= (h - (riverLevel - 1)) * f;
        river = f > 0.3;
        if (river) { waterLevel = riverLevel; lake = false; }
      }
    }
    h = Math.max(3, Math.min(CH - 8, Math.floor(h)));
    if (river && biome !== 3) biome = 12; else if (!ocean && biome !== 3 && biome !== 9 && h <= SEA + 1) biome = 11;
    hm[ci] = h; bm[ci] = biome;
    // Oberflächenmaterial
    let top = 1, sub = 2, sd = 3;
    const hh = hash3(wx, 0, wz, 55);
    switch (biome) {
      case 2: top = 4; sub = 4; sd = 4; break;
      case 3: if (h >= 45) { top = 18; sub = 3; } else if (h >= 34) { top = hh < 0.3 ? 22 : 3; sub = 3; } break;
      case 4: top = 18; sub = 2; break;
      case 5: top = hh < 0.3 ? 18 : 1; break;
      case 7: top = 30; break;
      case 8: top = 20; sub = 20; sd = 14; break;
      case 9: top = h > SEA ? 1 : 2; break;
      case 10: top = h > SEA - 5 ? 4 : hh < 0.4 ? 22 : 2; sub = top === 22 ? 22 : 2; break;
      case 11: top = 4; sub = 4; break;
      case 12: top = hh < 0.3 ? 22 : 4; sub = top; break;
      case 13: top = 29; sub = 3; sd = 4; break;
      case 14: top = 20; sub = 3; sd = 5; break;
      case 15: top = 1; sub = 21; sd = 3; break;
    }
    for (let y = 0; y <= h; y++) {
      let id = 3; const depth = h - y;
      if (y === 0) id = 3;
      else if (depth === 0) id = top;
      else if (depth <= sd) id = biome === 8 ? [21, 29, 20, 21, 20, 29][y % 6] : sub;
      else if (y > 4) { const o = hash3(wx, y, wz, 777); if (o < 0.012 && y < 50) id = 9; else if (o > 0.994 && y < 32) id = 10; else if (o < 0.02 && y < 36) id = hash3(wx, y, wz, 778) < 0.5 ? 22 : 3; }
      if (id === 3 && y > 5 && y < 46) { const ore = hash3(wx, y, wz, 2201); if (ore < 0.010) id = 40; else if (ore > 0.997 && y < 30) id = 41; }
      if (id === 3 && y > 4 && y < h - 2 && Math.abs(noise3(wx * 0.038, y * 0.052, wz * 0.038, 41) - 0.5) < 0.015) id = 0;
      b[idx(x, y, z)] = id;
    }
    for (let y = h + 1; y <= (river || lake ? waterLevel : SEA); y++) b[idx(x, y, z)] = 5;
    if (h < SEA && t2 < 0.3) b[idx(x, SEA, z)] = 19;
    }
    yield;
  }
  const put = (x, y, z, id, airOnly) => { if (x < 0 || x >= CS || z < 0 || z >= CS || y < 0 || y >= CH) return; const i = idx(x, y, z); if (!airOnly || b[i] === 0 || PLANT(b[i])) b[i] = id; };
  const blob = (x, y, z, r, id, flat) => { for (let dy = -r; dy <= r; dy++) for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { if (dx * dx + dy * dy * (flat ? 2 : 1) + dz * dz > r * r + 1) continue; put(x + dx, y + dy, z + dz, id, true); } };
  // Bäume, Kakteen, Felsen, Pflanzen
  for (let z = 0; z < CS; z++) {
    for (let x = 0; x < CS; x++) {
    const ci = x + z * CS, h = hm[ci], biome = bm[ci], g = b[idx(x, h, z)], wx = cx * CS + x, wz = cz * CS + z;
    if (h <= SEA || h + 14 >= CH) continue;
    const r = hash3(wx, 0, wz, 901), r2 = hash3(wx, 1, wz, 902), grassy = g === 1 || g === 30 || g === 18 || (biome === 13 && g === 29);
    let tree = '';
    if (grassy) tree = biome === 13 ? (r < 0.022 ? 'spruce' : '') : biome === 14 ? '' : biome === 15 ? (r < 0.014 ? 'oak' : '') : biome === 1 ? (r < 0.014 ? 'oak' : '') : biome === 0 ? (r < 0.002 ? 'oak' : '') : biome === 9 ? (r < 0.009 ? 'oak' : '') : biome === 7 ? (r < 0.003 ? 'acacia' : '') : biome === 5 ? (r < 0.016 ? 'spruce' : '') : biome === 4 ? (r < 0.0012 ? 'spruce' : '') : biome === 6 ? (r < 0.024 ? 'jungle' : '') : biome === 3 && h < 42 ? (r < 0.003 ? 'spruce' : '') : '';
    if (g === 4 && (biome === 2 || biome === 8) && r < (biome === 2 ? 0.005 : 0.0025)) tree = 'cactus';
    if (!tree && (biome === 4 || biome === 5 || biome === 3) && r > 0.9984) tree = 'rock';
    const base = h + 1;
    if (tree === 'oak') { const th = 4 + Math.floor(r2 * 2); for (let y = 1; y <= th; y++) put(x, h + y, z, 6); for (let dy = th - 1; dy <= th + 1; dy++) { const rad = dy === th + 1 ? 1 : 2; for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) if (!(Math.abs(dx) === 2 && Math.abs(dz) === 2)) put(x + dx, h + dy, z + dz, 7, true); } }
    else if (tree === 'spruce') { const th = 5 + Math.floor(r2 * 3); for (let y = 1; y <= th; y++) put(x, h + y, z, 25); for (let ly = 2; ly <= th + 1; ly++) { const rad = ly >= th + 1 ? 0 : ((th - ly) % 2 === 0 ? 1 : 2); for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) if (!(rad === 2 && Math.abs(dx) === 2 && Math.abs(dz) === 2)) put(x + dx, h + ly, z + dz, 24, true); } }
    else if (tree === 'jungle') { const th = 8 + Math.floor(r2 * 5); for (let y = 1; y <= th; y++) put(x, h + y, z, 6); for (let ly = th - 2; ly <= th + 1; ly++) { const rad = ly >= th + 1 ? 1 : ly === th ? 3 : 2; for (let dz = -rad; dz <= rad; dz++) for (let dx = -rad; dx <= rad; dx++) if (Math.abs(dx) + Math.abs(dz) <= rad + 1) put(x + dx, h + ly, z + dz, 7, true); } }
    else if (tree === 'acacia') { const th = 4 + Math.floor(r2 * 2); for (let y = 1; y <= th; y++) put(x, h + y, z, 6); for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) { if (Math.abs(dx) + Math.abs(dz) <= 3) put(x + dx, h + th + 1, z + dz, 7, true); if (Math.abs(dx) + Math.abs(dz) <= 1) put(x + dx, h + th + 2, z + dz, 7, true); } }
    else if (tree === 'cactus') { const ch2 = 1 + Math.floor(r2 * 3); for (let y = 1; y <= ch2; y++) put(x, h + y, z, 23); }
    else if (tree === 'rock') blob(x, base, z, 1 + Math.floor(r2 * 1.9), 11, true);
    else if (grassy && g !== 18 && b[idx(x, base, z)] === 0) {
      const pr = biome === 0 ? 0.1 : biome === 1 ? 0.06 : biome === 6 ? 0.2 : biome === 7 ? 0.12 : biome === 9 ? 0.08 : biome === 5 ? 0.05 : 0;
      if (r < pr) b[idx(x, base, z)] = 26;
      else if (biome === 0 && r > 0.955) b[idx(x, base, z)] = r2 < 0.5 ? 27 : 28;
      else if ((biome === 1 || biome === 9) && r > 0.985) b[idx(x, base, z)] = r2 < 0.5 ? 27 : 28;
    }
    }
    yield;
  }
  // Eine Hütte pro zufällig versetzter 6x6-Chunk-Region verhindert Chunk-Raster.
  const regionX = Math.floor(cx / 6), regionZ = Math.floor(cz / 6);
  const candidateX = regionX * 6 + Math.floor(hash3(regionX, 5, regionZ, 4242) * 6);
  const candidateZ = regionZ * 6 + Math.floor(hash3(regionX, 6, regionZ, 4242) * 6);
  if (cx === candidateX && cz === candidateZ) {
    const bx = 2 + Math.floor(hash3(cx, 7, cz, 4242) * 7), bz = 2 + Math.floor(hash3(cx, 8, cz, 4242) * 7);
    const base = hm[(bx + 3) + (bz + 3) * CS], bio = bm[(bx + 3) + (bz + 3) * CS];
    if (base > SEA + 1 && base < CH - 12 && bio !== 3 && bio < 10) {
      for (let dz = 0; dz < 7; dz++) for (let dx = 0; dx < 7; dx++) {
        for (let y = 0; y <= 6; y++) b[idx(bx + dx, base + y, bz + dz)] = 0;
        for (let y = base - 2; y < base; y++) b[idx(bx + dx, y, bz + dz)] = 11;
        b[idx(bx + dx, base, bz + dz)] = 8;
        const edge = dx === 0 || dz === 0 || dx === 6 || dz === 6;
        for (let y = 1; y <= 3; y++) {
          if (!edge) continue;
          let id = 8;
          if (y === 2 && ((dx === 3 && (dz === 0 || dz === 6)) || (dz === 3 && (dx === 0 || dx === 6)))) id = 12;
          if (dz === 0 && dx === 2 && y <= 2) id = 0;
          b[idx(bx + dx, base + y, bz + dz)] = id;
        }
        b[idx(bx + dx, base + 4, bz + dz)] = 8;
      }
      b[idx(bx + 5, base + 1, bz + 5)] = 14; b[idx(bx + 1, base + 1, bz + 5)] = 16;
      b[idx(bx + 5, base + 1, bz + 1)] = 31;
      ch.cabin = { x: cx * 16 + bx + 3, z: cz * 16 + bz + 3 };
    }
  }
  // Seedbasierte POIs: detailreiche Wachtürme, Waldlager, Steinkreise und Schatzkammern.
  const srX = Math.floor(cx / 10), srZ = Math.floor(cz / 10);
  const scX = srX * 10 + Math.floor(hash3(srX, 31, srZ, 8181) * 10);
  const scZ = srZ * 10 + Math.floor(hash3(srX, 32, srZ, 8181) * 10);
  if (cx === scX && cz === scZ && !ch.cabin) {
    const sx = 4 + Math.floor(hash3(cx, 33, cz, 8181) * 6), sz = 4 + Math.floor(hash3(cx, 34, cz, 8181) * 6);
    const ground = hm[sx + sz * CS], bio = bm[sx + sz * CS], kind = Math.floor(hash3(cx, 35, cz, 8181) * 4);
    if (ground > SEA + 1 && ground < CH - 16 && bio !== 3 && bio !== 10 && bio !== 12) {
      const plank = 8, log = bio === 5 ? 25 : 6, stone = 11;
      if (kind === 0) {
        // Wachturm mit steinernem Sockel, vier Stützen, umlaufendem Wehrgang und gestuftem Dach.
        for (let dz=-3; dz<=3; dz++) for (let dx=-3; dx<=3; dx++) {
          const edge = Math.abs(dx)===3 || Math.abs(dz)===3;
          if (edge) put(sx+dx,ground+1,sz+dz,stone);
          if (dx===0 || dz===0) put(sx+dx,ground+1,sz+dz,plank);
        }
        for (const [dx,dz] of [[-2,-2],[2,-2],[-2,2],[2,2]]) {
          for(let y=2;y<=9;y++) put(sx+dx,ground+y,sz+dz,log);
          for(let y=3;y<=8;y+=2) put(sx+dx+(dx<0?1:-1),ground+y,sz+dz,plank);
        }
        for(let dz=-3;dz<=3;dz++) for(let dx=-3;dx<=3;dx++) {
          if(Math.abs(dx)===3||Math.abs(dz)===3) {
            put(sx+dx,ground+7,sz+dz,plank);
            if((dx+dz)%2===0) put(sx+dx,ground+8,sz+dz,log);
          }
          put(sx+dx,ground+10,sz+dz,plank);
        }
        // Dachüberstände in drei Stufen für eine erkennbare Silhouette.
        for(let layer=0;layer<3;layer++) {
          const rad=3-layer;
          for(let dz=-rad;dz<=rad;dz++) for(let dx=-rad;dx<=rad;dx++)
            put(sx+dx,ground+13+layer,sz+dz,layer===2?log:plank);
        }
        put(sx,ground+11,sz,31);
        for(const [dx,dz] of [[-1,0],[1,0],[0,-1],[0,1]]) put(sx+dx,ground+11,sz+dz,log);
      } else if (kind === 1) {
        // Verlassenes Waldlager: niedrige Zeltreihen, Vorratskisten, Holzstapel und Feuerstelle.
        for(let dz=-3;dz<=3;dz++) for(let dx=-3;dx<=3;dx++) {
          if(Math.abs(dx)===3||Math.abs(dz)===3) put(sx+dx,ground+1,sz+dz,plank);
        }
        for(let i=-2;i<=2;i++) {
          put(sx+i,ground+1,sz-2,log);
          put(sx+i,ground+2,sz-2,plank);
          put(sx+i,ground+1,sz+2,log);
        }
        // Zwei gestufte Zeltkörper aus Brettern und Holz.
        for(let dz=-1;dz<=1;dz++) for(let dx=-2;dx<=2;dx++) {
          put(sx+dx,ground+1+Math.max(0,1-Math.abs(dz)),sz+dz,plank);
          if(Math.abs(dx)===2) put(sx+dx,ground+2,sz+dz,log);
        }
        put(sx-2,ground+1,sz-1,31); put(sx+2,ground+1,sz+1,31);
        // Steinring und Holzscheite markieren die Feuerstelle (ohne gefährliche Explosionsblöcke).
        for(let i=0;i<8;i++){const a=i*Math.PI/4;put(sx+Math.round(Math.cos(a)),ground+1,sz+Math.round(Math.sin(a)),stone);}
        put(sx,ground+1,sz,log); put(sx,ground+2,sz,7);
        for(let i=0;i<4;i++) put(sx-2+i,ground+1,sz+3,log);
      } else if (kind === 2) {
        // Alter Steinkreis mit gebrochenen Pfeilern, Stufen und Moosbewuchs.
        for(let ring=2;ring<=4;ring++) for(let i=0;i<24;i++) {
          const a=i*Math.PI/12, px=sx+Math.round(Math.cos(a)*ring), pz=sz+Math.round(Math.sin(a)*ring);
          if(hash3(cx+i,ring,cz,9191)>.16) put(px,ground+1, pz,hash3(i,ring,cx,9292)>.55?stone:3);
          if(ring===4 && i%4===0) {
            const h=2+Math.floor(hash3(i,cx,cz,9393)*3);
            for(let y=2;y<=h;y++) put(px,ground+y,pz,stone);
            if(i%8===0) put(px,ground+h+1,pz,7);
          }
        }
        for(let i=-2;i<=2;i++) { put(sx+i,ground+1,sz,3); if(i%2===0) put(sx+i,ground+2,sz,7); }
        for(let i=0;i<8;i++){const a=i*Math.PI/4;const px=sx+Math.round(Math.cos(a)*2),pz=sz+Math.round(Math.sin(a)*2);put(px,ground+2,pz,7);}
      } else {
        // Kleine versunkene Schatzkammer mit steinernen Wänden und moosigen Deckenrändern.
        const floorY=Math.max(2,ground-3);
        for(let dz=-3;dz<=3;dz++) for(let dx=-3;dx<=3;dx++) {
          put(sx+dx,floorY,sz+dz,stone);
          if(Math.abs(dx)===3||Math.abs(dz)===3) for(let y=1;y<=4;y++) put(sx+dx,floorY+y,sz+dz,y===4?7:3);
          if(Math.abs(dx)<=2&&Math.abs(dz)<=2) put(sx+dx,floorY+4,sz+dz,3);
        }
        for(let dx=-1;dx<=1;dx++) { put(sx+dx,floorY+1,sz-3,log); put(sx+dx,floorY+1,sz+3,log); }
        put(sx,floorY+1,sz,31); put(sx-1,floorY+1,sz,31);
        put(sx+2,floorY+1,sz+2,7); put(sx-2,floorY+1,sz-2,7);
      }
    }
  }
  const ed = allEdits.get(editKey(cx, cz));
  if (ed) for (const k in ed) b[+k] = ed[k];
  chunks.set(ck(cx, cz), ch);
  return ch;
}

// Synchronous compatibility path for spawn/setup and explicit world edits.
var chunkGenQueue = [], chunkGenPending = new Map(), chunkJobSerial = 0;
function queueChunk(cx, cz) {
  const key = ck(cx, cz);
  if (getChunk(cx, cz)) return;
  const pending = chunkGenPending.get(key);
  if (pending && pending.seed === SEED) return;
  if (pending) chunkGenPending.delete(key);
  const job = { key, cx, cz, seed: SEED, order: chunkJobSerial++, it: genChunkSteps(cx, cz) };
  chunkGenPending.set(key, job); chunkGenQueue.push(job);
}
function genChunk(cx, cz) {
  const existing = getChunk(cx, cz); if (existing) return existing;
  const key = ck(cx, cz); let job = chunkGenPending.get(key);
  if (job && job.seed !== SEED) { chunkGenPending.delete(key); job = null; }
  if (!job) { job = { key, cx, cz, seed: SEED, it: genChunkSteps(cx, cz) }; chunkGenPending.set(key, job); }
  while (chunkGenPending.get(key) === job) {
    const result = job.it.next();
    if (result.done) { chunkGenPending.delete(key); return result.value; }
  }
  return getChunk(cx, cz);
}
function chunkDistance2(cx, cz, pcx, pcz) {
  const dx = cx - pcx, dz = cz - pcz;
  return dx * dx + dz * dz;
}
function processChunkQueue(budgetMs, pcx, pcz) {
  const started = performance.now(); let steps = 0;
  const byDistance = (a, b) =>
    chunkDistance2(a.cx, a.cz, pcx, pcz) - chunkDistance2(b.cx, b.cz, pcx, pcz) ||
    a.order - b.order;
  chunkGenQueue.sort(byDistance);
  while (chunkGenQueue.length && steps < 384 && (steps === 0 || performance.now() - started < budgetMs)) {
    const job = chunkGenQueue.shift();
    if (chunkGenPending.get(job.key) !== job) continue;
    if (job.seed !== SEED) { chunkGenPending.delete(job.key); continue; }
    const result = job.it.next(); steps++;
    if (result.done) chunkGenPending.delete(job.key);
    else {
      chunkGenQueue.push(job);
      // Finish the nearest chunk first instead of round-robining 12–16 chunks.
      chunkGenQueue.sort(byDistance);
    }
  }
}
function resetChunkJobs() {
  chunkGenQueue.length = 0; chunkGenPending.clear();
  chunkMeshQueue.length = 0; chunkMeshPending.clear();
}

function setBlock(x, y, z, id, record = true) {
  if (y < 0 || y >= CH) return;
  const cx = x >> 4, cz = z >> 4, c = getChunk(cx, cz);
  if (!c) return;
  const i = idx(x & 15, y, z & 15);
  if (c.b[i] === id) return;
  c.b[i] = id;
  c.revision = (c.revision || 0) + 1;
  if (typeof mapMem !== 'undefined') mapMem.delete(ck(cx, cz));
  if (record) {
    const k = editKey(cx, cz);
    let e = allEdits.get(k);
    if (!e) allEdits.set(k, (e = {}));
    e[i] = id;
    dirtyEditKeys.add(k);
  }
  c.dirty = true;
  const lx = x & 15, lz = z & 15;
  if (lx === 0) markDirty(cx - 1, cz); if (lx === 15) markDirty(cx + 1, cz);
  if (lz === 0) markDirty(cx, cz - 1); if (lz === 15) markDirty(cx, cz + 1);
}
function markDirty(cx, cz) { const c = getChunk(cx, cz); if (c) { c.dirty = true; c.revision = (c.revision || 0) + 1; } }

// ---------- Meshing ----------
const FACES = [
  { d: [1, 0, 0], v: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], s: 0.82 },
  { d: [-1, 0, 0], v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.82 },
  { d: [0, 1, 0], v: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], s: 1 },
  { d: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.5 },
  { d: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.68 },
  { d: [0, 0, -1], v: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], s: 0.68 },
];
const AOV = [0.46, 0.66, 0.84, 1], ONE3 = [1, 1, 1];
//            Ebene Wald Wüste Gebirge Tundra Taiga Dschungel Savanne Mesa Sumpf Ozean Strand Fluss
const GTINT = [[1, 1, 1], [0.82, 0.98, 0.78], [1, 1, 1], [0.86, 1, 0.9], [0.8, 0.95, 0.95], [0.66, 0.9, 0.86], [0.62, 1.05, 0.5], [1.05, 1, 0.8], [1, 1, 0.8], [0.58, 0.72, 0.42], [1, 1, 1], [1, 1, 1], [1, 1, 1], [0.72, 0.9, 1.2], [1.18, 0.58, 0.34], [0.68, 1.12, 0.78]];
const WTINT = [[1, 1, 1], [1, 1, 1], [1, 1, 1], [0.9, 1, 1], [0.75, 0.88, 1], [0.8, 0.95, 1], [0.7, 1, 0.9], [1, 1, 1], [1, 1, 0.9], [0.55, 0.78, 0.6], [0.9, 1, 1.1], [1, 1, 1], [0.9, 1, 1.1], [0.78, 0.9, 1.12], [1.05, 0.72, 0.56], [0.72, 1.08, 0.82]];
const WUV = [0.5 / 16, 0.5 / 16];
function faceUV(F, v, tile) {
  const ax = F.d[0] ? 0 : F.d[1] ? 1 : 2;
  let u, w;
  if (ax === 1) { u = v[0]; w = v[2]; } else { u = ax === 0 ? v[2] : v[0]; w = 1 - v[1]; }
  const inset = 0.5 / TS; return [((tile % 16) + inset + u * (1 - 2 * inset)) / 16, (Math.floor(tile / 16) + inset + w * (1 - 2 * inset)) / 16];
}
function faceVisible(b, nb, face) {
  if (WATER(b)) {
    if (face === 3) return false;
    if (nb === 0 || PLANT(nb)) return true;
    if (WATER(nb)) return face !== 2 && WATER_HEIGHT(b) > WATER_HEIGHT(nb) + 0.001;
    return false;
  }
  if (nb === 0 || PLANT(nb)) return true;
  // Blätter nicht als vollständig opake Nachbarfläche wegcullen.
  if (b === 7 || nb === 7) return b !== 7 || nb !== 7;
  if (WATER(nb)) return true;
  if (nb === 12) return b !== 12;
  return false;
}
function* buildMeshSteps(ch) {
  const op = [], wt = [];
  const ox = ch.cx * CS, oz = ch.cz * CS, b = ch.b;
  const solidAt = (x, y, z) => {
    if (y < 0) return true; if (y >= CH) return false;
    const id = x >= 0 && x < CS && z >= 0 && z < CS ? b[idx(x, y, z)] : getB(ox + x, y, oz + z, 0);
    return id !== 0 && !WATER(id) && id !== 12 && !PLANT(id);
  };
  const ao4 = [0, 0, 0, 0], p = [0, 0, 0];
  for (let y = 0; y < CH; y++) {
    for (let z = 0; z < CS; z++) {
      for (let x = 0; x < CS; x++) {
    const id = b[idx(x, y, z)];
    if (id === 0) continue;
    const isWater = WATER(id), out = isWater ? wt : op;
    const jit = 0.94 + 0.12 * hash3(ox + x, y, oz + z, 3);
    const cave = y < ch.hm[x + z * CS] - 3 ? 0.55 : 1;
    const bio = ch.bm[x + z * CS], tn = isWater ? WTINT[bio] : id === 7 || id === 26 ? GTINT[bio] : null;
    const waterH = isWater ? WATER_HEIGHT(id) : 1;
    if (PLANT(id)) {
      const tl = tileFor(id, 2), u0 = ((tl % 16) + 0.001) / 16, u1 = ((tl % 16) + 0.999) / 16, v0 = (Math.floor(tl / 16) + 0.001) / 16, v1 = (Math.floor(tl / 16) + 0.999) / 16, kk = 0.95 * jit * cave, T3 = tn || [1, 1, 1];
      for (const [ax0, az0, ax1, az1] of [[0, 0, 1, 1], [1, 0, 0, 1]]) {
        const V = [[ax0, 0, az0, u0, v1], [ax1, 0, az1, u1, v1], [ax1, 1, az1, u1, v0], [ax0, 1, az0, u0, v0]];
        for (const q of [0, 1, 2, 0, 2, 3]) { const v = V[q]; op.push(ox + x + v[0], y + v[1], oz + z + v[2], v[3], v[4], -kk * T3[0], kk * T3[1], kk * T3[2]); }
      }
      continue;
    }
    for (let f = 0; f < 6; f++) {
      const F = FACES[f], n = F.d, nx = x + n[0], ny = y + n[1], nz = z + n[2];
      let nb;
      if (nx >= 0 && nx < CS && nz >= 0 && nz < CS && ny >= 0 && ny < CH) nb = b[idx(nx, ny, nz)];
      else nb = getB(ox + nx, ny, oz + nz, 0);
      if (!faceVisible(id, nb, f)) continue;
      const tile = tileFor(id, f), ax = n[0] ? 0 : n[1] ? 1 : 2, ta = (ax + 1) % 3, tb = (ax + 2) % 3;
      const neighborWater = WATER(nb), sideBase = neighborWater ? WATER_HEIGHT(nb) : 0;
      const vs = F.v, vert = [];
      for (let q = 0; q < 4; q++) {
        const v = vs[q];
        let ao = 3;
        if (!isWater) {
          const sa = v[ta] ? 1 : -1, sb = v[tb] ? 1 : -1;
          p[0] = nx; p[1] = ny; p[2] = nz;
          const bx = [nx, ny, nz];
          const c1 = bx.slice(); c1[ta] += sa; const c2 = bx.slice(); c2[tb] += sb; const c3 = c1.slice(); c3[tb] += sb;
          const s1 = solidAt(c1[0], c1[1], c1[2]), s2 = solidAt(c2[0], c2[1], c2[2]), s3 = solidAt(c3[0], c3[1], c3[2]);
          ao = s1 && s2 ? 0 : 3 - (s1 + s2 + s3);
        }
        ao4[q] = ao;
        const k = F.s * jit * cave * AOV[ao], uv = faceUV(F, v, tile);
        const T3 = tn || (id === 1 && f === 2 ? GTINT[bio] : null) || ONE3;
        let vertexY = y + v[1], tintG = k * T3[1];
        if (isWater) {
          if (f === 2) vertexY = y + waterH;
          else if (f !== 3) vertexY = y + (v[1] ? waterH : sideBase);
          if (v[1]) tintG = -tintG; // Oberkante für kleine, animierte Wasserwellen markieren.
        }
        vert.push([ox + x + v[0], vertexY, oz + z + v[2], uv[0], uv[1], k * T3[0], tintG, k * T3[2]]);
      }
      const tri = ao4[0] + ao4[2] < ao4[1] + ao4[3] ? [1, 2, 3, 1, 3, 0] : [0, 1, 2, 0, 2, 3];
      for (const q of tri) { const v = vert[q]; for (let i = 0; i < 8; i++) out.push(v[i]); }
    }
      }
    }
    yield;
  }
  return { op: new Float32Array(op), wt: new Float32Array(wt) };
}
function buildMesh(ch) {
  const task = buildMeshSteps(ch); let result;
  do { result = task.next(); } while (!result.done);
  return result.value;
}

// ---------- WebGL ----------
const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
function sh(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
const prog = gl.createProgram();
gl.attachShader(prog, sh(gl.VERTEX_SHADER, `precision mediump float;attribute vec3 p;attribute vec2 t;attribute vec3 c;uniform mat4 m;uniform vec3 cam;uniform float time;varying vec3 vc;varying vec2 vt;varying float vd;varying vec3 vpos;varying float vWaterTop;
float windHash(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
void main(){
 vec3 wp=p;
 float isPlant=step(c.r, -0.00001);
 if(isPlant>0.5){
   vec2 cell=floor(p.xz);
   float phase=windHash(cell)*6.2831853;
   float strength=0.55+windHash(cell+vec2(19.7,43.1))*0.75;
   float gust=sin(time*0.73+phase+sin(time*0.19+phase*1.7)*0.8);
   float flutter=sin(time*1.91+phase*2.3+p.y*2.1)*0.16;
   float height=clamp(fract(p.y),0.0,1.0);
   float bend=(0.075*gust+flutter*0.025)*strength*height;
   wp.x+=bend;
   wp.z+=(cos(time*0.51+phase*1.3)*0.045*strength+flutter*0.018)*height;
 }
 float isWaterTop=step(c.g,-0.00001);
 if(isWaterTop>0.5){
   float wave1=sin(wp.x*1.37+wp.z*0.83+time*0.82);
   float wave2=cos(wp.z*1.61-wp.x*0.51-time*0.66);
   wp.y+=(wave1+wave2)*0.012;
 }
 gl_Position=m*vec4(wp,1.);vc=vec3(abs(c.r),abs(c.g),c.b);vt=t;vd=length(wp-cam);vpos=mod(wp,64.0);vWaterTop=isWaterTop;
}`));
gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, `precision mediump float;varying vec3 vc;varying vec2 vt;varying float vd;varying vec3 vpos;varying float vWaterTop;uniform sampler2D tex;uniform vec3 fog;uniform float fn,ff,light,alpha,waterPass,time;
float hash31(vec3 p){vec3 q=fract(p*0.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float filmic(float x){return (x*(2.15*x+0.035))/(x*(2.05*x+0.58)+0.16);}
void main(){
 vec2 uv=vt;
 float waveA=sin(vpos.x*1.34+vpos.z*0.72+time*0.82);
 float waveB=cos(vpos.z*1.72-vpos.x*0.48-time*0.63);
 if(waterPass>0.5) uv+=vec2(waveA+waveB,waveB-waveA)*0.00072;
 vec4 tc=texture2D(tex,uv); if(tc.a<0.5)discard;
 vec3 col=tc.rgb*vc*light;
 float macro=hash31(floor(vpos*0.72)+vec3(17.0,31.0,11.0))-0.5;
 float medium=hash31(floor(vpos*3.4)+vec3(7.0,19.0,29.0))-0.5;
 float grain=hash31(floor(vpos*22.0)+vec3(3.0,7.0,19.0))-0.5;
 col*=1.0+macro*0.085+medium*0.042+grain*0.028;
 float day=clamp((light-0.3)/0.7,0.0,1.0);
 vec3 coolNight=vec3(0.76,0.84,1.10), warmDay=vec3(1.055,1.025,0.965);
 col*=mix(coolNight,warmDay,day);
 float shadowLift=0.025*(1.0-day);
 col+=vec3(shadowLift*0.58,shadowLift*0.72,shadowLift);
 if(waterPass>0.5){
   float crest=pow(max(0.0,0.5+0.5*sin(vpos.x*2.5+vpos.z*1.9+time*1.25+waveA*0.6)),8.0);
   float shimmer=0.5+0.5*sin(vpos.x*0.72-vpos.z*1.12+time*0.48);
   float crossWave=sin(vpos.x*0.64+vpos.z*0.91+time*0.34)*cos(vpos.z*0.58-vpos.x*0.77-time*0.27);
   float topMask=smoothstep(0.15,0.9,vWaterTop);
   float sparkle=pow(max(0.0,0.5+0.5*sin(vpos.x*3.1-vpos.z*2.4+time*0.9)),12.0)*topMask;
   vec3 reflection=mix(vec3(0.22,0.43,0.60),vec3(0.70,0.86,0.96),day);
   col=mix(col,reflection,0.24+shimmer*0.16);
   col+=vec3(0.20,0.37,0.50)*crest*(0.12+0.17*day)*topMask;
   col+=vec3(0.24,0.43,0.56)*max(0.0,crossWave)*0.06*topMask;
   col+=vec3(0.52,0.70,0.82)*sparkle*0.13;
 }
 col=pow(max(col,vec3(0.0)),vec3(0.97));
 float lum=dot(col,vec3(0.299,0.587,0.114));
 col=mix(vec3(lum),col,1.14);
 col=vec3(filmic(col.r),filmic(col.g),filmic(col.b));
 col=clamp(col,0.0,1.0);
 float f=clamp((vd-fn)/(max(0.001,ff-fn)),0.0,1.0); f=f*f*(3.0-2.0*f);
 f=clamp(f+max(0.0,f-0.58)*0.18,0.0,1.0);
 gl_FragColor=vec4(mix(col,fog,f),alpha*tc.a);
}`));
gl.linkProgram(prog);
if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
gl.useProgram(prog);
const A = { p: gl.getAttribLocation(prog, 'p'), t: gl.getAttribLocation(prog, 't'), c: gl.getAttribLocation(prog, 'c') };
const U = {}; for (const n of ['m', 'cam', 'fog', 'fn', 'ff', 'light', 'alpha', 'tex', 'waterPass', 'time']) U[n] = gl.getUniformLocation(prog, n);
gl.enableVertexAttribArray(A.p); gl.enableVertexAttribArray(A.t); gl.enableVertexAttribArray(A.c);
gl.enable(gl.DEPTH_TEST);
const atlasTex = gl.createTexture();
gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, atlasTex);
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
gl.uniform1i(U.tex, 0);

function persp(f, a, n, fa) { const t = 1 / Math.tan(f / 2), nf = 1 / (n - fa); return [t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (fa + n) * nf, -1, 0, 0, 2 * fa * n * nf, 0]; }
function lookAt(e, c) {
  let zx = e[0] - c[0], zy = e[1] - c[1], zz = e[2] - c[2], l = Math.hypot(zx, zy, zz); zx /= l; zy /= l; zz /= l;
  let xx = zz, xy = 0, xz = -zx; l = Math.hypot(xx, xz) || 1; xx /= l; xz /= l;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  return [xx, yx, zx, 0, xy, yy, zy, 0, xz, yz, zz, 0, -(xx * e[0] + xy * e[1] + xz * e[2]), -(yx * e[0] + yy * e[1] + yz * e[2]), -(zx * e[0] + zy * e[1] + zz * e[2]), 1];
}
function mul(a, b) { const o = new Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; }

function upload(arr) {
  if (!arr.length) return null;
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
  return { buf, n: arr.length / 8 };
}
function freeMesh(ch) { if (!ch.mesh) return; for (const k of ['op', 'wt']) if (ch.mesh[k]) gl.deleteBuffer(ch.mesh[k].buf); ch.mesh = null; }
var chunkMeshQueue = [], chunkMeshPending = new Map();
function meshChunk(ch) {
  if (!ch || (ch.mesh && !ch.dirty)) return;
  const key = ck(ch.cx, ch.cz);
  if (chunkMeshPending.has(key) || chunkMeshPending.size >= 12) return;
  const job = { key, ch, revision: ch.revision || 0, order: chunkJobSerial++, it: buildMeshSteps(ch) };
  chunkMeshPending.set(key, job); chunkMeshQueue.push(job);
}
function processMeshQueue(budgetMs, pcx, pcz) {
  const started = performance.now(); let steps = 0;
  const byDistance = (a, b) =>
    chunkDistance2(a.ch.cx, a.ch.cz, pcx, pcz) - chunkDistance2(b.ch.cx, b.ch.cz, pcx, pcz) ||
    a.order - b.order;
  chunkMeshQueue.sort(byDistance);
  while (chunkMeshQueue.length && steps < 128 && (steps === 0 || performance.now() - started < budgetMs)) {
    const job = chunkMeshQueue.shift();
    if (chunkMeshPending.get(job.key) !== job) continue;
    if (getChunk(job.ch.cx, job.ch.cz) !== job.ch) { chunkMeshPending.delete(job.key); continue; }
    const result = job.it.next(); steps++;
    if (!result.done) {
      chunkMeshQueue.push(job);
      chunkMeshQueue.sort(byDistance);
      continue;
    }
    chunkMeshPending.delete(job.key);
    if (getChunk(job.ch.cx, job.ch.cz) !== job.ch) continue;
    if ((job.ch.revision || 0) !== job.revision) { job.ch.dirty = true; continue; }
    freeMesh(job.ch);
    job.ch.mesh = { op: upload(result.value.op), wt: upload(result.value.wt) };
    job.ch.dirty = false;
  }
}
function attribs() {
  gl.vertexAttribPointer(A.p, 3, gl.FLOAT, false, 32, 0);
  gl.vertexAttribPointer(A.t, 2, gl.FLOAT, false, 32, 12);
  gl.vertexAttribPointer(A.c, 3, gl.FLOAT, false, 32, 20);
}
function drawBuf(o, mode) { gl.bindBuffer(gl.ARRAY_BUFFER, o.buf); attribs(); gl.drawArrays(mode || gl.TRIANGLES, 0, o.n); }
const dynBuf = gl.createBuffer();
function drawDyn(arr, mode) {
  if (!arr.length) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.DYNAMIC_DRAW);
  attribs();
  gl.drawArrays(mode || gl.TRIANGLES, 0, arr.length / 8);
}
// tile: Zahl oder Array mit 6 Kacheln (pro Fläche)
function pushBox(a, x0, y0, z0, x1, y1, z1, c, tile) {
  for (let f = 0; f < 6; f++) {
    const F = FACES[f], t = Array.isArray(tile) ? tile[f] : (tile || 0), k = F.s;
    for (const q of [0, 1, 2, 0, 2, 3]) {
      const v = F.v[q], uv = faceUV(F, v, t);
      a.push(v[0] ? x1 : x0, v[1] ? y1 : y0, v[2] ? z1 : z0, uv[0], uv[1], c[0] * k, c[1] * k, c[2] * k);
    }
  }
}
// gedrehte Box (lokale Koordinaten, +z = vorn), yaw um die Y-Achse
function pushBoxR(a, ox, oy, oz, yaw, x0, y0, z0, x1, y1, z1, c, tile) {
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  for (let f = 0; f < 6; f++) {
    const F = FACES[f], t = Array.isArray(tile) ? tile[f] : (tile || 0), k = F.s;
    for (const q of [0, 1, 2, 0, 2, 3]) {
      const v = F.v[q], uv = faceUV(F, v, t), lx = v[0] ? x1 : x0, lz = v[2] ? z1 : z0;
      a.push(ox + lx * cs + lz * sn, oy + (v[1] ? y1 : y0), oz - lx * sn + lz * cs, uv[0], uv[1], c[0] * k, c[1] * k, c[2] * k);
    }
  }
}
// flache Fläche mit voller Kachel (für Items, ohne Seitenkanten)
function pushPlane(a, cx, cy, cz, ux, uy, uz, vx, vy, vz, tile, c) {
  const u0 = ((tile % 16) + 0.001) / 16, u1 = ((tile % 16) + 0.999) / 16, v0 = (Math.floor(tile / 16) + 0.001) / 16, v1 = (Math.floor(tile / 16) + 0.999) / 16;
  const V = [[-1, -1, u0, v1], [1, -1, u1, v1], [1, 1, u1, v0], [-1, 1, u0, v0]];
  for (const q of [0, 1, 2, 0, 2, 3]) { const p = V[q]; a.push(cx + ux * p[0] + vx * p[1], cy + uy * p[0] + vy * p[1], cz + uz * p[0] + vz * p[1], p[2], p[3], c[0], c[1], c[2]); }
}
function pushWire(a, x0, y0, z0, x1, y1, z1, c) {
  const P = (i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0];
  for (const [i, j] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) a.push(...P(i), WUV[0], WUV[1], ...c, ...P(j), WUV[0], WUV[1], ...c);
}

// ---------- Streaming ----------
// var ist hier absichtlich funktions-/global-hoisted: Der Streaming-Loop darf
// bei frühem requestAnimationFrame-Aufruf niemals in einer let-TDZ landen.
var spiral = [], spiralR = -1;
function buildSpiral(R) { spiral = []; for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (dx * dx + dz * dz <= R * R + 1) spiral.push([dx, dz, dx * dx + dz * dz]); spiral.sort((a, b) => a[2] - b[2]); spiralR = R; }
// var verhindert TDZ, falls der erste Streaming-Tick früh ausgelöst wird.
var lastUnload = 0;
function streamChunks(px, pz, rd, budgetMs) {
  if (spiralR !== rd + 1) buildSpiral(rd + 1);
  const pcx = Math.floor(px / CS), pcz = Math.floor(pz / CS);
  const mobile = (typeof TOUCH_DEVICE !== 'undefined' && TOUCH_DEVICE) ||
    (typeof matchMedia === 'function' && matchMedia('(max-width:760px)').matches);
  const budget = Math.min(Math.max(1, Number(budgetMs) || 1), mobile ? 6.5 : 5.5);
  const requestedRadius = rd + 1;
  const keepD2 = requestedRadius * requestedRadius + 1;

  // Drop jobs that no longer belong to the player's current loading area.
  for (const [key, job] of chunkGenPending) {
    if (job.seed !== SEED || chunkDistance2(job.cx, job.cz, pcx, pcz) > keepD2) chunkGenPending.delete(key);
  }
  for (let i = chunkGenQueue.length - 1; i >= 0; i--) {
    const job = chunkGenQueue[i];
    if (chunkGenPending.get(job.key) !== job || job.seed !== SEED) chunkGenQueue.splice(i, 1);
  }
  for (const [key, job] of chunkMeshPending) {
    if (getChunk(job.ch.cx, job.ch.cz) !== job.ch ||
        chunkDistance2(job.ch.cx, job.ch.cz, pcx, pcz) > keepD2) {
      if (getChunk(job.ch.cx, job.ch.cz) === job.ch) job.ch.dirty = true;
      chunkMeshPending.delete(key);
    }
  }
  for (let i = chunkMeshQueue.length - 1; i >= 0; i--) {
    const job = chunkMeshQueue[i];
    if (chunkMeshPending.get(job.key) !== job || getChunk(job.ch.cx, job.ch.cz) !== job.ch) chunkMeshQueue.splice(i, 1);
  }

  // Queue the nearest missing chunks first; the processor re-prioritizes after each yield.
  for (const [dx, dz] of spiral) {
    if (chunkGenPending.size >= (mobile ? 16 : 12)) break;
    if (!getChunk(pcx + dx, pcz + dz)) queueChunk(pcx + dx, pcz + dz);
  }
  for (const [dx, dz, d2] of spiral) {
    if (d2 > rd * rd || chunkMeshPending.size >= 12) continue;
    const c = getChunk(pcx + dx, pcz + dz);
    if (c && (!c.mesh || c.dirty) &&
        getChunk(c.cx + 1, c.cz) && getChunk(c.cx - 1, c.cz) &&
        getChunk(c.cx, c.cz + 1) && getChunk(c.cx, c.cz - 1)) meshChunk(c);
  }

  processChunkQueue(budget * 0.68, pcx, pcz);
  processMeshQueue(budget * 0.32, pcx, pcz);

  const now = performance.now();
  if (now - lastUnload > 1000) {
    lastUnload = now;
    for (const [k, c] of chunks) {
      const d = Math.max(Math.abs(c.cx - pcx), Math.abs(c.cz - pcz));
      if (d > rd + 2) freeMesh(c);
      if (d > rd + 5) chunks.delete(k);
    }
  }
}
function remeshDirty(maxPerFrame = 1) {
  let done = 0;
  for (const c of chunks.values()) {
    if (!c.dirty || !getChunk(c.cx + 1, c.cz) || !getChunk(c.cx - 1, c.cz) || !getChunk(c.cx, c.cz + 1) || !getChunk(c.cx, c.cz - 1)) continue;
    meshChunk(c);
    if (++done >= maxPerFrame) break;
  }
}

// ---------- Raycast ----------
function raycast(ox, oy, oz, dx, dy, dz, maxD, solidOnly) {
  let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
  const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
  const tdx = dx ? Math.abs(1 / dx) : 1e30, tdy = dy ? Math.abs(1 / dy) : 1e30, tdz = dz ? Math.abs(1 / dz) : 1e30;
  let tx = dx ? ((sx > 0 ? x + 1 - ox : ox - x) * tdx) : 1e30, ty = dy ? ((sy > 0 ? y + 1 - oy : oy - y) * tdy) : 1e30, tz = dz ? ((sz > 0 ? z + 1 - oz : oz - z) * tdz) : 1e30;
  let nx = 0, ny = 0, nz = 0, t = 0;
  while (t <= maxD) {
    const b = getB(x, y, z, 0);
    if (solidOnly ? isSolid(b) : b !== 0 && !WATER(b)) return { x, y, z, nx, ny, nz, t, b };
    if (tx < ty && tx < tz) { x += sx; t = tx; tx += tdx; nx = -sx; ny = 0; nz = 0; }
    else if (ty < tz) { y += sy; t = ty; ty += tdy; nx = 0; ny = -sy; nz = 0; }
    else { z += sz; t = tz; tz += tdz; nx = 0; ny = 0; nz = -sz; }
  }
  return null;
}
