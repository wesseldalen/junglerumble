import type * as THREE from 'three';
import type { PlatformDef } from '../../game/level/types';
import { createRng, type Rng } from '../../game/math';
import { BARREN, GROUND, LEAF, WOOD, barkFor, blob, leafPaint, leavesFor, mossOver, pickc, vine, woodFor } from './blocks';
import { VoxelGrid, hash3, jitter, meshVoxels, noise3, shade } from './VoxelGrid';

/**
 * Block builders for every platform look. Each builds in box-local block coordinates
 * (i, j, k) = (0, 0, 0) at the platform's left-bottom-back corner, then meshes around the
 * platform centre. One block = PV metres, the same as the track.
 */
export const PV = 0.125;
const HIDDEN_BELOW = -4.4;

const ROPE = [0xe6c27e, 0xcfa862];
const NAIL = 0x8a8f98;
const METAL = [0x9aa4b2, 0x7a8494];

export interface Box {
  nx: number;
  ny: number;
  nz: number;
}

function finish(g: VoxelGrid, w: number, h: number, d: number, opts: { skipBack?: boolean; dy?: number } = {}) {
  return meshVoxels(g, { size: PV, origin: [-w / 2 + PV / 2, -h / 2 + PV / 2 + (opts.dy ?? 0), -d / 2 + PV / 2], skipBack: opts.skipBack ?? false });
}

const rngFor = (def: PlatformDef) => createRng(Math.floor(def.x * 131 + def.y * 17));
const dims = (w: number, h: number, d: number): Box => ({ nx: Math.max(1, Math.round(w / PV)), ny: Math.max(1, Math.round(h / PV)), nz: Math.max(1, Math.round(d / PV)) });

/** Wood grain running along x: plank colour with darker grain streaks and knots. */
function grain(base: number, seed: number) {
  return (x: number, y: number, z: number) => {
    const streak = Math.sin(y * 2.1 + z * 1.3 + noise3(x, y, z, 6, seed) * 5);
    const knot = noise3(x, y, z, 2.2, seed + 1) > 0.82;
    const c = knot ? shade(base, 0.7) : streak > 0.7 ? shade(base, 0.86) : streak < -0.8 ? shade(base, 1.08) : base;
    return jitter(c, x, y, z, 0.05, seed);
  };
}

/** Carved glyph bitmaps (5×5), stamped into ruin blocks. */
const GLYPHS = [
  ['11111', '10001', '10101', '10001', '11111'],
  ['00100', '01110', '11011', '01110', '00100'],
  ['10101', '01110', '11111', '01110', '10101'],
  ['01110', '10001', '10111', '10000', '01111'],
  ['11011', '11011', '00000', '01110', '01110'],
];

/** Ruin pillars and blocks: big carved stones with mortar seams, glyphs, cracks and mossy tops with vines. */
export function ruinStack(def: PlatformDef) {
  const rng = rngFor(def);
  const t = GROUND.ruins;
  const bottom = Math.max(-def.h / 2, HIDDEN_BELOW - def.y);
  const h = def.h / 2 - bottom;
  const { nx, ny, nz } = dims(def.w, h, def.d);
  const g = new VoxelGrid();
  const cols = Math.max(1, Math.round(def.w / 1.1));
  const bw = Math.floor(nx / cols);
  const bh = bw;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        const inside = i > 0 && i < nx - 1 && j > 0 && j < ny - 1 && k > 0 && k < nz - 1;
        if (inside) continue;
        const bi = Math.min(cols - 1, Math.floor(i / bw));
        const bj = Math.floor((ny - 1 - j) / bh);
        const seam = i % bw === 0 || (ny - 1 - j) % bh === 0;
        const stone = t.stone[Math.floor(hash3(bi, bj, 0, 3) * 3)];
        let c = seam ? shade(stone, 0.68) : jitter(stone, i, j, k, 0.06);
        // Weathering: darker streaks running down from the seams
        if (!seam && noise3(i * 2, j * 0.3, k, 4, 5) > 0.75) c = shade(c, 0.88);
        g.set(i, j, k, c);
      }
  // Carve glyphs into the front of some blocks and add hairline cracks
  for (let bi = 0; bi < cols; bi++)
    for (let bj = 0; bj * bh < ny; bj++) {
      const cx = bi * bw + Math.floor(bw / 2);
      const cy = ny - 1 - bj * bh - Math.floor(bh / 2);
      if (hash3(bi, bj, 1, Math.floor(def.x)) < 0.6 && bw >= 7) {
        const glyph = GLYPHS[Math.floor(hash3(bi, bj, 2, Math.floor(def.x)) * GLYPHS.length)];
        for (let gy = 0; gy < 5; gy++)
          for (let gx = 0; gx < 5; gx++)
            if (glyph[gy][gx] === '1') {
              g.delete(cx - 2 + gx, cy + 2 - gy, nz - 1);
              g.set(cx - 2 + gx, cy + 2 - gy, nz - 2, shade(t.stone[2], 0.55));
            }
      } else {
        let x = bi * bw + 2 + Math.floor(hash3(bi, bj, 3) * (bw - 4));
        for (let y = cy + 2; y > cy - 3; y--) {
          x += hash3(x, y, 4) > 0.6 ? 1 : 0;
          g.paint(x, y, nz - 1, shade(t.stone[1], 0.5));
        }
      }
    }
  mossOver(g, 0, nx - 1, 0, nz - 1, GROUND[def.theme].grass, 0.7, Math.floor(def.x));
  for (let i = 1; i < nx - 1; i += rng.int(3, 7)) vine(g, rng, i, ny - 1, nz, rng.int(2, Math.min(16, ny - 1)), GROUND[def.theme].grassDark);
  return meshVoxels(g, { size: PV, origin: [-def.w / 2 + PV / 2, bottom + PV / 2, -def.d / 2 + PV / 2], skipBack: true });
}

