import type { SectionTheme } from '../../game/level/types';
import type { Rng } from '../../game/math';
import { VoxelGrid, hash3, jitter, mixc, noise3, shade, type Paint } from './VoxelGrid';

/**
 * Block-building kit for the jungle: palettes and small builders (grass, flowers, stones,
 * plants, trees, ruins) that stamp detailed voxel shapes into a VoxelGrid. All coordinates are
 * in voxel units of whatever grid they draw into.
 */

export const pickc = (rng: Rng, arr: number[]) => arr[Math.floor(rng.next() * arr.length)];

export interface GroundTint {
  grass: number[];
  grassDark: number;
  soil: number;
  soilDark: number;
  strata: number;
  stone: number[];
  root: number;
}

// Muted, earthy tints: easy on the eyes and clearly separated from the soft background layers.
export const GROUND: Record<SectionTheme, GroundTint> = {
  entrance: { grass: [0x86b35f, 0x8fba67, 0x7aa856, 0x99c272], grassDark: 0x628c49, soil: 0x977157, soilDark: 0x83624c, strata: 0xa47f63, stone: [0x9a958a, 0x8c877d, 0xa8a397], root: 0x6c4e3a },
  mushroom: { grass: [0x84b388, 0x8dbb90, 0x77a77c, 0x98c49a], grassDark: 0x5d8c62, soil: 0x936f62, soilDark: 0x7f5f54, strata: 0xa07d6f, stone: [0x968f98, 0x88828b, 0xa49ea6], root: 0x664a40 },
  ruins: { grass: [0x9ab567, 0xa2bc6f, 0x8ca95c, 0xaac47a], grassDark: 0x728d4c, soil: 0xb39b7c, soilDark: 0x9c8569, strata: 0xc0a988, stone: [0xc2b8a2, 0xb3a993, 0xcec5b0], root: 0x74593e },
  deep: { grass: [0x6f9e64, 0x78a66b, 0x63915a, 0x82af74], grassDark: 0x4e7a48, soil: 0x86664e, soilDark: 0x725643, strata: 0x937259, stone: [0x86908a, 0x78827c, 0x939c96], root: 0x5a4130 },
  canopy: { grass: [0x92bd66, 0x9ac46e, 0x84af5a, 0xa4cb7a], grassDark: 0x6c934a, soil: 0xa37c5a, soilDark: 0x8d6a4d, strata: 0xb08a66, stone: [0xa49f93, 0x969185, 0xb2ada1], root: 0x6e5038 },
};

export const LEAF = [0x5cbf48, 0x4fae42, 0x6ccb50, 0x45a04a, 0x78d458];
export const LEAF_DEEP = [0x3f9a46, 0x358a40, 0x4aa84e, 0x2f7f3c];
export const BARK = [0x7a5232, 0x6a4628, 0x8a5e3a];
export const WOOD = [0xc08048, 0xb07240, 0xcc8c52, 0xa86a3a];
export const FLOWERS = [0xff6fa8, 0xffa0c8, 0xffffff, 0xffd84d, 0xa98bff, 0xff7a4a, 0x7ac8ff];
export const MOSS = [0x86b35f, 0x8fba67, 0x7aa856, 0x99c272];

/** Ellipsoid whose surface is pushed in and out by noise (rocks, bushes, canopies, hills). */
export function blob(g: VoxelGrid, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, paint: Paint, opts: { noise?: number; seed?: number; sway?: number; minY?: number; scale?: number } = {}) {
  const amt = opts.noise ?? 0.25;
  const seed = opts.seed ?? 0;
  const sc = opts.scale ?? Math.max(2, Math.min(rx, ry, rz) * 0.7);
  const minY = opts.minY ?? -Infinity;
  const ex = 1 + amt;
  for (let x = Math.floor(cx - rx * ex); x <= Math.ceil(cx + rx * ex); x++)
    for (let y = Math.max(Math.ceil(minY), Math.floor(cy - ry * ex)); y <= Math.ceil(cy + ry * ex); y++)
      for (let z = Math.floor(cz - rz * ex); z <= Math.ceil(cz + rz * ex); z++) {
        const dx = (x - cx) / (rx + 0.35);
        const dy = (y - cy) / (ry + 0.35);
        const dz = (z - cz) / (rz + 0.35);
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > ex) continue;
        const n = (noise3(x, y, z, sc, seed) - 0.5) * 2 * amt;
        if (d <= 1 + n) {
          const c = typeof paint === 'number' ? paint : paint(x, y, z);
          if (c !== null && c >= 0) g.set(x, y, z, c, opts.sway ?? 0);
        }
      }
}

