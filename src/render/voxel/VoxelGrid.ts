import * as THREE from 'three';

/**
 * Sparse voxel grid and mesher: the building block for every model in the game.
 *
 * Voxels live at integer coordinates; voxel (i, j, k) is a cube of edge `size` centred on
 * (i, j, k) * size (+ origin). Each voxel stores a 24-bit sRGB colour and a 4-bit sway weight
 * (for foliage blowing in the wind). The mesher emits only exposed faces and bakes classic
 * per-vertex block ambient occlusion into the vertex colours, which is what gives the blocks
 * their crisp, detailed look.
 */

const BIAS = 1024;
const SPAN = 2048;
const key = (x: number, y: number, z: number) => ((x + BIAS) * SPAN + (y + BIAS)) * SPAN + (z + BIAS);

export type ColorFn = (x: number, y: number, z: number) => number | null;
export type Paint = number | ColorFn;

/** Integer hash in [0, 1) for stable per-voxel noise. */
export function hash3(x: number, y: number, z: number, seed = 0) {
  let h = (x * 374761393 + y * 668265263 + z * 2147483647 + seed * 144665) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth 3D value noise in [0, 1), period `scale` voxels. */
export function noise3(x: number, y: number, z: number, scale: number, seed = 0) {
  const fx = x / scale;
  const fy = y / scale;
  const fz = z / scale;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const ty = fy - iy;
  const tz = fz - iz;
  const sx = tx * tx * (3 - 2 * tx);
  const sy = ty * ty * (3 - 2 * ty);
  const sz = tz * tz * (3 - 2 * tz);
  const h = (a: number, b: number, c: number) => hash3(ix + a, iy + b, iz + c, seed);
  const l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(
    l(l(h(0, 0, 0), h(1, 0, 0), sx), l(h(0, 1, 0), h(1, 1, 0), sx), sy),
    l(l(h(0, 0, 1), h(1, 0, 1), sx), l(h(0, 1, 1), h(1, 1, 1), sx), sy),
    sz,
  );
}

export const hex = (c: string | number) => (typeof c === 'number' ? c : parseInt(c.replace('#', ''), 16));

/** Multiply a colour's brightness (k > 1 lightens). */
export function shade(c: number, k: number) {
  const r = Math.min(255, Math.max(0, Math.round(((c >> 16) & 255) * k)));
  const g = Math.min(255, Math.max(0, Math.round(((c >> 8) & 255) * k)));
  const b = Math.min(255, Math.max(0, Math.round((c & 255) * k)));
  return (r << 16) | (g << 8) | b;
}

/** Blend two colours. */
export function mixc(a: number, b: number, t: number) {
  const m = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

/**
 * Strength of the per-block brightness jitter. Kept subtle: strong random noise on every block
 * reads as visual static and is tiring to look at.
 */
const JITTER = 0.35;

/** Colour with a stable, subtle per-voxel brightness jitter (the "texture" of every block). */
export const jitter = (c: number, x: number, y: number, z: number, amt = 0.08, seed = 0) => shade(c, 1 + (hash3(x, y, z, seed) * 2 - 1) * amt * JITTER);

export class VoxelGrid {
  readonly map = new Map<number, number>();
  minX = Infinity;
  minY = Infinity;
  minZ = Infinity;
  maxX = -Infinity;
  maxY = -Infinity;
  maxZ = -Infinity;

  set(x: number, y: number, z: number, color: number, sway = 0) {
    x = Math.round(x);
    y = Math.round(y);
    z = Math.round(z);
    this.map.set(key(x, y, z), (color & 0xffffff) | ((Math.min(15, Math.max(0, Math.round(sway * 15))) & 15) << 24) | (1 << 28));
    if (x < this.minX) this.minX = x;
    if (y < this.minY) this.minY = y;
    if (z < this.minZ) this.minZ = z;
    if (x > this.maxX) this.maxX = x;
    if (y > this.maxY) this.maxY = y;
    if (z > this.maxZ) this.maxZ = z;
  }

  /** Set the voxel and its mirror across x = 0. */
  sym(x: number, y: number, z: number, color: number, sway = 0) {
    this.set(x, y, z, color, sway);
    this.set(-x, y, z, color, sway);
  }

  get(x: number, y: number, z: number) {
    return this.map.get(key(Math.round(x), Math.round(y), Math.round(z)));
  }

  has(x: number, y: number, z: number) {
    return this.map.has(key(Math.round(x), Math.round(y), Math.round(z)));
  }

  /** Colour of a voxel (or -1 when empty). */
  color(x: number, y: number, z: number) {
    const v = this.get(x, y, z);
    return v === undefined ? -1 : v & 0xffffff;
  }

  delete(x: number, y: number, z: number) {
    this.map.delete(key(Math.round(x), Math.round(y), Math.round(z)));
  }

  /** Recolour an existing voxel only. */
  paint(x: number, y: number, z: number, color: number) {
    const v = this.get(x, y, z);
    if (v !== undefined) this.map.set(key(Math.round(x), Math.round(y), Math.round(z)), (v & ~0xffffff) | (color & 0xffffff));
  }

  private put(x: number, y: number, z: number, paint: Paint, sway: number) {
    const c = typeof paint === 'number' ? paint : paint(x, y, z);
    if (c !== null && c >= 0) this.set(x, y, z, c, sway);
  }

  /** Axis-aligned box, inclusive bounds. */
  box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, paint: Paint, sway = 0) {
    for (let x = Math.round(Math.min(x0, x1)); x <= Math.round(Math.max(x0, x1)); x++)
      for (let y = Math.round(Math.min(y0, y1)); y <= Math.round(Math.max(y0, y1)); y++)
        for (let z = Math.round(Math.min(z0, z1)); z <= Math.round(Math.max(z0, z1)); z++) this.put(x, y, z, paint, sway);
  }

  /** Ellipsoid centred at (cx, cy, cz) with radii (rx, ry, rz). */
  ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, paint: Paint, sway = 0) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
        for (let z = Math.floor(cz - rz); z <= Math.ceil(cz + rz); z++) {
          const dx = (x - cx) / (rx + 0.35);
          const dy = (y - cy) / (ry + 0.35);
          const dz = (z - cz) / (rz + 0.35);
          if (dx * dx + dy * dy + dz * dz <= 1) this.put(x, y, z, paint, sway);
        }
  }

  /** Vertical cylinder (axis y) from y0 to y1, radius tapering from r0 to r1. */
  cylinder(cx: number, cz: number, y0: number, y1: number, r0: number, r1: number, paint: Paint, sway = 0, rz?: number) {
    for (let y = Math.round(y0); y <= Math.round(y1); y++) {
      const t = y1 === y0 ? 0 : (y - y0) / (y1 - y0);
      const r = r0 + (r1 - r0) * t;
      const rzz = rz === undefined ? r : rz * (r / Math.max(0.001, r0));
      for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++)
        for (let z = Math.floor(cz - rzz); z <= Math.ceil(cz + rzz); z++) {
          const dx = (x - cx) / (r + 0.35);
          const dz = (z - cz) / (rzz + 0.35);
          if (dx * dx + dz * dz <= 1) this.put(x, y, z, paint, sway);
        }
    }
  }

  /** Thick 3D line (capsule) between two points. */
  line(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number, paint: Paint, sway = 0) {
    const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const steps = Math.max(1, Math.ceil(len * 2));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t;
      const z = z0 + (z1 - z0) * t;
      if (r <= 0.5) this.put(Math.round(x), Math.round(y), Math.round(z), paint, sway);
      else this.ellipsoid(x, y, z, r - 0.35, r - 0.35, r - 0.35, paint, sway);
    }
  }

  /** Recolour every voxel by a function of its position and current colour. */
  recolor(fn: (x: number, y: number, z: number, c: number) => number) {
    for (const [k, v] of this.map) {
      const z = (k % SPAN) - BIAS;
      const y = (Math.floor(k / SPAN) % SPAN) - BIAS;
      const x = Math.floor(k / (SPAN * SPAN)) - BIAS;
      this.map.set(k, (v & ~0xffffff) | (fn(x, y, z, v & 0xffffff) & 0xffffff));
    }
  }

  forEach(fn: (x: number, y: number, z: number, c: number) => void) {
    for (const [k, v] of this.map) {
      const z = (k % SPAN) - BIAS;
      const y = (Math.floor(k / SPAN) % SPAN) - BIAS;
      const x = Math.floor(k / (SPAN * SPAN)) - BIAS;
      fn(x, y, z, v & 0xffffff);
    }
  }

  /** Top-most filled y in a column, or null. */
  topAt(x: number, z: number, fromY = this.maxY) {
    for (let y = fromY; y >= this.minY; y--) if (this.has(x, y, z)) return y;
    return null;
  }

  get size() {
    return this.map.size;
  }
}