/** Stone slab (moving stone platform): laid bricks with a mossy, flowery top. */
export function stoneSlab(def: PlatformDef) {
  const rng = rngFor(def);
  const t = GROUND.ruins;
  const bottom = Math.max(-def.h / 2, HIDDEN_BELOW - def.y);
  const h = def.h / 2 - bottom;
  const { nx, ny, nz } = dims(def.w, h, def.d);
  const g = new VoxelGrid();
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        const row = Math.floor((ny - 1 - j) / 3);
        const off = row % 2 ? 3 : 0;
        const seam = (i + off) % 6 === 0 || (ny - 1 - j) % 3 === 0;
        const stone = t.stone[Math.floor(hash3(Math.floor((i + off) / 6), row, 0, 7) * 3)];
        // Chipped corners
        if ((i === 0 || i === nx - 1) && (j === 0 || j === ny - 1) && hash3(i, j, k) > 0.5) continue;
        g.set(i, j, k, seam ? shade(stone, 0.72) : jitter(stone, i, j, k, 0.06));
      }
  mossOver(g, 0, nx - 1, 0, nz - 1, GROUND[def.theme].grass, 0.5, Math.floor(def.x));
  if (rng.chance(0.6)) for (let i = 2; i < nx - 2; i += rng.int(5, 9)) vine(g, rng, i, ny - 1, nz, rng.int(2, 6), GROUND[def.theme].grassDark);
  return meshVoxels(g, { size: PV, origin: [-def.w / 2 + PV / 2, bottom + PV / 2, -def.d / 2 + PV / 2] });
}

/** Rope-bridge planks: separate boards with grain, dark edges, gaps and nail heads. */
export function planks(def: PlatformDef) {
  const rng = rngFor(def);
  const { nx, ny, nz } = dims(def.w, def.h, def.d);
  const g = new VoxelGrid();
  const n = Math.max(1, Math.round(def.w / 0.55));
  const pw = nx / n;
  for (let p = 0; p < n; p++) {
    const x0 = Math.round(p * pw);
    const x1 = Math.round((p + 1) * pw) - 2;
    const base = pickc(rng, woodFor(def.theme));
    const sag = rng.chance(0.3) ? -1 : 0;
    const paint = grain(base, p + Math.floor(def.x));
    for (let i = x0; i <= Math.max(x0, x1); i++)
      for (let j = 0; j < ny; j++)
        for (let k = 0; k < nz; k++) {
          if ((k === 0 || k === nz - 1) && hash3(i, p, k) > 0.7) continue; // splintered ends
          const edge = i === x0 || i === x1 || j === 0;
          const c = edge ? shade(paint(i, j, k), 0.82) : paint(i, j, k);
          g.set(i, j + (k < 2 || k > nz - 3 ? 0 : sag), k, c);
        }
    for (const k of [2, nz - 3]) g.set(x0 + Math.floor((x1 - x0) / 2), ny, k, NAIL);
  }
  return finish(g, def.w, def.h, def.d);
}

