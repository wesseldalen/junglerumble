import type * as THREE from 'three';
import type { PlatformDef } from '../../game/level/types';
import { createRng } from '../../game/math';
import { BARREN, BIOME_FLOWERS, GROUND, biomeProp, blade, brickPaint, flower, fern, hangColor, pebble, pickc, shroom, vine } from '../voxel/blocks';
import { useQueuedBuild } from '../voxel/buildQueue';
import { voxelSwayMat } from '../voxel/materials';
import { VoxelGrid, hash3, jitter, meshVoxels, mixc, noise3, shade } from '../voxel/VoxelGrid';

/**
 * The running track, built from blocks (1 block = V metres): a thick grass layer with ragged
 * drips over the front edge, sitting on soil with wavy strata, embedded stones, roots and the
 * odd buried bone. The top is dotted with grass blades, flowers, mushrooms, pebbles and ferns
 * (kept low at the front so the path reads clearly). Ruins ground is laid brickwork instead of
 * soil, and floating islands get a tapering rocky underside with dangling roots and vines.
 */

export const V = 0.125;
/** Nothing below this world height is visible (it is under the water). */
const HIDDEN_BELOW = -4.4;

export function buildTerrain(def: PlatformDef, floating: boolean) {
  const t = GROUND[def.theme];
  const rng = createRng(Math.floor(def.x * 131 + def.y * 17));
  const seed = Math.floor(def.x * 7) & 1023;
  const g = new VoxelGrid();
  // Columns sit on one world-wide grid, so neighbouring platforms that share an edge meet
  // exactly (no hairline gap between them).
  const i0 = Math.round((def.x - def.w / 2) / V);
  const nx = Math.max(1, Math.round((def.x + def.w / 2) / V) - i0);
  const nz = Math.max(1, Math.round(def.d / V));
  const top = def.h / 2;
  const bottom = floating ? -def.h / 2 : Math.max(-def.h / 2, HIDDEN_BELOW - def.y);
  const jMin = -Math.ceil((top - bottom) / V);
  const bricks = def.look === 'stone';
  const front = nz - 1;
  // Worldwide x for noise, so neighbouring platforms don't repeat.
  const wx = (i: number) => i + i0;

  // Per-column values, computed once.
  const gdCol = new Int8Array(nx + 2);
  const bandCol = new Float32Array(nx + 2);
  for (let i = -1; i <= nx; i++) {
    gdCol[i + 1] = 2 + Math.floor(noise3(wx(i), 0, 0, 3, seed + 1) * 3.5);
    bandCol[i + 1] = noise3(wx(i), 0, 0, 16, seed + 4) * 5;
  }
  const grassDepth = (i: number) => gdCol[Math.max(-1, Math.min(nx, i)) + 1];
  const wall = bricks ? brickPaint(t.stone, shade(t.stone[0], 0.72), 6, 3, seed) : null;

  const groundColor = (i: number, j: number, k: number) => {
    const depth = -j;
    const x = wx(i);
    const gd = k >= front - 1 ? grassDepth(i) : 3;
    if (depth < gd) {
      if (depth === 0) return jitter(mixc(t.grass[3], 0xffffff, 0.1), x, j, k, 0.03);
      if (depth === 1) {
        const n = noise3(x, 0, k, 8, seed);
        return jitter(mixc(t.grass[0], t.grass[1], Math.min(1, Math.max(0, (n - 0.35) * 3))), x, j, k, 0.06);
      }
      return jitter(depth === gd - 1 ? t.grassDark : shade(t.grass[2], 0.92), x, j, k, 0.06);
    }
    if (wall) {
      // Moss creeping over the top courses
      if (depth < gd + 3 && noise3(x, j, k, 3, seed + 5) > 0.55) return jitter(t.grassDark, x, j, k, 0.08);
      return wall(x, j, k);
    }
    // Stones embedded in the soil
    if (noise3(x, j, k, 5, seed + 2) > 0.88) return jitter(mixc(t.stone[Math.floor(hash3(x >> 2, j >> 2, 0, seed) * 3)], t.soil, 0.35), x, j, k, 0.08);
    // Wiggly roots near the top
    if (depth < 10 && Math.abs(noise3(x * 0.5, j * 1.8, k * 0.5, 4, seed + 3) - 0.5) < 0.015) return jitter(t.root, x, j, k, 0.1);
    // Wavy strata bands
    // Broad, soft strata that darken gently with depth.
    const band = Math.sin((j + bandCol[Math.max(-1, Math.min(nx, i)) + 1]) * 0.22);
    const deeper = Math.min(1, depth / 40);
    const base = mixc(band > 0.55 ? mixc(t.soil, t.strata, 0.5) : t.soil, t.soilDark, deeper * 0.8);
    // Speckles of grit
    const h = hash3(x, j, k, seed);
    return jitter(h > 0.992 ? shade(base, 0.92) : base, x, j, k, 0.04);
  };

  // The game is seen straight from the side, so only the front few block layers are ever
  // visible: build those, and treat everything behind them as solid (for culling and AO).
  const kMin = Math.max(0, nz - 1);
  const solid = (i: number, j: number, k: number) => i >= 0 && i < nx && k >= 0 && k < kMin && j <= 0 && j >= jMin;

  for (let i = 0; i < nx; i++)
    for (let j = jMin; j <= 0; j++)
      for (let k = kMin; k < nz; k++) {
        g.set(i, j, k, groundColor(i, j, k));
      }

  // Stones poking out of the front face
  for (let i = 0; i < nx; i++)
    for (let j = jMin + 1; j < -5; j++) {
      const x = wx(i);
      if (!bricks && noise3(x, j, 0, 5, seed + 2) > 0.9 && hash3(x, j, 1, seed) > 0.6) g.set(i, j, nz, jitter(mixc(t.stone[1], t.soil, 0.35), x, j, nz, 0.08));
    }

  // Grass overhang with ragged drips over the front edge and down the ends
  for (let i = -1; i <= nx; i++) {
    const x = wx(i);
    const drip = noise3(x, 0, 0, 2.2, seed + 7);
    const len = drip > 0.72 ? 3 + Math.floor(hash3(x, 0, 0, seed) * 4) : drip > 0.45 ? 1 + Math.floor(hash3(x, 1, 0, seed) * 2) : 0;
    g.set(i, 0, nz, jitter(t.grass[0], x, 0, nz, 0.06));
    for (let j = 1; j <= len; j++) g.set(i, -j, nz, jitter(j === len ? t.grassDark : t.grass[2], x, -j, nz, 0.06), 0.1);
  }
  for (const i of [-1, nx])
    for (let k = kMin; k < nz; k++) {
      const len = 1 + Math.floor(noise3(wx(i), 0, k, 2, seed + 8) * 4);
      for (let j = 0; j > -len; j--) g.set(i, j, k, jitter(j === 0 ? t.grass[0] : t.grassDark, wx(i), j, k, 0.06));
    }

  // Life on top: grass blades everywhere (short at the front), flowers, mushrooms, pebbles, ferns at the back.
  for (let i = 0; i < nx; i++)
    for (let k = kMin; k <= nz; k++) {
      const x = wx(i);
      const h = hash3(x, 7, k, seed);
      const back = k < nz - 1;
      // Biome props (snow, cacti, crystals, reeds...) along the front rows
      if (!back && h > 0.9 && biomeProp(def.theme, g, i, 1, k, hash3(x, 8, k, seed))) continue;
      if (back) {
        if (h > 0.8) blade(g, i, 1, k, 1 + Math.floor(hash3(x, 5, k, seed) * 2), t.grass[0]);
      } else if (h > 0.95) blade(g, i, 1, k, 1, t.grass[0]);
    }
  const extras = Math.round(def.w * 0.5);
  const flowers = BIOME_FLOWERS[def.theme];
  const barren = BARREN.has(def.theme);
  const leafy = !barren && def.theme !== 'frost' && def.theme !== 'desert' && def.theme !== 'volcano' && def.theme !== 'candy';
  for (let n = 0; n < extras; n++) {
    const i = rng.int(1, Math.max(1, nx - 2));
    const k = rng.int(kMin, Math.max(kMin, nz - 2));
    const r = rng.next();
    if (r < 0.12 && !barren) flower(g, i, 1, k, rng.int(2, 3), pickc(rng, flowers));
    else if ((r < 0.2 || (def.theme === 'mushroom' && r < 0.3)) && !barren) shroom(g, i, 1, k, rng.range(0.8, 1.6), pickc(rng, [0xff5a4e, 0xff8a5c, 0xb87cff, 0xffd84d]));
    else if (r < 0.75) pebble(g, rng, i, 1, k, rng.range(0.8, 1.6), t.stone, t.grassDark);
    else if (r < 0.85 && leafy) fern(g, rng, i, 1, k - 2, rng.range(3, 5));
    else {
      // A few pebbles near the front edge for texture
      const kk = nz - 1;
      g.set(i, 1, kk, jitter(pickc(rng, t.stone), i, 1, kk, 0.08));
    }
  }
  // A buried bone now and then (soil only)
  if (!bricks && jMin < -12 && rng.chance(0.35)) {
    const i = rng.int(4, Math.max(5, nx - 5));
    const j = rng.int(jMin + 4, -10);
    for (let d = -2; d <= 2; d++) g.set(i + d, j, nz - 1, 0xf2ead8);
    for (const d of [-3, 3]) {
      g.set(i + d, j + 1, nz - 1, 0xf2ead8);
      g.set(i + d, j - 1, nz - 1, 0xf2ead8);
    }
  }
  // Vines dangling down the brick walls
  if (bricks)
    for (let i = 2; i < nx - 2; i += rng.int(6, 14)) vine(g, rng, i, -2, nz, rng.int(4, Math.min(20, -jMin - 2)), t.grassDark);

  // Floating islands: rocky underside tapering to a point, with roots and vines hanging below.
  if (floating) {
    // Thin slabs get a shallow, tapering underside; chunky islands a deep rocky keel.
    const depth = Math.round((def.h < 1 ? Math.min(0.5, def.w * 0.12) : Math.min(def.w * 0.55, 2.6)) / V);
    for (let s = 1; s <= depth; s++) {
      const f = s / depth;
      const inset = Math.round(f * f * nx * 0.45 + noise3(s, 0, 0, 3, seed) * 3);
      const zin = Math.min(2, Math.round(f * 2));
      for (let i = inset; i < nx - inset; i++)
        for (let k = Math.max(kMin, nz - 3 - zin); k < nz - zin; k++) {
          const edge = i - inset < 2 || nx - inset - 1 - i < 2 || k >= nz - zin - 2;
          if (!edge && s < depth - 1) continue; // hollow inside, only the shell is visible
          const x = wx(i);
          const c = noise3(x, -s, k, 3, seed + 9) > 0.6 ? pickc(rng, t.stone) : s % 4 === 0 ? t.strata : t.soilDark;
          g.set(i, jMin - s, k, jitter(c, x, s, k, 0.08));
        }
      if (s % 3 === 0 && rng.chance(0.6)) {
        const i = rng.int(inset + 1, Math.max(inset + 2, nx - inset - 2));
        vine(g, rng, i, jMin - s, nz - zin, rng.int(4, 14), mixc(t.root, t.grassDark, rng.next()));
      }
    }
  }

  return meshVoxels(g, {
    size: V,
    origin: [i0 * V - def.x + V / 2, top - V / 2, -def.d / 2 + V / 2],
    skipBack: true,
    skipBottom: !floating,
    solid,
  });
}

