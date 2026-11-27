import { mixc, noise3, shade } from '../../voxel/VoxelGrid';
import { eyeGeo, fur, lazyDef, part, strand, type CharacterVoxels, type TailSeg } from './kit';

/**
 * Pebble the otter: sleek chocolate fur, a cream face, throat and chest, pale brows, a big dark
 * nose on a broad whiskered muzzle, small round ears, dark webbed paws and a thick tapering
 * rudder of a tail.
 */
const BR = 0x7b4a2b;
const BR_D = 0x5c341d;
const BR_L = 0x94603a;
const CREAM = 0xecd6ae;
const CREAM_D = 0xd8bd92;
const NOSE = 0x2a1913;
const PAW = 0x4a2a19;
const WHISKER = 0xd9cdb8;
const EYE = 0x100c0c;

/** Sleek, slightly streaky fur (wet-look streaks run vertically). */
const coat = (x: number, y: number, z: number) => {
  const n = noise3(x * 2, y * 0.6, z * 2, 3, 11);
  const base = n > 0.7 ? BR_D : n < 0.22 ? BR_L : BR;
  return fur(base, 0.07, 2)(x, y, z);
};

export const otterVoxels = lazyDef((): CharacterVoxels => {
  const leg = part((g) => {
    g.box(-1, -3, -1, 1, 0, 1, coat);
    g.box(-1, -4, -1, 1, -4, 0, coat);
    // Dark webbed foot: spread toes with webbing between them
    g.box(-1, -5, -1, 1, -5, 2, fur(PAW, 0.06));
    for (const x of [-1, 1]) g.set(x, -5, 3, shade(PAW, 0.85));
    g.set(0, -5, 3, shade(PAW, 1.2));
  });

  const body = part((g) => {
    // Long, sleek torso
    g.ellipsoid(0, 3.8, 0, 3.8, 4.6, 3.3, coat);
    g.ellipsoid(0, 1.6, 0, 4.2, 2.9, 3.6, coat);
    // Cream chest and belly blaze
    g.recolor((x, y, z, c) => {
      const w = y > 4 ? 2.6 : 2;
      return z >= 1 && Math.abs(x) <= w && y >= 1 ? fur(y > 5 ? CREAM : CREAM_D, 0.05)(x, y, z) : c;
    });
    // Darker saddle along the spine
    g.recolor((x, _y, z, c) => (z <= -2 && Math.abs(x) <= 1 ? shade(c, 0.85) : c));
  });

  const arm = (s: 1 | -1) =>
    part((g) => {
      g.box(0, -3, -1, s, 0, 0, coat);
      g.box(0, -4, -1, s, -4, 0, fur(PAW, 0.06));
      g.set(0, -5, 0, shade(PAW, 0.85));
      g.set(s, -5, 0, shade(PAW, 0.85));
      g.set(s, -5, -1, shade(PAW, 1.1));
    });

  const head = part((g) => {
    // Broad, flat-topped otter head
    g.ellipsoid(0, 3.2, 0, 4.4, 3.4, 3.4, coat);
    // Wide muzzle with puffy whisker pads
    g.ellipsoid(0, 1.8, 3.2, 3, 1.9, 1.8, CREAM);
    g.recolor((x, y, z, c) => {
      // Cream lower face, throat and cheeks, mottled
      if (y <= 2.5 && z >= 0) return fur(y <= 0 ? CREAM_D : CREAM, 0.05)(x, y, z);
      return c;
    });
    for (const s of [1, -1]) {
      g.ellipsoid(s * 1.5, 1.8, 4.2, 1.3, 1.2, 1, fur(CREAM, 0.05));
      // Whisker dots and long whiskers
      g.paint(s * 2, 2, 5, CREAM_D);
      g.paint(s * 1, 1, 5, CREAM_D);
      strand(g, [s * 3, 2, 4], [s * 5, 3, 4], WHISKER);
      strand(g, [s * 3, 1, 4], [s * 5, 0, 5], WHISKER);
      // Pale brow spot over each eye
      g.paint(s * 2, 6, 2, CREAM);
      g.paint(s * 3, 6, 1, CREAM);
    }
    // Big dark nose with a shine
    g.box(-1, 3, 5, 1, 3, 5, NOSE);
    g.set(0, 2, 5, NOSE);
    g.box(-1, 3, 6, 1, 3, 6, NOSE);
    g.set(-1, 3, 6, shade(NOSE, 2.4));
    // Mouth
    g.paint(0, 1, 5, shade(CREAM_D, 0.7));
    g.paint(-1, 0, 5, shade(CREAM_D, 0.75));
    g.paint(1, 0, 5, shade(CREAM_D, 0.75));
    // Slicked-back fur ridge on top
    for (let z = -2; z <= 1; z++) g.paint(0, 6, z, BR_D);
    g.recolor((_x, y, z, c) => (y >= 6 && z <= -1 ? mixc(c, BR_D, 0.3) : c));
  });

  const ear = (s: 1 | -1) =>
    part((g) => {
      g.box(0, 0, 0, s, 1, 0, coat);
      g.set(s * 2, 1, 0, coat(2, 1, 0));
      g.set(s, 1, 1, CREAM_D);
      g.set(0, 2, 0, coat(0, 2, 0));
    });

  // Thick, muscular tail tapering to a point.
  const seg = (w: number, h: number, len: number): TailSeg => ({
    geo: part((g) => {
      for (let z = 0; z >= -len; z--) g.box(-w, -h, z, w, h, z, (x, y, zz) => (y === -h ? shade(coat(x, y, zz), 1.08) : coat(x, y, zz)));
    }),
    next: [0, 0, -len - 1],
  });

  return {
    leg: [leg, leg],
    hip: [2.4, 5.5, 0],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [4.2, 6.5, 0.6],
    head,
    neck: [0, 8.2, 0.3],
    eye: [eyeGeo(1, EYE), eyeGeo(-1, EYE)],
    eyeAt: [2.2, 4.6, 3],
    ear: [ear(1), ear(-1)],
    earAt: [3.6, 5.4, -1],
    tailAt: [0, 0.6, -3.2],
    tail: [seg(2, 1, 4), seg(1, 1, 4), seg(1, 0, 3), { geo: part((g) => g.box(0, 0, 0, 0, 0, -2, coat)), next: [0, 0, -3] }],
  };
});
