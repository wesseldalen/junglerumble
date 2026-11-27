import { noise3, shade } from '../../voxel/VoxelGrid';
import { birdLeg, wing } from './birds';
import { eyeGeo, fur, lazyDef, part, type CharacterVoxels } from './kit';

/**
 * Nugget the chicken: a round white hen with a red comb and wattle, a stubby yellow beak,
 * flapping wings with grey-tipped flight feathers and a perky tail fan.
 */
const WHITE = 0xfbf8f0;
const WHITE_D = 0xe2ddd2;
const COMB = 0xe0302c;
const COMB_D = 0xb82420;
const BEAK = 0xf4b830;
const LEGS = 0xf2a830;
const TIP = 0xbab4aa;

const down = (x: number, y: number, z: number) => fur(noise3(x, y, z, 3, 31) > 0.74 ? WHITE_D : WHITE, 0.04, 31)(x, y, z);

export const chickenVoxels = lazyDef((): CharacterVoxels => {
  const leg = birdLeg(LEGS, shade(LEGS, 0.85));

  const body = part((g) => {
    // Round, puffed-out hen body
    g.ellipsoid(0, 3, -0.4, 4.4, 4.2, 4.2, down);
    g.ellipsoid(0, 5.6, 0.8, 3, 2.4, 2.6, down);
    g.recolor((_x, y, _z, c) => (y <= 0 ? shade(c, 0.94) : c));
  });

  const arm = (s: 1 | -1) => wing(s, 5, (y, z) => (y <= -4 ? TIP : down(0, y, z)), 3);

  const head = part((g) => {
    g.ellipsoid(0, 3, 0, 3, 3.1, 3, down);
    // Comb: three red bumps along the top
    g.box(0, 6, -1, 0, 6, 2, COMB);
    g.set(0, 7, 1, COMB);
    g.set(0, 7, -1, COMB);
    g.set(0, 8, 0, COMB_D);
    g.set(0, 7, 0, COMB);
    // Short pointed beak
    g.box(-1, 2, 3, 1, 3, 4, BEAK);
    g.set(0, 2, 5, shade(BEAK, 0.9));
    // Wattle under the beak
    g.box(0, 0, 3, 0, 1, 3, COMB);
    g.set(0, -1, 3, COMB_D);
  });

  return {
    leg: [leg, leg],
    hip: [1.9, 5.5, 0],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [4.1, 5.4, -0.4],
    head,
    neck: [0, 7.8, 1],
    eye: [eyeGeo(1, 0x14100c, 0xf2a020), eyeGeo(-1, 0x14100c, 0xf2a020)],
    eyeAt: [2, 3.8, 2],
    tailAt: [0, 4, -4],
    // Tail fan tipped up and back
    tail: [
      {
        geo: part((g) => {
          g.box(-1, 0, 0, 1, 3, -1, down);
          g.box(0, 4, -1, 0, 4, -2, WHITE_D);
          g.set(0, 2, -2, TIP);
        }),
        next: [0, 3, -2],
      },
    ],
  };
});