/**
 * Thin floating platform (a slab of turf), designed for the straight side view: a bright top
 * edge of grass, a mid tone, a darker band dripping into a strip of soil, and a shallow rounded
 * underside with a few dangling roots. The top carries sparse grass tufts and the odd flower,
 * and the turf overhangs both ends like a cushion. Light and shade are painted into the
 * blocks, since only the front face is ever seen.
 */
export function buildSlab(def: PlatformDef) {
  const t = GROUND[def.theme];
  const seed = Math.floor(def.x * 7) & 1023;
  const g = new VoxelGrid();
  const i0 = Math.round((def.x - def.w / 2) / V);
  const nx = Math.max(2, Math.round((def.x + def.w / 2) / V) - i0);
  const rows = Math.max(3, Math.round(def.h / V));
  const top = def.h / 2;
  const wx = (i: number) => i + i0;

  const highlight = mixc(t.grass[3], 0xffffff, 0.1);
  const veins = def.theme === 'volcano' || def.theme === 'magma' || def.theme === 'crystal' || def.theme === 'night';
  const grass = (x: number, j: number) => {
    // Large soft patches of two greens, never per-block speckle.
    const n = noise3(x, j, 0, 7, seed);
    return mixc(t.grass[0], t.grass[1], Math.min(1, Math.max(0, (n - 0.35) * 2.5)));
  };

  for (let i = -1; i <= nx; i++) {
    const x = wx(i);
    const end = i < 0 || i >= nx;
    // How far the grass reaches down this column (drips into the soil).
    const drip = 2 + (noise3(x, 0, 0, 2.6, seed + 1) > 0.62 ? 1 + Math.floor(hash3(x, 1, 0, seed) * 2) : 0);
    const depth = end ? 2 + (hash3(x, 2, 0, seed) > 0.5 ? 1 : 0) : rows;
    for (let d = 0; d < depth; d++) {
      const j = -d;
      let c: number;
      if (d === 0) c = end ? grass(x, j) : hash3(x, j, 0, seed) > 0.9 ? mixc(highlight, 0xffffff, 0.12) : highlight;
      else if (d === 1) c = grass(x, j);
      else if (d < drip) c = d === drip - 1 ? t.grassDark : shade(grass(x, j), 0.88);
      else {
        // Soil, darkening towards the bottom, with the odd pebble
        const k = (d - drip) / Math.max(1, rows - drip);
        c = mixc(t.soil, t.soilDark, 0.25 + k * 0.6);
        if (hash3(x, j, 3, seed) > 0.95) c = mixc(t.stone[0], t.soil, 0.3);
        // Glowing veins (lava cracks, crystal and moonlit roots)
        if (veins && Math.abs(noise3(x * 0.5, j * 1.8, 0, 4, seed + 3) - 0.5) < 0.04) c = t.root;
      }
      // Round the bottom corners of the main body
      if (!end && d === rows - 1 && (i === 0 || i === nx - 1)) continue;
      g.set(i, j, 0, jitter(c, x, j, 0, 0.03));
    }
  }

  // Shallow rounded underside: two or three rows tapering in, darker soil and stones.
  const under = Math.min(3, Math.max(1, Math.round(def.w / 2.5)));
  for (let s = 1; s <= under; s++) {
    const inset = s * s + 1 + Math.round(noise3(s, 0, 0, 2, seed) * 2);
    for (let i = inset; i < nx - inset; i++) {
      const x = wx(i);
      const j = -rows - s + 1;
      const stone = noise3(x, j, 0, 3, seed + 9) > 0.66;
      g.set(i, j, 0, jitter(stone ? mixc(t.stone[1], t.soilDark, 0.35) : shade(t.soilDark, 0.92 - s * 0.05), x, j, 0, 0.03));
    }
  }

  // Dangling roots and the odd grassy vine below
  const bottom = -rows - under + 1;
  for (let i = 3; i < nx - 3; i++) {
    const x = wx(i);
    const h = hash3(x, 9, 0, seed);
    if (h > 0.94) {
      const len = 2 + Math.floor(hash3(x, 10, 0, seed) * 4);
      const vine = h > 0.985;
      for (let k = 1; k <= len; k++) g.set(i + (k > 2 && hash3(x, k, 1) > 0.6 ? 1 : 0), bottom - k, 0, vine ? shade(t.grassDark, 1 + k * 0.03) : hangColor(def.theme, t, k, len), 0.2 + (k / len) * 0.6);
      if (vine) g.set(i - 1, bottom - len, 0, t.grass[2], 0.8);
    }
  }

  // Sparse tufts and flowers on top
  for (let i = 0; i < nx; i++) {
    const x = wx(i);
    const h = hash3(x, 5, 0, seed);
    if (h > 0.9 && h <= 0.985 && biomeProp(def.theme, g, i, 1, 0, hash3(x, 6, 0, seed))) continue;
    if (h > 0.985 && !BARREN.has(def.theme)) {
      g.set(i, 1, 0, t.grassDark, 0.4);
      g.set(i, 2, 0, pickc(createRng(x), BIOME_FLOWERS[def.theme]), 0.7);
    } else if (h > 0.86) {
      g.set(i, 1, 0, h > 0.95 ? t.grass[3] : t.grass[0], 0.5);
      if (h > 0.97) g.set(i, 2, 0, t.grass[3], 0.8);
    }
  }

  return meshVoxels(g, {
    size: V,
    origin: [i0 * V - def.x + V / 2, top - V / 2, def.d / 2 - V / 2],
    skipBack: true,
  });
}

/** Built once per platform and kept: the menu backdrop and every run share the same level. */
const cache = new WeakMap<PlatformDef, THREE.BufferGeometry>();

export function Terrain({ def, floating }: { def: PlatformDef; floating: boolean }) {
  const geo = useQueuedBuild(
    () => cache.get(def),
    () => cache.set(def, floating && def.h < 1 ? buildSlab(def) : buildTerrain(def, floating)),
  );
  if (!geo) return null;
  return <mesh geometry={geo} material={voxelSwayMat} castShadow receiveShadow />;
}
