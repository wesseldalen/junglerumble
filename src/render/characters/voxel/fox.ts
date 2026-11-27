import { mixc, noise3, shade } from '../../voxel/VoxelGrid';
import { eyeGeo, fur, lazyDef, part, type CharacterVoxels, type TailSeg } from './kit';

/**
 * Ember the fox: russet orange fur with a cream muzzle, chest and tail tip, black socks and ear
 * backs, tall pointed ears and a huge bushy tail.
 */
const ORANGE = 0xe0782a;
const ORANGE_D = 0xc2601e;
const ORANGE_L = 0xf09040;
const CREAM = 0xf8eedc;
const SOCK = 0x2e2420;
const NOSE = 0x1c1614;
const INNER = 0xf2c8b4;

const coat = (x: number, y: number, z: number) => {
  const n = noise3(x, y, z, 3.4, 21);
  return fur(n > 0.7 ? ORANGE_D : n < 0.24 ? ORANGE_L : ORANGE, 0.07, 21)(x, y, z);
};
const cream = fur(CREAM, 0.04, 22);

export const foxVoxels = lazyDef((): CharacterVoxels => {
  const leg = part((g) => {
    g.box(-1, -2, -1, 1, 0, 1, coat);
    // Black socks and paws
    g.box(-1, -4, -1, 0, -3, 0, SOCK);
    g.set(1, -3, 0, SOCK);
    g.box(-1, -5, -1, 1, -5, 2, fur(SOCK, 0.05));
  });

  const body = part((g) => {
    g.ellipsoid(0, 3.4, 0, 3.8, 4, 3.2, coat);
    g.ellipsoid(0, 1.6, 0, 3.9, 2.6, 3.4, coat);
    // Cream chest and belly
    g.recolor((x, y, z, c) => (z >= 1 && Math.abs(x) <= 2.4 - Math.max(0, y - 5) * 0.6 && y <= 7 ? cream(x, y, z) : c));
    g.recolor((_x, _y, z, c) => (z <= -2.5 ? shade(c, 0.92) : c));
  });

  const arm = (s: 1 | -1) =>
    part((g) => {
      g.box(0, -2, -1, s, 0, 0, coat);
      g.box(0, -5, -1, s, -3, 0, SOCK);
    });

  const head = part((g) => {
    g.ellipsoid(0, 3.2, -0.2, 3.9, 3.3, 3.3, coat);
    // Fluffy cheek ruffs
    for (const s of [1, -1]) {
      g.set(s * 4, 1, 0, CREAM);
      g.set(s * 4, 2, 1, CREAM);
      g.set(s * 5, 1, -1, CREAM);
    }
    // Long pointed muzzle, cream underneath
    g.ellipsoid(0, 1.8, 3.4, 2.2, 1.7, 2.4, coat);
    g.ellipsoid(0, 1.6, 5.4, 1.2, 1.1, 1.4, coat);
    g.recolor((_x, y, z, c) => (y <= 1.6 && z >= 1 ? cream(0, y, z) : c));
    g.box(0, 2, 7, 0, 2, 7, NOSE);
    g.set(0, 1, 7, NOSE);
    g.paint(-1, 0, 5, shade(CREAM, 0.8));
    g.paint(1, 0, 5, shade(CREAM, 0.8));
    // Darker brow above the eyes
    for (const s of [1, -1]) g.paint(s * 2, 5, 2, ORANGE_D);
  });

  const ear = (s: 1 | -1) =>
    part((g) => {
      // Tall triangle: black back, cream-pink inside
      for (let y = 0; y <= 6; y++) {
        const w = Math.round((6 - y) * 0.45);
        for (let x = 0; x <= w; x++) {
          g.set(s * x, y, -1, y >= 4 ? SOCK : coat(x, y, -1));
          g.set(s * x, y, 0, y >= 5 ? SOCK : x < w && y < 4 ? INNER : coat(x, y, 0));
        }
      }
    });

  // Big bushy tail, fattest in the middle, with a cream tip.
  const seg = (r: number, len: number, tip = false): TailSeg => ({
    geo: part((g) => {
      for (let z = 0; z >= -len; z--) {
        const t = -z / len;
        const rr = r * (0.75 + Math.sin(t * Math.PI) * 0.3);
        g.ellipsoid(0, 0, z, rr, rr, 0.8, (x, y, zz) => (tip && t > 0.4 ? cream(x, y, zz) : mixc(coat(x, y, zz), ORANGE_L, y > 0 ? 0.15 : 0)));
      }
    }),
    next: [0, 0, -len - 1],
  });

  return {
    leg: [leg, leg],
    hip: [2.2, 5.5, 0],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [3.9, 6, 0.6],
    head,
    neck: [0, 7.6, 0.6],
    eye: [eyeGeo(1, 0x1a1210, 0xf2b030, true), eyeGeo(-1, 0x1a1210, 0xf2b030, true)],
    eyeAt: [2.1, 4.2, 2.8],
    ear: [ear(1), ear(-1)],
    earAt: [1.6, 5.4, -0.8],
    tailAt: [0, 1, -3],
    tail: [seg(1.6, 3), seg(2.4, 4), seg(2, 3, true)],
  };
});