export interface MeshOptions {
  /** Edge length of one voxel in world units. */
  size: number;
  /** World offset of voxel (0, 0, 0)'s centre. */
  origin?: [number, number, number];
  /** Skip faces that can never be seen from the side-on camera (pointing away, -z). */
  skipBack?: boolean;
  /** Skip downward faces. */
  skipBottom?: boolean;
  /** Extra occupancy outside the grid (e.g. the solid inside of the ground), for culling and AO. */
  solid?: (x: number, y: number, z: number) => boolean;
  /** Drop faces whose voxel centre is below this world y (hidden under the water). */
  minY?: number;
  /** AO strength 0..1. */
  ao?: number;
}

// sRGB byte → linear float, so vertex colours match the colour-managed hex colours.
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) LIN[i] = new THREE.Color().setRGB(i / 255, 0, 0, THREE.SRGBColorSpace).r;

// Face table: normal, the two in-plane tangent axes, and the four corners (in u, v).
const FACES = [
  { n: [1, 0, 0], u: [0, 1, 0], v: [0, 0, 1] },
  { n: [-1, 0, 0], u: [0, 0, 1], v: [0, 1, 0] },
  { n: [0, 1, 0], u: [0, 0, 1], v: [1, 0, 0] },
  { n: [0, -1, 0], u: [1, 0, 0], v: [0, 0, 1] },
  { n: [0, 0, 1], u: [1, 0, 0], v: [0, 1, 0] },
  { n: [0, 0, -1], u: [0, 1, 0], v: [1, 0, 0] },
] as const;
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
] as const;
// Gentle block AO: enough to read the shapes without harsh dark creases.
const AO_LEVELS = [0.74, 0.83, 0.92, 1];

