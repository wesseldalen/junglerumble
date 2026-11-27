import { mixc, noise3, shade } from '../../voxel/VoxelGrid';
import { eyeGeo, fur, lazyDef, part, type CharacterVoxels, type TailSeg } from './kit';

/**
 * Biscuit the dog: a golden beagle-ish pup with a white blaze, muzzle, chest and socks, long
 * floppy brown ears, a shiny black nose, a happy tongue, a red collar with a gold tag and a
 * curled, wagging tail with a white tip.
 */
const TAN = 0xd99a52;
const TAN_D = 0xb87838;
const TAN_L = 0xecb46c;
const WHITE = 0xf8f1e6;
const WHITE_D = 0xe4d9c8;
const EAR = 0x7c4526;
const EAR_D = 0x5c3119;
const NOSE = 0x1c1412;
const TONGUE = 0xf07c8c;
const COLLAR = 0xd8393c;
const TAG = 0xf6cc3a;
const EYE = 0x1a120e;
const BROW = 0x8e5428;

const coat = (x: number, y: number, z: number) => {
  const n = noise3(x, y, z, 3, 5);
  const base = n > 0.72 ? TAN_D : n < 0.24 ? TAN_L : TAN;
  return fur(base, 0.07, 3)(x, y, z);
};
const white = fur(WHITE, 0.04, 4);

export const dogVoxels = lazyDef((): CharacterVoxels => {
  const leg = part((g) => {
    g.box(-1, -3, -1, 1, 0, 1, coat);
    g.box(-1, -4, -1, 1, -4, 1, white);
    // White paw with toe lines and dark pads peeking out
    g.box(-1, -5, -1, 1, -5, 2, white);
    g.set(-1, -5, 3, WHITE_D);
    g.set(1, -5, 3, WHITE_D);
    g.set(0, -5, 3, WHITE);
    g.paint(0, -5, 2, WHITE_D);
  });

  const body = part((g) => {
    g.ellipsoid(0, 3.4, 0, 4.2, 4.2, 3.5, coat);
    g.ellipsoid(0, 1.6, 0.2, 4.4, 2.8, 3.8, coat);
    // White chest bib
    g.recolor((x, y, z, c) => (z >= 1 && Math.abs(x) <= 2.8 - Math.max(0, 4 - y) * 0.4 && y >= 0 ? white(x, y, z) : c));
    // Darker saddle patch on the back
    g.recolor((x, y, z, c) => (z <= -1 && y >= 2 && noise3(x, y, z, 4, 9) > 0.45 ? shade(TAN_D, 0.95) : c));
    // Red collar around the neck with a gold tag
    for (let x = -4; x <= 4; x++)
      for (let z = -4; z <= 4; z++) {
        const d = (x / 3.6) ** 2 + (z / 3.3) ** 2;
        if (d <= 1 && d > 0.3) g.set(x, 7, z, x === 0 && z > 0 ? COLLAR : shade(COLLAR, z < 0 ? 0.85 : 1));
      }
    g.set(0, 6, 4, TAG);
    g.set(0, 5, 4, shade(TAG, 0.85));
    g.set(0, 7, 4, 0xbfc4cc); // ring
  });

  const arm = (s: 1 | -1) =>
    part((g) => {
      g.box(0, -3, -1, s, 0, 0, coat);
      g.box(0, -5, -1, s, -4, 0, white);
      g.set(0, -5, 1, WHITE_D);
      g.set(s, -5, 1, WHITE_D);
    });

  const head = part((g) => {
    // Round skull
    g.ellipsoid(0, 3.6, -0.3, 4.3, 3.9, 3.6, coat);
    // Square white muzzle
    g.box(-2, 0, 2, 2, 3, 6, white);
    g.box(-1, -1, 3, 1, -1, 5, white);
    g.box(-2, 3, 3, 2, 3, 5, white);
    g.delete(-2, 3, 6);
    g.delete(2, 3, 6);
    g.delete(-2, 0, 6);
    g.delete(2, 0, 6);
    // White blaze up the forehead
    g.recolor((x, y, z, c) => (Math.abs(x) <= (y > 5 ? 0 : 1) && z >= 1 && y >= 3 ? white(x, y, z) : c));
    // Shiny black nose
    g.box(-1, 2, 7, 1, 3, 7, NOSE);
    g.delete(-1, 2, 7);
    g.delete(1, 2, 7);
    g.set(-1, 3, 7, shade(NOSE, 3.2));
    // Smile and tongue
    g.paint(0, 1, 6, shade(WHITE_D, 0.75));
    g.paint(-1, 0, 6, shade(WHITE_D, 0.8));
    g.paint(1, 0, 6, shade(WHITE_D, 0.8));
    g.set(1, -1, 6, TONGUE);
    g.set(1, -2, 6, shade(TONGUE, 0.9));
    g.set(1, -1, 5, TONGUE);
    // Expressive brow dots and muzzle freckles
    for (const s of [1, -1]) {
      g.paint(s * 2, 6, 2, BROW);
      g.paint(s * 1, 2, 7, WHITE_D);
      g.paint(s * 2, 2, 6, mixc(WHITE, TAN, 0.3));
    }
  });

  // Long floppy ears hanging from the top of the head.
  const ear = (s: 1 | -1) =>
    part((g) => {
      for (let y = 0; y >= -6; y--) {
        const w = y < -4 ? 1 : 2;
        g.box(0, y, -1, s * w, y, 1, (x, yy, z) => fur(yy < -4 || Math.abs(x) === w ? EAR_D : EAR, 0.06)(x, yy, z));
      }
      g.set(s * 1, -7, 0, EAR_D);
      g.set(0, 1, 0, EAR);
      g.set(s, 1, 0, EAR);
    });

  // Curly tail: up and over, white at the tip.
  const seg = (len: number, tip: boolean): TailSeg => ({
    geo: part((g) => {
      for (let z = 0; z >= -len; z--) g.box(0, 0, z, 0, 1, z, tip && z <= -len + 1 ? white : coat);
      if (!tip) {
        g.set(1, 0, 0, coat(1, 0, 0));
        g.set(-1, 0, 0, coat(-1, 0, 0));
      }
    }),
    next: [0, 0, -len - 1],
  });

  return {
    leg: [leg, leg],
    hip: [2.5, 5.5, 0],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [4.6, 6, 0.5],
    head,
    neck: [0, 7.6, 0.3],
    eye: [eyeGeo(1, EYE), eyeGeo(-1, EYE)],
    eyeAt: [2.1, 4.7, 3.3],
    ear: [ear(1), ear(-1)],
    earAt: [3.8, 6.4, -0.5],
    tailAt: [0, 2, -3.5],
    tail: [seg(3, false), seg(3, false), seg(2, true)],
  };
});