/** Rope-lashed log beam (moving platforms, swings, lifts). */
function beamInto(g: VoxelGrid, rng: Rng, nx: number, ny: number, nz: number, seed: number, wood = WOOD) {
  const base = pickc(rng, wood);
  const paint = grain(base, seed);
  const cy = (ny - 1) / 2;
  const cz = (nz - 1) / 2;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        const dy = Math.abs(j - cy) / (ny / 2);
        const dz = Math.abs(k - cz) / (nz / 2);
        // Rounded edges along the length
        if (dy > 0.7 && dz > 0.7) continue;
        const end = i === 0 || i === nx - 1;
        g.set(i, j, k, end ? (Math.round(Math.hypot(j - cy, k - cz)) % 2 ? shade(base, 1.1) : shade(base, 0.85)) : paint(i, j, k));
      }
  // Rope lashings near the ends
  for (const i0 of [3, nx - 5])
    for (let i = i0; i < i0 + 2; i++)
      for (let j = -1; j <= ny; j++)
        for (const k of [-1, nz]) g.set(i, j, k, ROPE[(i + j) % 2]);
  for (const i0 of [3, nx - 5]) for (let i = i0; i < i0 + 2; i++) for (let k = 0; k < nz; k++) g.set(i, ny, k, ROPE[(i + k) % 2]);
}

export function beam(def: PlatformDef, extraW = 0.3, leaves = true) {
  const rng = rngFor(def);
  const w = def.w + extraW;
  const h = Math.max(0.35, def.h);
  const d = Math.min(1.2, def.d);
  const { nx, ny, nz } = dims(w, h, d);
  const g = new VoxelGrid();
  beamInto(g, rng, nx, ny, nz, Math.floor(def.x), woodFor(def.theme));
  if (leaves)
    for (const end of [0, nx - 1]) {
      const cy = ny - 1;
      blob(g, end, cy, nz / 2, 3, 2, 3, leafPaint(cy, 2, leavesFor(def.theme), 3), { noise: 0.35, seed: end, sway: 0.5 });
    }
  return finish(g, w, h, d);
}

/** Lift: a lashed beam hanging from two long ropes that climb into the canopy. */
export function lift(def: PlatformDef) {
  const rng = rngFor(def);
  const d = def.d * 0.7;
  const { nx, ny, nz } = dims(def.w, def.h, d);
  const g = new VoxelGrid();
  beamInto(g, rng, nx, ny, nz, Math.floor(def.x), woodFor(def.theme));
  const len = Math.round(14 / PV);
  for (const i of [2, nx - 3]) for (let j = ny; j < ny + len; j++) g.set(i, j, Math.floor(nz / 2), ROPE[Math.floor(j / 2) % 2]);
  return finish(g, def.w, def.h, d);
}

/** Swing ropes: two 1-block ropes from the plank ends up to the pivot. */
export function swingRopes(w: number, length: number) {
  const g = new VoxelGrid();
  const L = Math.round(length / PV);
  for (const s of [-1, 1]) {
    const x0 = (s * (w / 2 - 0.2)) / PV;
    const x1 = (s * 0.3) / PV;
    for (let j = 0; j <= L; j++) g.set(Math.round(x0 + ((x1 - x0) * j) / L), j, 0, ROPE[Math.floor(j / 2) % 2]);
  }
  g.box(-3, L, -1, 3, L + 1, 1, METAL[1]);
  return meshVoxels(g, { size: PV });
}