/** Foliage paint: leaf colours mottled by noise, lit from the top, darker underneath. */
export function leafPaint(cy: number, ry: number, colors: number[], seed = 0) {
  return (x: number, y: number, z: number) => {
    // Large, soft patches of two neighbouring greens (not per-block speckle), lit from above.
    const n = noise3(x, y, z, 5, seed);
    const c = mixc(colors[0], colors[1 % colors.length], Math.min(1, Math.max(0, (n - 0.3) * 2.5)));
    const k = 0.86 + 0.2 * Math.min(1, Math.max(0, (y - (cy - ry)) / (2 * ry)));
    return jitter(shade(c, k), x, y, z, 0.07, seed);
  };
}

/** Single grass blade or tuft, 1–3 blocks tall, swaying. */
export function blade(g: VoxelGrid, x: number, y: number, z: number, h: number, c: number) {
  for (let i = 0; i < h; i++) if (!g.has(x, y + i, z)) g.set(x, y + i, z, shade(c, 1 + i * 0.08), 0.15 + i * 0.25);
}

/** Tiny flower: stem, a cross of petals and a yellow heart. */
export function flower(g: VoxelGrid, x: number, y: number, z: number, h: number, petal: number, stem = 0x4a9a36) {
  for (let i = 0; i < h; i++) g.set(x, y + i, z, stem, 0.2 + (i / h) * 0.6);
  const t = y + h;
  g.set(x, t, z, petal === 0xffd84d ? 0xff8a3a : 0xffd84d, 0.8);
  g.set(x + 1, t, z, petal, 0.8);
  g.set(x - 1, t, z, petal, 0.8);
  g.set(x, t, z + 1, petal, 0.8);
  g.set(x, t, z - 1, petal, 0.8);
  g.set(x, t + 1, z, shade(petal, 1.08), 0.9);
  // A leaf on the stem
  if (h >= 2) g.set(x + 1, y + 1, z, shade(stem, 1.15), 0.4);
}

/** Small mushroom: pale stem and a spotted dome cap. */
export function shroom(g: VoxelGrid, x: number, y: number, z: number, s: number, cap: number) {
  const stemH = Math.max(1, Math.round(s * 1.2));
  for (let i = 0; i < stemH; i++) g.set(x, y + i, z, 0xf2e8d4);
  const r = Math.max(1, Math.round(s));
  for (let dx = -r; dx <= r; dx++)
    for (let dz = -r; dz <= r; dz++) {
      const d = Math.hypot(dx, dz) / (r + 0.4);
      if (d > 1) continue;
      const hgt = d < 0.5 && r > 1 ? 2 : 1;
      for (let k = 0; k < hgt; k++) g.set(x + dx, y + stemH + k, z + dz, hash3(x + dx, k, z + dz, 4) > 0.78 ? 0xfff6e8 : jitter(cap, x + dx, y, z + dz, 0.06));
    }
}

/** Stone: a small rounded cluster with mossy top. */
export function pebble(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, r: number, stones: number[], moss = 0) {
  const base = pickc(rng, stones);
  blob(g, x, y, z, r * 1.2, r * 0.8, r, (xx, yy, zz) => (moss && yy >= y + r * 0.4 && noise3(xx, yy, zz, 2, 3) > 0.45 ? jitter(moss, xx, yy, zz, 0.1) : jitter(base, xx, yy, zz, 0.1)), { noise: 0.2, seed: rng.int(0, 999) });
}

/** Fern: arching fronds with leaflets, radiating from a point. */
export function fern(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, s: number, colors = LEAF) {
  const n = 5 + rng.int(0, 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.next() * 0.5;
    const len = s * rng.range(0.8, 1.15);
    const c = pickc(rng, colors);
    const steps = Math.ceil(len * 1.5);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const px = x + Math.cos(a) * len * t;
      const pz = z + Math.sin(a) * len * t * 0.7;
      const py = y + Math.sin(t * Math.PI * 0.85) * s * 0.6;
      g.set(px, py, pz, shade(c, 0.85 + t * 0.25), 0.3 + t * 0.7);
      // Leaflets alternate along the frond
      if (k % 2 === 0 && t > 0.15 && t < 0.9) {
        g.set(px - Math.sin(a), py, pz + Math.cos(a) * 0.7, shade(c, 1.1), 0.4 + t * 0.6);
        g.set(px + Math.sin(a), py - 1, pz - Math.cos(a) * 0.7, shade(c, 0.95), 0.4 + t * 0.6);
      }
    }
  }
}

