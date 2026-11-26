import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { Rng } from '../../game/math';
import { GeoBatch, prims, trs } from '../geometry';

/**
 * Asset kit for junglerumble's soft toy art direction: a bright, cheerful palette, chunky rounded
 * primitives, and builders that bake each prop into one vertex-coloured geometry. Shapes are
 * big and simple (few, large rounded forms) so every object reads clearly and matches the
 * characters' visual language.
 */
export const PAL = {
  stone: ['#d9cdb4', '#cfc2a6', '#e2d7bf', '#c8bb9e'],
  mortar: '#b3a587',
  moss: ['#7fd34e', '#8ddc58', '#74c845', '#98e263'],
  mossDark: '#5aae3a',
  vine: '#5cb83c',
  leaf: ['#62c447', '#78d354', '#8de060', '#52b23c'],
  wood: ['#d08a4c', '#c27f45', '#da9858', '#c88548'],
  woodDark: '#9a5f32',
  rope: '#f0cf8e',
  metal: '#a9b4c2',
  metalDark: '#76839a',
  red: '#ff5a4e',
  flower: ['#ff7eb6', '#ffa0c8', '#ffffff', '#ffd84d', '#a98bff'],
};

export const pick = (rng: Rng, arr: string[]) => arr[Math.floor(rng.next() * arr.length)];

/** Unit rounded box with generous, soft bevels (blocks, planks, crates). */
export const roundBox = new RoundedBoxGeometry(1, 1, 1, 3, 0.18);
/**
 * Unit soft blob: a smooth sphere gently pushed in and out by low-frequency waves, for rocks,
 * moss cushions and foliage puffs. Smooth normals throughout, so it reads as a sculpted shape.
 */
export const lumpy = (() => {
  const g = new THREE.SphereGeometry(1, 22, 16);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + 0.07 * Math.sin(x * 2.3 + 1.1) * Math.sin(y * 2.1 + 0.4) + 0.05 * Math.sin(z * 2.7 + y * 1.3);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
})();
/** Bulging barrel body (lathe), unit height. */
export const barrelBody = (() => {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    // Bulging body with rounded rims.
    const rim = Math.min(t, 1 - t) < 0.06 ? Math.sqrt(Math.min(t, 1 - t) / 0.06) : 1;
    pts.push(new THREE.Vector2((0.4 + Math.sin(t * Math.PI) * 0.09) * (0.75 + 0.25 * rim), t - 0.5));
  }
  pts.unshift(new THREE.Vector2(0, -0.5));
  pts.push(new THREE.Vector2(0, 0.5));
  return new THREE.LatheGeometry(pts, 28);
})();
/** Cartoon explosion star for TNT decals. */
export const starburst = (() => {
  const s = new THREE.Shape();
  for (let i = 0; i < 16; i++) {
    const r = i % 2 ? 0.45 : 1;
    const a = (i / 16) * Math.PI * 2;
    if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  return new THREE.ShapeGeometry(s);
})();
export const pawPrint = (() => {
  const parts: THREE.BufferGeometry[] = [];
  const pad = new THREE.CircleGeometry(0.42, 20);
  pad.scale(1, 0.85, 1);
  pad.translate(0, -0.2, 0);
  parts.push(pad);
  for (const [x, y, r] of [[-0.42, 0.3, 0.17], [-0.15, 0.52, 0.18], [0.15, 0.52, 0.18], [0.42, 0.3, 0.17]] as const) {
    const t = new THREE.CircleGeometry(r, 14);
    t.translate(x, y, 0);
    parts.push(t);
  }
  return parts;
})();

const SMOOTH = 0;

// ───────────────────────── stone & moss ─────────────────────────

/** A few big, soft rounded stone blocks filling a w × h face (local box centred at origin). */
export function stoneBlocks(b: GeoBatch, rng: Rng, w: number, h: number, d: number, opts: { minY?: number; rowH?: [number, number]; cy?: number } = {}) {
  const [r0, r1] = opts.rowH ?? [0.9, 1.2];
  const oy = opts.cy ?? 0;
  b.add(roundBox, trs(0, oy, -0.08, 0, 0, 0, w - 0.1, h - 0.06, d - 0.2), PAL.mortar, 0, SMOOTH);
  let y = h / 2;
  let row = 0;
  const minY = opts.minY ?? -h / 2;
  while (y > minY + 0.05) {
    const rh = Math.min(rng.range(r0, r1), y - minY);
    const cy = y - rh / 2;
    let x = -w / 2 - (row % 2 ? rng.range(0.4, 0.8) : 0);
    while (x < w / 2) {
      const bw = rng.range(1.3, 2);
      const x0 = Math.max(-w / 2, x);
      const x1 = Math.min(w / 2, x + bw);
      if (x1 - x0 > 0.25) b.add(roundBox, trs((x0 + x1) / 2, cy + oy, rng.range(-0.02, 0.04), 0, 0, 0, x1 - x0 - 0.08, rh - 0.08, d), pick(rng, PAL.stone), 0, SMOOTH);
      x += bw;
    }
    y -= rh;
    row++;
  }
}

/** Thick, puffy grass cushion over a top edge, with rounded drips over the front and a few flowers. */
export function mossTop(b: GeoBatch, rng: Rng, w: number, d: number, topY: number, opts: { vines?: number; flowers?: number } = {}) {
  b.add(roundBox, trs(0, topY + 0.04, 0, 0, 0, 0, w + 0.16, 0.34, d + 0.14), PAL.moss[0], 0, SMOOTH);
  // Rounded drips of grass over the front edge
  const drips = Math.max(1, Math.round(w * (opts.vines ?? 1.4) * 0.9));
  for (let i = 0; i < drips; i++) {
    const x = -w / 2 + ((i + 0.5) / drips) * w + rng.range(-0.1, 0.1);
    const r = rng.range(0.13, 0.22);
    b.add(prims.smoothSphere, trs(x, topY - 0.1 - r * 0.6, d / 2 + 0.02, 0, 0, 0, r, r * rng.range(1.1, 1.8), r * 0.7), PAL.moss[0], 0, SMOOTH);
  }
  const flowers = Math.round(w * (opts.flowers ?? 0.5));
  for (let i = 0; i < flowers; i++) flower(b, rng, -w / 2 + rng.next() * w, topY + 0.22, rng.range(-d / 2, d / 2 - 0.2), 0.8);
}

/** Chunky five-petal flower. */
export function flower(b: GeoBatch, rng: Rng, x: number, y: number, z: number, s = 1) {
  const c = pick(rng, PAL.flower);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2;
    b.add(prims.smoothSphere, trs(x + Math.cos(a) * 0.08 * s, y, z + Math.sin(a) * 0.08 * s, 0, 0, 0, 0.075 * s, 0.04 * s, 0.075 * s), c, 0.4, SMOOTH);
  }
  b.add(prims.smoothSphere, trs(x, y + 0.02 * s, z, 0, 0, 0, 0.05 * s), '#ffd23f', 0.4, SMOOTH);
}