/** Builds an indexed, vertex-coloured BufferGeometry of the grid's exposed faces. */
export function meshVoxels(grid: VoxelGrid, opts: MeshOptions): THREE.BufferGeometry {
  const s = opts.size;
  const [ox, oy, oz] = opts.origin ?? [0, 0, 0];
  const aoK = opts.ao ?? 1;
  const solid = opts.solid;
  const map = grid.map;
  const occ = (x: number, y: number, z: number) => map.has(key(x, y, z)) || (solid ? solid(x, y, z) : false);

  const pos: number[] = [];
  const nor: number[] = [];
  const col: number[] = [];
  const sway: number[] = [];
  const idx: number[] = [];
  let vi = 0;
  const minYIdx = opts.minY === undefined ? -Infinity : (opts.minY - oy) / s;

  for (const [k, v] of map) {
    const z = (k % SPAN) - BIAS;
    const y = (Math.floor(k / SPAN) % SPAN) - BIAS;
    const x = Math.floor(k / (SPAN * SPAN)) - BIAS;
    if (y < minYIdx) continue;
    const r = LIN[(v >> 16) & 255];
    const g = LIN[(v >> 8) & 255];
    const b = LIN[v & 255];
    const sw = ((v >> 24) & 15) / 15;
    for (let f = 0; f < 6; f++) {
      const F = FACES[f];
      if (f === 5 && opts.skipBack) continue;
      if (f === 3 && opts.skipBottom) continue;
      const nx = x + F.n[0];
      const ny = y + F.n[1];
      const nz = z + F.n[2];
      if (occ(nx, ny, nz)) continue;
      const ao: number[] = [];
      for (let c = 0; c < 4; c++) {
        const [cu, cv] = CORNERS[c];
        const ux = F.u[0] * cu;
        const uy = F.u[1] * cu;
        const uz = F.u[2] * cu;
        const vx = F.v[0] * cv;
        const vy = F.v[1] * cv;
        const vz = F.v[2] * cv;
        const s1 = occ(nx + ux, ny + uy, nz + uz) ? 1 : 0;
        const s2 = occ(nx + vx, ny + vy, nz + vz) ? 1 : 0;
        const cc = occ(nx + ux + vx, ny + uy + vy, nz + uz + vz) ? 1 : 0;
        const level = s1 && s2 ? 0 : 3 - (s1 + s2 + cc);
        const a = 1 - (1 - AO_LEVELS[level]) * aoK;
        ao.push(a);
        pos.push(
          ox + (x + (F.n[0] + ux + vx) * 0.5) * s,
          oy + (y + (F.n[1] + uy + vy) * 0.5) * s,
          oz + (z + (F.n[2] + uz + vz) * 0.5) * s,
        );
        nor.push(F.n[0], F.n[1], F.n[2]);
        col.push(r * a, g * a, b * a);
        sway.push(sw);
      }
      // Flip the quad diagonal so AO gradients interpolate without seams.
      if (ao[0] + ao[2] > ao[1] + ao[3]) idx.push(vi + 1, vi + 2, vi + 3, vi + 1, vi + 3, vi);
      else idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3);
      vi += 4;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(nor.map((n) => n * 127)), 3, true));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  geo.setIndex(vi > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}
