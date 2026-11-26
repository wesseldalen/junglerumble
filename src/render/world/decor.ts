import type * as THREE from 'three';
import type { LevelDef } from '../../game/level/types';
import { createRng, type Rng } from '../../game/math';
import { PAL, boulder, bush, fern, flower, lumpy, pick, roundBox } from '../assets/kit';
import * as THREE_RT from 'three';
import { GeoBatch, prims, trs } from '../geometry';

/**
 * All scenery, modelled in the same soft toy style as the characters and built in 40 m chunks:
 *  - near: grassy banks with bushes, ferns, boulders, flowers and toadstools, plus foreground silhouettes;
 *  - mid: rounded jungle trees, palms and giant mushrooms on rolling hills;
 *  - far: big soft hills, rounded temple ruins and cliffs with stylised waterfalls;
 *  - sky: puffy clouds.
 * Fog fades each layer towards the sky colour for depth. One baked mesh per material per chunk.
 */
export type DecorKind = 'solid' | 'glow' | 'falls';
export interface DecorChunk {
  x0: number;
  x1: number;
  meshes: { geo: THREE.BufferGeometry; kind: DecorKind }[];
}

export const CHUNK_SIZE = 40;

export function chunkStarts(level: LevelDef) {
  const out: number[] = [];
  for (let x0 = level.sections[0].startX - 80; x0 < level.length + 80; x0 += CHUNK_SIZE) out.push(x0);
  return out;
}

function makeGroundSampler(level: LevelDef) {
  const columns = level.platforms.filter((p) => p.h > 3 && p.behavior.type === 'static');
  return (x: number, reach = 2): number | null => {
    let best: number | null = null;
    for (const p of columns) {
      if (x > p.x - p.w / 2 - reach && x < p.x + p.w / 2 + reach) {
        const top = p.y + p.h / 2;
        best = best === null ? top : Math.max(best, top);
      }
    }
    return best;
  };
}

function toadstool(b: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number) {
  b.add(prims.taper, trs(x, y + s * 0.45, z, 0, 0, rng.range(-0.1, 0.1), s * 0.16, s * 0.9, s * 0.16), '#f3ead8', 0, 0.02);
  b.add(prims.halfSphere, trs(x, y + s * 0.85, z, 0, 0, 0, s * 0.5, s * 0.38, s * 0.5), PAL.red, 0, 0.02);
  for (let i = 0; i < 4; i++) {
    const a = rng.next() * Math.PI * 2;
    b.add(prims.smoothSphere, trs(x + Math.cos(a) * s * 0.28, y + s * 1.05, z + Math.sin(a) * s * 0.28, 0, 0, 0, s * 0.08, s * 0.03, s * 0.08), '#fffaf0', 0, 0.02);
  }
}

/** A grassy, mossy bank rising out of the swamp to sit just below the path. */
function bank(b: GeoBatch, rng: Rng, x: number, z: number, waterY: number, topY: number, w: number) {
  const h = Math.max(0.6, topY - waterY + 1);
  b.add(lumpy, trs(x, waterY - 0.5 + h * 0.45, z, 0, rng.next() * 3, 0, w, h * 0.55, w * 0.7), pick(rng, PAL.stone), 0, 0.02);
  b.add(lumpy, trs(x, waterY - 0.4 + h * 0.85, z, 0, rng.next() * 3, 0, w * 0.9, h * 0.22, w * 0.62), pick(rng, PAL.moss), 0, 0.02);
  return waterY - 0.5 + h;
}

/** Lower-resolution soft blob for distant scenery. */
const blobLo = (() => {
  const g = new THREE_RT.SphereGeometry(1, 14, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const k = 1 + 0.06 * Math.sin(x * 2.6 + 0.7) * Math.sin(y * 2.2 + 1.9) + 0.04 * Math.sin(z * 3.1);
    p.setXYZ(i, x * k, y * k, z * k);
  }
  g.computeVertexNormals();
  return g;
})();

const TREE_GREENS = ['#5cbf48', '#4fb24a', '#6ccb50', '#45a656', '#7ad35a'];
const TRUNK = ['#b47a4a', '#a86f44', '#c0885a'];