/** Big bouncy toadstool: spotted dome cap, gills underneath, pale stem with a skirt and grass at its foot. */
export function mushroom(def: PlatformDef, stem: number) {
  const rng = rngFor(def);
  const g = new VoxelGrid();
  const R = def.w / 2 / PV;
  const H = (def.h + 0.25) / PV;
  const sr = Math.max(0.3, (def.w / 2) * 0.28) / PV;
  const S = Math.round(stem / PV);
  const red = 0xff4e44;
  // Stem (y < 0), with a skirt ring
  g.cylinder(0, 0, -S, -1, sr * 1.1, sr * 0.85, (x, y, z) => jitter(noise3(x, y, z, 2, 4) > 0.75 ? 0xe6d8bc : 0xf6ecd8, x, y, z, 0.04));
  g.cylinder(0, 0, -Math.round(S * 0.35), -Math.round(S * 0.35), sr * 1.4, sr * 1.4, 0xeadcc0);
  // Cap
  for (let x = -Math.ceil(R); x <= Math.ceil(R); x++)
    for (let z = -Math.ceil(R); z <= Math.ceil(R); z++) {
      const d = Math.hypot(x, z) / (R + 0.3);
      if (d > 1) continue;
      const top = Math.round(Math.sqrt(1 - d * d) * H);
      g.set(x, 0, z, d > 0.9 ? red : jitter(d % 0.2 < 0.1 ? 0xf0dcc0 : 0xe2caa8, x, 0, z, 0.03)); // gills
      for (let y = 1; y <= top; y++) {
        if (y < top - 1 && d < 0.8) continue;
        const spot = noise3(x, y * 1.5, z, 2.4, 31) > 0.7 && y >= top - 1;
        g.set(x, y, z, spot ? 0xfffaf0 : jitter(shade(red, 0.86 + (y / H) * 0.2), x, y, z, 0.04));
      }
    }
  // Grass and leaves around the stem's foot
  for (let i = 0; i < 18; i++) {
    const a = rng.next() * Math.PI * 2;
    const r = sr + rng.range(0.5, 3);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    for (let y = 0; y < rng.int(1, 3); y++) g.set(x, -S + y, z, pickc(rng, LEAF), 0.3 + y * 0.3);
  }
  return meshVoxels(g, { size: PV });
}

/** Log or branch lying along x: grooved bark, tree-ring end caps, moss, and leafy tufts on branch ends. */
export function log(def: PlatformDef) {
  const rng = rngFor(def);
  const g = new VoxelGrid();
  const r = (def.h / 2 + 0.05) / PV;
  const n = Math.round(def.w / PV);
  const { bark, rings } = barkFor(def.theme);
  for (let i = 0; i < n; i++)
    for (let y = -Math.ceil(r); y <= Math.ceil(r); y++)
      for (let z = -Math.ceil(r * 1.1); z <= Math.ceil(r * 1.1); z++) {
        const d = Math.hypot(y, z / 1.1) / (r + 0.3);
        if (d > 1) continue;
        const end = i === 0 || i === n - 1;
        let c: number;
        if (end) c = Math.round(d * r) % 2 ? rings[0] : rings[1];
        else {
          const groove = Math.sin(Math.atan2(y, z) * 9 + noise3(i, y, z, 5, 3) * 4) > 0.55;
          c = jitter(groove ? shade(bark, 0.72) : bark, i, y, z, 0.1);
        }
        if (!end && d < 0.75) continue;
        g.set(i, y, z, c);
      }
  // Moss blanket on top, a few mushrooms and flowers
  mossOver(g, 0, n - 1, -Math.ceil(r), Math.ceil(r), GROUND[def.theme].grass, 0.6, Math.floor(def.x));
  for (let k = 0; k < Math.round(def.w); k++) {
    const i = rng.int(2, n - 3);
    const t = g.topAt(i, 0);
    if (t !== null && !BARREN.has(def.theme) && rng.chance(0.4)) {
      g.set(i, t + 1, -1, 0xf2e8d4);
      g.set(i, t + 2, -1, pickc(rng, [0xff8a3a, 0xffd84d, 0xff5a4e]));
    }
  }
  for (let i = 2; i < n - 2; i += rng.int(4, 9)) if (rng.chance(0.5)) vine(g, rng, i, -Math.round(r), Math.round(r), rng.int(2, 7), GROUND[def.theme].grassDark);
  if (def.look === 'branch')
    for (const end of [-2, n + 1])
      for (let c = 0; c < 3; c++) {
        const cy = rng.range(-2, 3);
        blob(g, end + rng.range(-2, 2), cy, rng.range(-3, 3), rng.range(2.5, 4), rng.range(2, 3), rng.range(2.5, 4), leafPaint(cy, 3, leavesFor(def.theme), c), { noise: 0.35, seed: c + end, sway: 0.6 });
      }
  return meshVoxels(g, { size: PV, origin: [-def.w / 2 + PV / 2, 0, 0] });
}