/** Leafy bush: a few overlapping mottled blobs with the odd berry or blossom. */
export function bush(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, s: number, colors = LEAF, berries = true) {
  const n = 3 + rng.int(0, 2);
  const berry = pickc(rng, [0xe8384a, 0xff6fa8, 0x7a4aff, 0xffd84d]);
  for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * s * 0.7 + rng.range(-0.3, 0.3) * s;
    const r = s * rng.range(0.7, 1);
    const cy = y + r * 0.75;
    blob(g, x + ox, cy, z + rng.range(-0.3, 0.3) * s, r, r * 0.85, r * 0.8, (xx, yy, zz) => (berries && hash3(xx, yy, zz, 9) > 0.992 ? berry : leafPaint(cy, r, colors, i)(xx, yy, zz)), {
      noise: 0.3,
      seed: rng.int(0, 999),
      sway: 0.25,
      minY: y,
    });
  }
}

/** Hanging vine: a wiggly green strand with leaves, swaying more towards its tip. */
export function vine(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, len: number, c = 0x4fa83a) {
  let px = x;
  for (let i = 0; i < len; i++) {
    if (rng.chance(0.25)) px += rng.chance(0.5) ? 1 : -1;
    const sw = 0.2 + (i / len) * 0.8;
    g.set(px, y - i, z, shade(c, 0.9 + hash3(px, i, z) * 0.2), sw);
    if (i % 3 === 1) g.set(px + (i % 2 ? 1 : -1), y - i, z, shade(c, 1.2), sw);
  }
}

/** Jungle tree: flared roots, a grooved trunk, branches and a big mottled canopy with vines. */
export function tree(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, s: number, opts: { leaves?: number[]; vines?: boolean; fruit?: boolean } = {}) {
  const leaves = opts.leaves ?? LEAF;
  const h = Math.round(s * rng.range(2.4, 3.2));
  const r = Math.max(1, s * 0.22);
  const bark = pickc(rng, BARK);
  const barkPaint = (xx: number, yy: number, zz: number) => {
    const groove = Math.sin(Math.atan2(zz - z, xx - x) * 7 + yy * 0.15) > 0.6;
    return jitter(groove ? shade(bark, 0.78) : bark, xx, yy, zz, 0.1);
  };
  g.cylinder(x, z, y, y + h, r * 1.15, r * 0.75, barkPaint);
  // Flared roots
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rng.next();
    g.line(x, y + r, z, x + Math.cos(a) * r * 2.4, y - 1, z + Math.sin(a) * r * 2.4, Math.max(0.5, r * 0.45), barkPaint);
  }
  // Branches reaching into the canopy
  const top = y + h;
  for (let i = 0; i < 3; i++) {
    const a = rng.next() * Math.PI * 2;
    g.line(x, top - s * 0.6, z, x + Math.cos(a) * s * 0.9, top + s * 0.2, z + Math.sin(a) * s * 0.5, Math.max(0.5, r * 0.5), barkPaint);
  }
  // Canopy of overlapping blobs
  const n = 4 + rng.int(0, 2);
  const seed = rng.int(0, 999);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.next();
    const rr = s * rng.range(0.7, 0.95);
    const cy = top + rng.range(-0.2, 0.5) * s;
    blob(g, x + Math.cos(a) * s * 0.85, cy, z + Math.sin(a) * s * 0.5, rr, rr * 0.75, rr * 0.8, leafPaint(cy, rr, leaves, seed), { noise: 0.3, seed: seed + i, sway: 0.4 });
  }
  const cy = top + s * 0.7;
  blob(g, x, cy, z, s * 1.05, s * 0.8, s * 0.9, leafPaint(cy, s * 0.8, leaves, seed), { noise: 0.3, seed: seed + 9, sway: 0.5 });
  // Fruit or blossoms peeking out
  if (opts.fruit) {
    const fc = pickc(rng, [0xff8a3a, 0xffd84d, 0xe8384a, 0xff6fa8]);
    for (let i = 0; i < 6; i++) {
      const a = rng.next() * Math.PI * 2;
      g.set(x + Math.cos(a) * s * 1.2, top + rng.range(-0.2, 0.6) * s, z + Math.abs(Math.sin(a)) * s * 0.9 + 1, fc, 0.4);
    }
  }
  if (opts.vines) for (let i = 0; i < 3; i++) vine(g, rng, Math.round(x + rng.range(-1, 1) * s), Math.round(top - s * 0.3), Math.round(z + s * 0.6), rng.int(Math.round(s * 0.6), Math.round(s * 1.6)));
}