/** Round "lollipop cluster" jungle tree: tapered trunk, a couple of branches, puffy canopy. */
function roundTree(b: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number, lo = false) {
  const blob = lo ? blobLo : lumpy;
  const h = s * rng.range(2.6, 3.4);
  const trunk = pick(rng, TRUNK);
  b.add(prims.taper, trs(x, y + h / 2, z, 0, 0, rng.range(-0.06, 0.06), s * 0.22, h, s * 0.22), trunk);
  b.add(prims.smoothSphere, trs(x, y + 0.1, z, 0, 0, 0, s * 0.42, s * 0.25, s * 0.42), trunk);
  const green = pick(rng, TREE_GREENS);
  const n = 4 + rng.int(0, 2);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.next();
    const r = s * rng.range(0.75, 1.05);
    b.add(blob, trs(x + Math.cos(a) * s * 0.8, y + h + rng.range(-0.3, 0.4) * s, z + Math.sin(a) * s * 0.5, 0, rng.next() * 3, 0, r, r * 0.85, r), green, 0.15);
  }
  b.add(blob, trs(x, y + h + s * 0.75, z, 0, rng.next() * 3, 0, s * 1.1, s * 0.9, s), green, 0.2);
}

/** Palm: segmented curved trunk with chunky drooping fronds and a few coconuts. */
function palm(b: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number) {
  const segs = 7;
  const lean = rng.range(-0.35, 0.35);
  let px = x;
  let py = y;
  for (let i = 0; i < segs; i++) {
    const t = i / segs;
    const r = s * (0.2 - t * 0.07);
    b.add(prims.smoothSphere, trs(px, py + s * 0.28, z, 0, 0, -lean * t, r * 1.15, s * 0.36, r * 1.15), i % 2 ? '#c99561' : '#b88552');
    px += Math.sin(lean * t) * s * 0.5;
    py += s * 0.5;
  }
  const green = pick(rng, TREE_GREENS);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rng.next() * 0.3;
    b.add(prims.frond, trs(px, py + s * 0.2, z, rng.range(-0.35, -0.1), a, 0, s * 2.6, s * 2.4, s * 2.6), green, 0.8);
  }
  for (let i = 0; i < 3; i++) b.add(prims.smoothSphere, trs(px + rng.range(-0.2, 0.2) * s, py, z + rng.range(-0.2, 0.2) * s, 0, 0, 0, s * 0.14), '#8a5a33');
}

/** Giant toy mushroom for the background. */
function giantMushroom(b: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number) {
  const cap = pick(rng, ['#ff6b5e', '#ff8a5c', '#c88cff', '#ff7fa8']);
  b.add(prims.taper, trs(x, y + s, z, 0, 0, rng.range(-0.1, 0.1), s * 0.28, s * 2, s * 0.28), '#fff1dc');
  b.add(prims.halfSphere, trs(x, y + s * 1.9, z, 0, 0, 0, s * 1.1, s * 0.8, s * 1.1), cap);
  b.add(prims.cylinder, trs(x, y + s * 1.9, z, 0, 0, 0, s * 1.05, 0.08 * s, s * 1.05), '#ffe8cc');
  for (let i = 0; i < 6; i++) {
    const a = rng.next() * Math.PI * 2;
    const r = rng.range(0.3, 0.8);
    const yy = Math.sqrt(1 - r * r) * 0.8 * s;
    b.add(prims.smoothSphere, trs(x + Math.cos(a) * r * s * 1.1, y + s * 1.9 + yy, z + Math.sin(a) * r * s * 1.1, 0, 0, 0, s * 0.17, s * 0.06, s * 0.17), '#fffaf0');
  }
}

/** Rounded stepped temple: soft sandstone tiers, a dark arched doorway and grassy caps. */
function temple(b: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number) {
  const stone = pick(rng, ['#e8d4ad', '#dfc9a0', '#efdcb8']);
  const tiers = 4;
  let ty = y;
  for (let i = 0; i < tiers; i++) {
    const w = s * (4 - i * 0.8);
    const h = s * 0.9;
    b.add(roundBox, trs(x, ty + h / 2, z, 0, 0, 0, w, h, w * 0.7), stone);
    b.add(roundBox, trs(x, ty + h + 0.05 * s, z, 0, 0, 0, w * 1.02, 0.22 * s, w * 0.72), '#7fcf52');
    ty += h;
  }
  // Shrine and doorway
  b.add(roundBox, trs(x, ty + s * 0.6, z, 0, 0, 0, s * 1.2, s * 1.2, s * 1.1), stone);
  b.add(prims.halfSphere, trs(x, ty + s * 1.2, z, 0, 0, 0, s * 0.7, s * 0.5, s * 0.6), '#7fcf52');
  b.add(roundBox, trs(x, ty + s * 0.45, z + s * 0.5, 0, 0, 0, s * 0.5, s * 0.8, 0.2 * s), '#6a5844');
  // Arched doorway at the base and round windows on the tiers
  b.add(roundBox, trs(x, y + s * 0.5, z + s * 1.36, 0, 0, 0, s * 0.8, s * 1, 0.2 * s), '#6a5844');
  for (const dx of [-1, 1]) b.add(prims.cylinder, trs(x + dx * s * 1.1, y + s * 1.35, z + s * 1.12, Math.PI / 2, 0, 0, s * 0.2, 0.2 * s, s * 0.2), '#8a7458');
}

