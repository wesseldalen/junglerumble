import { mixc, noise3, shade } from '../../voxel/VoxelGrid';
import { eyeGeo, fur, lazyDef, part, strand, type CharacterVoxels, type TailSeg } from './kit';

/**
 * Mango the cat: a ginger tabby with darker stripes, cream muzzle, chest and paws, pointed
 * ears with pink insides, green slit eyes, a small pink nose, whiskers and a long striped tail
 * held up in a curl.
 */
const GINGER = 0xe08a3c;
const GINGER_D = 0xb8642a;
const GINGER_L = 0xeea25a;
const CREAM = 0xf6e4c8;
const CREAM_D = 0xe4cfb0;
const PINK = 0xf2a0a8;
const NOSE = 0xe8707e;
const WHISKER = 0xf2ece2;
const IRIS = 0x9ad24a;

/** Tabby coat: wavy darker stripes across a ginger base. */
const coat = (x: number, y: number, z: number) => {
  const stripe = Math.sin((y + noise3(x, y, z, 4, 21) * 3) * 1.3) > 0.55;
  const base = stripe ? GINGER_D : noise3(x, y, z, 3, 2) > 0.7 ? GINGER_L : GINGER;
  return fur(base, 0.06, 6)(x, y, z);
};

export const catVoxels = lazyDef((): CharacterVoxels => {
  const leg = part((g) => {
    g.box(-1, -3, -1, 1, 0, 1, coat);
    g.box(-1, -4, -1, 1, -4, 0, coat);
    // Cream paw with toe lines
    g.box(-1, -5, -1, 1, -5, 2, fur(CREAM, 0.04));
    g.set(-1, -5, 2, CREAM_D);
    g.set(1, -5, 2, CREAM_D);
  });

  const body = part((g) => {
    g.ellipsoid(0, 3.6, 0, 3.8, 4.4, 3.2, coat);
    g.ellipsoid(0, 1.6, 0, 4.1, 2.8, 3.5, coat);
    // Cream chest and belly
    g.recolor((x, y, z, c) => (z >= 1.2 && Math.abs(x) <= 2.4 - Math.max(0, y - 5) * 0.5 ? fur(CREAM, 0.04)(x, y, z) : c));
    // Fluffy chest ruff
    g.set(0, 6, 3, CREAM);
    g.set(-1, 6, 3, CREAM_D);
    g.set(1, 6, 3, CREAM_D);
  });

  const arm = (s: 1 | -1) =>
    part((g) => {
      g.box(0, -3, -1, s, 0, 0, coat);
      g.box(0, -4, -1, s, -4, 0, fur(CREAM, 0.04));
      g.set(0, -4, 1, CREAM_D);
      g.set(s, -4, 1, CREAM_D);
    });

  const head = part((g) => {
    // Round head, a little wider than tall, with full cheeks
    g.ellipsoid(0, 3.4, 0, 4.4, 3.6, 3.5, coat);
    g.ellipsoid(0, 2, 1, 4.6, 2.2, 3, coat);
    // Cream muzzle and chin
    g.ellipsoid(0, 1.6, 3.2, 2.3, 1.5, 1.2, fur(CREAM, 0.03));
    g.recolor((x, y, z, c) => (y <= 1 && z >= 1 ? fur(CREAM, 0.04)(x, y, z) : c));
    // Forehead "M" marking
    for (const [x, y] of [[-2, 5], [-1, 6], [0, 5], [1, 6], [2, 5]]) g.paint(x, y, 3, GINGER_D);
    g.paint(0, 6, 3, GINGER_D);
    // Pink nose and mouth
    g.box(-1, 2, 4, 1, 2, 4, NOSE);
    g.set(0, 2, 5, NOSE);
    g.set(0, 1, 5, shade(CREAM_D, 0.7));
    g.paint(-1, 0, 4, shade(CREAM_D, 0.75));
    g.paint(1, 0, 4, shade(CREAM_D, 0.75));
    // Whiskers
    for (const s of [1, -1]) {
      strand(g, [s * 3, 2, 3], [s * 6, 3, 3], WHISKER);
      strand(g, [s * 3, 1, 3], [s * 6, 0, 4], WHISKER);
    }
    g.recolor((_x, y, z, c) => (y >= 6 && z <= -1 ? mixc(c, GINGER_D, 0.2) : c));
  });

  // Tall pointed ears: ginger outside, pink inside, a little tuft at the tip.
  const ear = (s: 1 | -1) =>
    part((g) => {
      // Triangle: 5 wide at the base, narrowing to a point, leaning outwards.
      const rows = [[0, 4], [0, 3], [1, 3], [1, 2], [2, 2]];
      for (let y = 0; y < rows.length; y++) {
        const [x0, x1] = rows[y];
        for (let x = x0; x <= x1; x++) {
          g.set(s * x, y, -1, coat(x, y, -1));
          g.set(s * x, y, 0, x > x0 && x < x1 && y < 3 ? PINK : coat(x, y, 0));
        }
      }
    });

  // Long tail rising in a curl, striped, cream tip.
  const seg = (len: number, tip: boolean): TailSeg => ({
    geo: part((g) => {
      for (let z = 0; z >= -len; z--) g.box(0, 0, z, 0, 1, z, tip && z <= -len + 1 ? CREAM : (z % 3 === 0 ? GINGER_D : GINGER));
      g.set(1, 0, 0, coat(1, 0, 0));
      g.set(-1, 0, 0, coat(-1, 0, 0));
    }),
    next: [0, 0, -len - 1],
  });

  return {
    leg: [leg, leg],
    hip: [2.4, 5.5, 0],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [4.2, 6.4, 0.5],
    head,
    neck: [0, 8, 0.3],
    eye: [eyeGeo(1, 0x14100c, IRIS, true), eyeGeo(-1, 0x14100c, IRIS, true)],
    eyeAt: [2, 3.6, 3.3],
    ear: [ear(1), ear(-1)],
    earAt: [1, 5.6, 0.4],
    tailAt: [0, 1, -3.2],
    tail: [seg(3, false), seg(3, false), seg(3, false), seg(2, true)],
  };
});
