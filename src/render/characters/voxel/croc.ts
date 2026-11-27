import { mixc, noise3, shade } from '../../voxel/VoxelGrid';
import { fur, lazyDef, part, type CharacterVoxels, type TailSeg } from './kit';

/**
 * Snapper the crocodile: speckled green hide with ridged back scutes, a plated cream belly,
 * a long snout with a zig-zag toothy grin and nostril bumps, yellow slit eyes on top of the head,
 * clawed feet and a thick spiked tail.
 */
const G = 0x4f9c3a;
const G_D = 0x36752a;
const G_L = 0x6dba4c;
const BELLY = 0xe8dea0;
const BELLY_D = 0xcdbf7c;
const MOUTH = 0x7c2428;
const TONGUE = 0xd8545e;
const TOOTH = 0xfffbea;
const CLAW = 0xefe6cc;
const IRIS = 0xf4d23a;

/** Hide: speckled with darker and lighter scales. */
const hide = (x: number, y: number, z: number) => {
  const n = noise3(x, y, z, 2.4, 3);
  const base = n > 0.7 ? G_D : n < 0.22 ? G_L : G;
  return fur(base, 0.09, 1)(x, y, z);
};

/** Belly plates: cream with darker seams every other row. */
const plates = (x: number, y: number, z: number) => fur(y % 2 === 0 ? BELLY_D : BELLY, 0.04)(x, y, z);

/** 2×2 yellow eye with a dark slit pupil on the inner side and a glint. */
const crocEye = (s: 1 | -1) =>
  part(
    (g) => {
      g.box(0, 0, 0, 1, 1, 0, IRIS);
      const inner = s > 0 ? 0 : 1;
      g.set(inner, 0, 0, 0x14100c);
      g.set(inner, 1, 0, 0x14100c);
      g.set(1 - inner, 1, 0, 0xfff8d8);
    },
    [-0.5, -0.5, 0],
  );

export const crocVoxels = lazyDef((): CharacterVoxels => {
  const leg = part((g) => {
    g.box(-1, -3, -1, 1, 0, 1, hide);
    g.box(-2, -2, -1, 2, 0, 1, hide); // chunky thigh
    g.box(-1, -5, -1, 1, -4, 1, hide);
    // Wide flat foot with three claws
    g.box(-2, -5, 0, 2, -5, 2, hide);
    g.recolor((_x, y, z, c) => (y === -5 && z >= 0 ? shade(c, 0.9) : c));
    for (const x of [-2, 0, 2]) g.set(x, -5, 3, CLAW);
  });

  const body = part((g) => {
    g.ellipsoid(0, 3.6, 0, 4.6, 4.6, 3.8, hide);
    g.ellipsoid(0, 1.6, 0.3, 4.8, 3, 4, hide);
    // Plated belly
    g.recolor((x, y, z, c) => (z >= 1.5 && Math.abs(x) <= 3 - Math.max(0, y - 5) * 0.7 && y <= 7 ? plates(x, y, z) : c));
    // Rows of raised scutes down the back
    for (let y = 0; y <= 7; y += 2)
      for (const x of [-2, 0, 2]) {
        let back = 0;
        while (back > -8 && g.has(x, y, back - 1)) back--;
        g.set(x, y, back - 1, x === 0 ? G_D : shade(G_D, 1.08));
      }
  });

  const arm = (s: 1 | -1) =>
    part((g) => {
      g.box(0, -3, -1, s, 0, 1, hide);
      g.box(0, -4, -1, s, -4, 1, (x, y, z) => shade(hide(x, y, z), 0.92));
      g.set(0, -5, 1, CLAW);
      g.set(s, -5, 1, CLAW);
      g.set(0, -5, -1, CLAW);
    });

  const head = part((g) => {
    // Broad, flat skull
    g.ellipsoid(0, 2.6, -0.5, 4.2, 2.8, 3.4, hide);
    // Long upper jaw tapering to the nose
    for (let z = 1; z <= 9; z++) {
      const w = z < 6 ? 3 : z < 8 ? 2 : 1;
      g.box(-w, 1, z, w, 2, z, hide);
      if (z < 8) g.box(-w + 1, 3, z, w - 1, 3, z, hide);
    }
    // Nostril bump at the tip
    g.box(-1, 3, 8, 1, 3, 9, hide);
    g.set(-1, 4, 9, 0x1e2a16);
    g.set(1, 4, 9, 0x1e2a16);
    g.set(0, 4, 9, G_D);
    // Lower jaw (pale underneath) with the open mouth row between the jaws
    for (let z = 0; z <= 8; z++) {
      const w = z < 6 ? 3 : 2;
      g.box(-w, -1, z, w, -1, z, (x, y, zz) => (Math.abs(x) < w ? plates(x, y, zz) : hide(x, y, zz)));
      g.box(-w + 1, 0, z, w - 1, 0, z, z > 6 ? TONGUE : MOUTH);
      // Zig-zag teeth along both sides of the grin
      if (z >= 1 && z <= 8) {
        const tooth = z % 2 === 0;
        g.set(w, 0, z, tooth ? TOOTH : MOUTH);
        g.set(-w, 0, z, tooth ? TOOTH : MOUTH);
        if (!tooth) {
          g.set(w, -1, z, TOOTH);
          g.set(-w, -1, z, TOOTH);
        }
      }
    }
    g.box(-1, 0, 9, 1, 0, 9, TOOTH);
    // Big eye bumps on top of the head
    for (const s of [1, -1]) {
      g.ellipsoid(s * 2.2, 4.8, 0.8, 1.6, 1.4, 1.5, hide);
      g.set(s * 2, 6, 0, G_D);
      g.set(s * 3, 5, 0, G_D);
    }
    // Lighter jaw line and darker cheek speckles
    g.recolor((_x, y, z, c) => (y === 1 && z >= 2 ? mixc(c, G_L, 0.35) : c));
  });

  // Thick tail tapering in three segments, ridged on top.
  const seg = (w: number, h: number, len: number, ridge: boolean): TailSeg => ({
    geo: part((g) => {
      for (let z = 0; z >= -len; z--) {
        const t = -z / len;
        const ww = Math.max(0, Math.round(w - t * 0.8));
        const hh = Math.max(0, Math.round(h - t * 0.8));
        g.box(-ww, -hh, z, ww, hh, z, (x, y, zz) => (y === -hh && Math.abs(x) < ww ? plates(x, y, zz) : hide(x, y, zz)));
        if (ridge && z % 2 === 0) g.set(0, hh + 1, z, G_D);
      }
    }),
    next: [0, 0, -len - 1],
  });

  return {
    leg: [leg, leg],
    hip: [2.6, 5.5, 0],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [5, 6.2, 0.6],
    head,
    neck: [0, 8, 0.4],
    eye: [crocEye(1), crocEye(-1)],
    eyeAt: [2.2, 5, 2.5],
    tailAt: [0, 1, -3.5],
    tail: [seg(2, 2, 5, true), seg(1, 1, 5, true), seg(1, 0, 4, true)],
  };
});