/** Wooden crate: dark frame, horizontal boards, a diagonal brace, iron corner brackets and nails. */
export function crate(w: number, seed = 0) {
  const n = Math.max(4, Math.round(w / PV));
  const g = new VoxelGrid();
  const base = WOOD[seed % WOOD.length];
  const paint = grain(base, seed);
  const last = n - 1;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      for (let k = 0; k < n; k++) {
        const onX = i === 0 || i === last;
        const onY = j === 0 || j === last;
        const onZ = k === 0 || k === last;
        if (!onX && !onY && !onZ) continue;
        const frame = (onX ? 1 : 0) + (onY ? 1 : 0) + (onZ ? 1 : 0) >= 2;
        const corner = frame && (onX ? 1 : 0) + (onY ? 1 : 0) + (onZ ? 1 : 0) === 3;
        let c: number;
        if (corner) c = METAL[0];
        else if (frame) c = shade(paint(i, j, k), 0.72);
        else {
          // Board seams and the diagonal brace on each face
          const [a, b] = onZ ? [i, j] : onX ? [k, j] : [i, k];
          const brace = Math.abs(a - b) <= 0;
          c = brace ? shade(paint(i, j, k), 0.85) : b % 2 === 0 && b !== 0 ? shade(paint(i, j, k), 0.9) : paint(i, j, k);
        }
        g.set(i, j, k, c);
      }
  // Nails in the frame
  for (const [i, j] of [[1, 1], [last - 1, 1], [1, last - 1], [last - 1, last - 1]]) g.set(i, j, n, NAIL);
  const off = -(n - 1) / 2;
  return meshVoxels(g, { size: PV, origin: [off * PV, off * PV, off * PV] });
}

/** Carved stone pot for the snapjaw plant. */
export function pot(def: PlatformDef) {
  const t = GROUND.ruins;
  const w = def.w;
  const h = def.h;
  const { nx, ny } = dims(w, h, w * 0.9);
  const nz = Math.round((w * 0.9) / PV);
  const g = new VoxelGrid();
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        const band = j === Math.floor(ny * 0.6) || j === Math.floor(ny * 0.6) + 2;
        const zig = j === Math.floor(ny * 0.6) + 1 && i % 3 === 0;
        g.set(i, j, k, band || zig ? shade(t.stone[0], 0.62) : jitter(t.stone[(i + j) % 3], i, j, k, 0.06));
      }
  // Rim and dark soil inside
  for (let i = -1; i <= nx; i++) for (let k = -1; k <= nz; k++) g.set(i, ny, k, i < 1 || i > nx - 2 || k < 1 || k > nz - 2 ? shade(t.stone[1], 0.95) : 0x3a2a18);
  mossOver(g, -1, nx, -1, nz, GROUND[def.theme].grass, 0.25, 5);
  return meshVoxels(g, { size: PV, origin: [-w / 2 + PV / 2, -h / 2 + PV / 2, -(w * 0.9) / 2 + PV / 2] });
}

/** Seesaw plank: a thick board with grain and a mossy top. */
export function seesawPlank(def: PlatformDef) {
  const rng = rngFor(def);
  const { nx, ny, nz } = dims(def.w, def.h, def.d);
  const g = new VoxelGrid();
  const paint = grain(pickc(rng, woodFor(def.theme)), Math.floor(def.x));
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) g.set(i, j, k, k === 0 || k === nz - 1 || i === 0 || i === nx - 1 ? shade(paint(i, j, k), 0.8) : paint(i, j, k));
  for (let i = 2; i < nx - 2; i += 6) for (const k of [1, nz - 2]) g.set(i, ny, k, NAIL);
  mossOver(g, 0, nx - 1, 0, nz - 1, GROUND[def.theme].grass, 0.35, 9);
  return finish(g, def.w, def.h, def.d);
}

/** The seesaw's stone fulcrum, iron axle and support pillar. */
export function seesawBase() {
  const g = new VoxelGrid();
  const stone = GROUND.ruins.stone;
  // Pillar down into the swamp
  g.cylinder(0, 0, -42, -9, 2, 2, (x, y, z) => jitter(stone[(Math.floor(y / 3) + 9) % 3], x, y, z, 0.06));
  // Tapered fulcrum
  for (let y = -9; y <= -2; y++) {
    const r = 4.4 * (1 - (y + 9) / 9) + 0.6;
    for (let x = -Math.ceil(r); x <= Math.ceil(r); x++) for (let z = -Math.ceil(r); z <= Math.ceil(r); z++) if (Math.hypot(x, z) <= r + 0.3) g.set(x, y, z, jitter(stone[1], x, y, z, 0.07));
  }
  // Axle
  for (let z = -3; z <= 3; z++) g.set(0, -1, z, METAL[Math.abs(z) === 3 ? 1 : 0]);
  return meshVoxels(g, { size: PV });
}

export type Built = THREE.BufferGeometry;