/** Palm: ringed curving trunk, drooping fronds with leaflets and coconuts. */
export function palm(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, s: number) {
  const h = Math.round(s * 3.2);
  const lean = rng.range(-0.4, 0.4);
  let px = x;
  for (let i = 0; i <= h; i++) {
    const t = i / h;
    px = x + Math.sin(t * 1.3) * lean * s;
    const r = Math.max(0.5, s * (0.2 - t * 0.07));
    const ring = i % 3 === 0 ? 0x9a7048 : i % 3 === 1 ? 0xb88a5a : 0xc89a68;
    for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++)
      for (let dz = -Math.ceil(r); dz <= Math.ceil(r); dz++) if (Math.hypot(dx, dz) <= r + 0.35) g.set(px + dx, y + i, z + dz, jitter(ring, dx, i, dz, 0.06), t * 0.2);
  }
  const top = y + h;
  const green = pickc(rng, LEAF);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng.next() * 0.3;
    const len = s * rng.range(1.6, 2.1);
    const steps = Math.ceil(len * 1.3);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const fx = px + Math.cos(a) * len * t;
      const fz = z + Math.sin(a) * len * t * 0.6;
      const fy = top + Math.sin(t * Math.PI * 0.7) * s * 0.6 - t * t * s * 0.9;
      g.set(fx, fy, fz, shade(green, 0.85 + t * 0.2), 0.4 + t * 0.6);
      if (t > 0.1 && t < 0.95) {
        g.set(fx - Math.sin(a), fy - 1, fz + Math.cos(a), shade(green, 1.1), 0.4 + t * 0.6);
        g.set(fx + Math.sin(a), fy - 1, fz - Math.cos(a), shade(green, 0.92), 0.4 + t * 0.6);
      }
    }
  }
  for (let i = 0; i < 3; i++) g.ellipsoid(px + rng.range(-1, 1), top - 1, z + rng.range(0, 1.5), 0.7, 0.7, 0.7, 0x6a4422);
}

/** Giant toy mushroom: thick stem with a ring, domed spotted cap and gills underneath. */
export function giantMushroom(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, s: number, glow?: VoxelGrid) {
  const cap = pickc(rng, [0xff5a4e, 0xff8a5c, 0xb87cff, 0xff6fa0, 0x4ad8c8]);
  const h = Math.round(s * 2);
  g.cylinder(x, z, y, y + h, s * 0.32, s * 0.24, (xx, yy, zz) => jitter(0xf6ead6, xx, yy, zz, 0.05));
  g.cylinder(x, z, y + Math.round(h * 0.6), y + Math.round(h * 0.6), s * 0.42, s * 0.42, 0xeadcc4);
  const R = s * 1.15;
  for (let dx = -Math.ceil(R); dx <= Math.ceil(R); dx++)
    for (let dz = -Math.ceil(R); dz <= Math.ceil(R); dz++) {
      const d = Math.hypot(dx, dz * 1.1) / (R + 0.35);
      if (d > 1) continue;
      const top = Math.round(Math.sqrt(1 - d * d) * s * 0.75);
      g.set(x + dx, y + h, z + dz, d > 0.85 ? cap : 0xe8d2b0); // gills underneath
      for (let k = 1; k <= top + 1; k++) {
        const spot = noise3(x + dx, y + k, z + dz, 1.6, 77) > 0.72 && k >= top;
        g.set(x + dx, y + h + k, z + dz, spot ? 0xfff8ec : jitter(shade(cap, 0.85 + (k / (top + 1)) * 0.2), dx, k, dz, 0.05));
      }
    }
  if (glow) for (let i = 0; i < 5; i++) glow.set(x + rng.range(-R, R) * 0.7, y + h + s * 0.8 + 1, z + rng.range(0, R), 0xfff2a0);
}

/** Brick wall paint: offset courses, mortar seams and per-brick tint. */
export function brickPaint(stones: number[], mortar: number, bw = 4, bh = 2, seed = 0) {
  return (x: number, y: number, z: number) => {
    const row = Math.floor(y / bh);
    const off = row % 2 ? Math.floor(bw / 2) : 0;
    const col = Math.floor((x + off) / bw);
    const seamX = (x + off) % bw === 0;
    const seamY = y % bh === 0;
    if (seamX || seamY) return jitter(mortar, x, y, z, 0.05);
    const c = stones[Math.floor(hash3(col, row, Math.floor(z / bw), seed) * stones.length)];
    return jitter(c, x, y, z, 0.05);
  };
}

/** Mossy coat over existing voxels whose top is open: moss blankets and drips down the sides. */
export function mossOver(g: VoxelGrid, x0: number, x1: number, z0: number, z1: number, colors = MOSS, coverage = 0.55, seed = 0) {
  for (let x = x0; x <= x1; x++)
    for (let z = z0; z <= z1; z++) {
      const t = g.topAt(x, z);
      if (t === null) continue;
      if (noise3(x, 0, z, 3, seed) > 1 - coverage) {
        g.paint(x, t, z, jitter(colors[Math.floor(hash3(x, t, z, seed) * colors.length)], x, t, z, 0.06));
        if (hash3(x, z, seed, 2) > 0.5) g.set(x, t + 1, z, jitter(colors[0], x, t + 1, z, 0.1), 0.2);
      }
    }
}

export { mixc };