/** Soft rounded rock mass tapering under a floating ledge. */
export function rockUnderside(b: GeoBatch, rng: Rng, w: number, d: number, topY: number) {
  b.add(lumpy, trs(0, topY - 0.2, 0, 0, rng.next() * 3, 0, w * 0.5, 0.75, d * 0.42), '#b89a7a', 0, SMOOTH);
  b.add(lumpy, trs(rng.range(-0.2, 0.2) * w, topY - 0.9, 0, 0, rng.next() * 3, 0, w * 0.3, 0.6, d * 0.28), '#a68866', 0, SMOOTH);
}

/** Rounded temple block with a soft embossed sun disc (carve = true). */
export function glyphBlock(b: GeoBatch, rng: Rng, x: number, y: number, s: number, d: number, carve = true) {
  b.add(roundBox, trs(x, y, 0, 0, 0, 0, s - 0.06, s - 0.06, d), pick(rng, PAL.stone), 0, SMOOTH);
  if (!carve) return;
  const z = d / 2;
  b.add(prims.cylinder, trs(x, y, z, Math.PI / 2, 0, 0, s * 0.26, 0.06, s * 0.26), '#c2b393', 0, SMOOTH);
  b.add(prims.smoothSphere, trs(x, y, z + 0.03, 0, 0, 0, s * 0.12, s * 0.12, 0.05), '#e8dcc2', 0, SMOOTH);
}

// ───────────────────────── wood ─────────────────────────

/** Chunky toy crate: soft body with a thick rounded frame and one diagonal brace. Scaled by `s`. */
export function crate(b: GeoBatch, rng: Rng, s = 1, color?: string) {
  const wc = color ?? pick(rng, PAL.wood);
  b.add(roundBox, trs(0, 0, 0, 0, 0, 0, s * 0.9, s * 0.9, s * 0.9), wc, 0, SMOOTH);
  const f = s * 0.17;
  for (const z of [1, -1]) {
    const zz = (z * s) / 2 - z * 0.03;
    for (const [x, y, w, h] of [[0, s * 0.42, s, f], [0, -s * 0.42, s, f], [s * 0.42, 0, f, s], [-s * 0.42, 0, f, s]] as const)
      b.add(roundBox, trs(x, y, zz, 0, 0, 0, w, h, 0.12), PAL.woodDark, 0, SMOOTH);
    b.add(roundBox, trs(0, 0, zz, 0, 0, Math.PI / 4, s * 1.05, f * 0.9, 0.1), PAL.woodDark, 0, SMOOTH);
  }
}