/** Rounded cliff with a stylised waterfall (the falls strip goes to its own animated mesh). */
function waterfallCliff(b: GeoBatch, falls: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number) {
  const rock = pick(rng, ['#c9b391', '#bfa886']);
  const h = s * rng.range(3, 4);
  b.add(blobLo, trs(x - s * 1.3, y + h * 0.45, z, 0, 0, 0, s * 1.5, h * 0.55, s), rock);
  b.add(blobLo, trs(x + s * 1.3, y + h * 0.4, z, 0, 0, 0, s * 1.4, h * 0.5, s), rock);
  b.add(blobLo, trs(x, y + h * 0.35, z - s * 0.6, 0, 0, 0, s * 1.3, h * 0.55, s), rock);
  for (const dx of [-1.3, 1.3]) b.add(blobLo, trs(x + dx * s, y + h * (dx < 0 ? 0.98 : 0.88), z, 0, rng.next() * 3, 0, s * 1.4, s * 0.35, s * 0.9), '#6cc94c');
  for (const dx of [-1.9, -0.9, 1, 1.8]) roundTree(b, rng, x + dx * s, y + h * 0.95, z - s * 0.3, s * 0.4, true);
  // The falls: a rounded ribbon dropping from the lip to the pool, plus foam puffs.
  const fw = s * 0.9;
  const strip = new THREE_RT.CylinderGeometry(1, 1, 1, 16, 1, true, -Math.PI / 2, Math.PI);
  falls.add(strip, trs(x, y + h * 0.42, z + s * 0.35, 0, 0, 0, fw * 0.5, h * 0.84, s * 0.35), '#ffffff');
  for (let i = 0; i < 5; i++) b.add(prims.smoothSphere, trs(x + rng.range(-0.5, 0.5) * fw, y + rng.range(0, 0.3) * s, z + s * 0.6, 0, 0, 0, s * rng.range(0.25, 0.4)), '#f4fbff');
}

/** Puffy cartoon cloud. */
function cloud(b: GeoBatch, rng: Rng, x: number, y: number, z: number, s: number) {
  const n = 4 + rng.int(0, 2);
  for (let i = 0; i < n; i++) {
    const dx = (i - (n - 1) / 2) * s * 0.8;
    const r = s * (0.6 + Math.sin((i / (n - 1)) * Math.PI) * 0.5) * rng.range(0.9, 1.1);
    b.add(blobLo, trs(x + dx, y + r * 0.3, z, 0, 0, 0, r, r * 0.8, r * 0.7), '#ffffff');
  }
  b.add(blobLo, trs(x, y, z, 0, 0, 0, s * (n * 0.45), s * 0.45, s * 0.6), '#f2f8ff');
}