/** Plump barrel with two thick soft hoops. */
export function barrel(b: GeoBatch, rng: Rng, s = 1, color?: string, axis: 'y' | 'z' = 'y') {
  const r = axis === 'z' ? Math.PI / 2 : 0;
  b.add(barrelBody, trs(0, 0, 0, r, 0, 0, s, s, s), color ?? pick(rng, PAL.wood), 0, SMOOTH);
  for (const y of [-0.3, 0.3]) {
    const m = axis === 'z' ? trs(0, 0, y * s, 0, 0, 0, s * 0.46, s * 0.46, s * 0.4) : trs(0, y * s, 0, Math.PI / 2, 0, 0, s * 0.46, s * 0.46, s * 0.4);
    b.add(prims.torus, m, PAL.woodDark, 0, SMOOTH);
  }
}

/** Soft plank with chunky rope lashings at both ends. */
export function beam(b: GeoBatch, rng: Rng, w: number, h: number, d: number) {
  b.add(roundBox, trs(0, 0, 0, 0, 0, 0, w, h, d), pick(rng, PAL.wood), 0, SMOOTH);
  for (const s of [-1, 1])
    for (const dx of [-0.09, 0.09])
      b.add(prims.torus, trs(s * (w / 2 - 0.3) + dx, 0, 0, 0, Math.PI / 2, 0, h * 0.6, h * 0.6, d * 0.55), PAL.rope, 0, SMOOTH);
}

/** Rounded log along x: soft bark body, pale end caps with a single growth ring. */
export function log(b: GeoBatch, rng: Rng, length: number, r: number) {
  b.add(prims.cylinder, trs(0, 0, 0, 0, 0, Math.PI / 2, r, length - r * 0.3, r), pick(rng, ['#a96a3c', '#9c6236']), 0, SMOOTH);
  for (const s of [-1, 1]) {
    b.add(prims.smoothSphere, trs((s * (length - r * 0.3)) / 2, 0, 0, 0, 0, 0, r * 0.22, r * 0.98, r * 0.98), '#f0c98c', 0, SMOOTH);
    b.add(prims.torus, trs((s * (length - r * 0.3)) / 2 + s * r * 0.17, 0, 0, 0, Math.PI / 2, 0, r * 0.5, r * 0.5, 0.12), '#d9aa6c', 0, SMOOTH);
  }
}

export function rope(b: GeoBatch, a: THREE.Vector3, c: THREE.Vector3, r = 0.035) {
  const dir = c.clone().sub(a);
  const len = dir.length();
  const m = new THREE.Matrix4().compose(a.clone().add(c).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()), new THREE.Vector3(r, len, r));
  b.add(prims.cylinder, m, PAL.rope, 0, SMOOTH);
}

// ───────────────────────── plants & props ─────────────────────────

export function fern(b: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number) {
  const n = 6 + rng.int(0, 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.next() * 0.4;
    b.add(prims.frond, trs(x, y, z, rng.range(-0.6, -0.25), a, 0, s, s * rng.range(0.8, 1.1), s), pick(rng, PAL.leaf), 0.9, SMOOTH);
  }
}

/** Puffy bush: a cluster of soft round blobs, lighter on top. */
export function bush(b: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number) {
  const base = pick(rng, PAL.leaf);
  const n = 4 + rng.int(0, 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.next();
    const r = s * rng.range(0.32, 0.45);
    b.add(lumpy, trs(x + Math.cos(a) * s * 0.35, y + r * 0.8, z + Math.sin(a) * s * 0.25, 0, rng.next() * 3, 0, r), base, 0.25, SMOOTH);
  }
  b.add(lumpy, trs(x, y + s * 0.65, z, 0, rng.next() * 3, 0, s * 0.42), PAL.moss[3], 0.35, SMOOTH);
}

/** Smooth, chunky boulder with an optional grass cap. */
export function boulder(b: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number, mossy = true) {
  b.add(lumpy, trs(x, y + s * 0.45, z, rng.next() * 0.3, rng.next() * 3, 0, s, s * 0.78, s * 0.85), pick(rng, PAL.stone), 0, SMOOTH);
  if (mossy) b.add(lumpy, trs(x - s * 0.1, y + s * 0.95, z, 0, rng.next() * 3, 0, s * 0.72, s * 0.2, s * 0.62), pick(rng, PAL.moss), 0, SMOOTH);
}

export { GeoBatch, trs };