export function buildDecorChunk(level: LevelDef, x0: number, density: number): DecorChunk {
  const x1 = x0 + CHUNK_SIZE;
  const groundAt = makeGroundSampler(level);
  const waterY = level.waterY;
  const rng = createRng(Math.floor(x0 * 131 + 7));
  const b = new GeoBatch();
  const glow = new GeoBatch();
  const falls = new GeoBatch();
  const inTheme = (x: number, theme: string) => level.sections.some((s) => s.theme === theme && x >= s.startX && x < s.endX);
  const every = (step: number, fn: (x: number) => void) => {
    const s = step / density;
    for (let x = x0 + rng.next() * s; x < x1; x += s * rng.range(0.7, 1.3)) fn(x);
  };

  // Near background: banks topped with jungle plants
  every(3.2, (x) => {
    const g = groundAt(x, 3);
    const z = rng.range(-11, -4.5);
    const target = g === null || inTheme(x, 'canopy') ? waterY + rng.range(0.2, 1) : g - rng.range(0.4, 1.4);
    const top = bank(b, rng, x, z, waterY, target, rng.range(2, 3.4));
    const r = rng.next();
    if (r < 0.32) fern(b, rng, x, top - 0.1, z + 0.5, rng.range(1.3, 2));
    else if (r < 0.55) bush(b, rng, x, top - 0.2, z + 0.5, rng.range(0.9, 1.4));
    else if (r < 0.7) boulder(b, rng, x, top - 0.3, z + 0.4, rng.range(0.6, 1.1));
    else if (r < 0.85) for (let i = 0; i < 4; i++) flower(b, rng, x + rng.range(-0.8, 0.8), top + 0.1, z + 0.8 + rng.range(-0.4, 0.4), 1.6);
    else toadstool(b, rng, x, top - 0.1, z + 0.6, rng.range(0.8, 1.4));
    if (inTheme(x, 'deep') && rng.chance(0.4)) {
      for (let i = 0; i < 3; i++) glow.add(prims.smoothSphere, trs(x + rng.range(-0.6, 0.6), top + rng.range(0.4, 1.2), z + 1, 0, 0, 0, 0.1), pick(rng, ['#ffd24a', '#7affb8', '#ff8ad0']), 0, 0);
    }
  });

  // Foreground: soft silhouettes low in front of the camera
  every(7, (x) => {
    const z = rng.range(4.5, 8);
    const g = groundAt(x);
    // Kept low along the bottom edge so it frames the view without covering the track.
    const y = g === null || inTheme(x, 'canopy') ? waterY - 0.5 : Math.min(g, 2) - rng.range(3.5, 5);
    if (rng.chance(0.55)) fern(b, rng, x, y, z, rng.range(1.8, 2.6));
    else bush(b, rng, x, y - 0.6, z, rng.range(1.6, 2.2));
    if (rng.chance(0.4)) flower(b, rng, x + rng.range(-1.5, 1.5), y + 1.2, z, 2.2);
  });

  // Mid layer: rolling hills with round trees, palms and giant mushrooms
  every(5, (x) => {
    const z = rng.range(-26, -17);
    const baseY = waterY - 0.6;
    b.add(blobLo, trs(x, baseY, z, 0, rng.next() * 3, 0, rng.range(4, 6), rng.range(2, 3.4), 3), pick(rng, ['#6fc84c', '#62bd4a', '#7ccf55']));
    const top = baseY + 1.6;
    const r = rng.next();
    if (r < 0.5) roundTree(b, rng, x, top, z, rng.range(1.2, 1.7));
    else if (r < 0.75) palm(b, rng, x, top, z, rng.range(1.1, 1.4));
    else if (r < 0.9) giantMushroom(b, rng, x, top, z, rng.range(1.4, 2.2));
    else bush(b, rng, x, top, z + 1, rng.range(2, 3));
  });

  // Far layer: big soft hills, then temples and waterfalls in front of them
  every(14, (x) => {
    const z = rng.range(-85, -70);
    b.add(blobLo, trs(x, waterY - 2, z, 0, rng.next() * 3, 0, rng.range(14, 20), rng.range(9, 15), 8), pick(rng, ['#78c35e', '#6ab866', '#86cc66']));
  });
  every(22, (x) => {
    const z = rng.range(-55, -45);
    const r = rng.next();
    if (r < 0.4) temple(b, rng, x, waterY, z, rng.range(2.2, 3));
    else if (r < 0.75) waterfallCliff(b, falls, rng, x, waterY - 1, z, rng.range(3, 4));
    else for (let i = 0; i < 3; i++) roundTree(b, rng, x + i * 4 - 4, waterY + 1, z + rng.range(-2, 2), rng.range(2, 2.8), true);
    b.add(blobLo, trs(x, waterY - 1.5, z + 2, 0, 0, 0, rng.range(9, 12), 3, 5), pick(rng, ['#6fc84c', '#79cf55']));
  });

  // Sky: drifting puffy clouds
  every(26, (x) => cloud(b, rng, x, rng.range(22, 38), rng.range(-150, -120), rng.range(3, 5)));

  const meshes: DecorChunk['meshes'] = [];
  const solid = b.build();
  if (solid) meshes.push({ geo: solid, kind: 'solid' });
  const glowGeo = glow.build();
  if (glowGeo) meshes.push({ geo: glowGeo, kind: 'glow' });
  const fallsGeo = falls.build();
  if (fallsGeo) meshes.push({ geo: fallsGeo, kind: 'falls' });
  return { x0, x1, meshes };
}
