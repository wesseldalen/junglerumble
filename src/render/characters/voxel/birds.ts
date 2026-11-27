import { noise3, shade } from '../../voxel/VoxelGrid';
import type { VoxelGrid } from '../../voxel/VoxelGrid';
import { eyeGeo, fur, lazyDef, part, type CharacterVoxels, type TailSeg } from './kit';

/**
 * The three birds: Rio the scarlet macaw, Puddles the duck and Pip the penguin. Their arms are
 * wings (the animator flaps them), built as feathered panels hanging from the shoulder.
 */

/** Thin bird leg with three forward toes and one back toe. */
export function birdLeg(color: number, toes: number, webbed = false) {
  return part((g) => {
    g.box(0, -4, 0, 0, 0, 0, color);
    g.set(0, 0, 0, shade(color, 0.9));
    if (webbed) {
      g.box(-1, -5, -1, 1, -5, 2, color);
      g.set(-1, -5, 3, shade(toes, 0.9));
      g.set(1, -5, 3, shade(toes, 0.9));
      g.set(0, -5, 3, toes);
    } else {
      g.set(0, -5, 0, color);
      g.box(-1, -5, 1, -1, -5, 2, toes);
      g.box(1, -5, 1, 1, -5, 2, toes);
      g.set(0, -5, -1, toes);
    }
  });
}

/** A wing panel hanging from the shoulder: `band(y)` colours each row from shoulder (0) to tip (-len). */
export function wing(s: 1 | -1, len: number, band: (y: number, z: number) => number, depth = 2) {
  return part((g) => {
    for (let y = 0; y >= -len; y--) {
      const t = -y / len;
      const back = -Math.round(depth * (1 - t * 0.6));
      const front = t > 0.7 ? 0 : 1;
      for (let z = back; z <= front; z++) {
        g.set(0, y, z, band(y, z));
        if (t < 0.6) g.set(s, y, z, shade(band(y, z), 0.92));
      }
    }
  });
}

// ───────────────────────── Rio the scarlet macaw ─────────────────────────

const RED = 0xd8302c;
const RED_D = 0xb02420;
const YELLOW = 0xf2c230;
const BLUE = 0x2e6fd0;
const GREEN = 0x3aa05a;
const IVORY = 0xf2e8d2;
const BEAK_D = 0x2c2a30;
const FACE = 0xf6f2ec;
const GREY = 0x8a8a90;

const plumage = (x: number, y: number, z: number) => fur(noise3(x, y, z, 3, 8) > 0.72 ? RED_D : RED, 0.05, 7)(x, y, z);

export const parrotVoxels = lazyDef((): CharacterVoxels => {
  const leg = birdLeg(GREY, shade(GREY, 0.85));

  const body = part((g) => {
    g.ellipsoid(0, 3.8, 0, 3.6, 4.6, 3.2, plumage);
    g.ellipsoid(0, 1.6, -0.3, 3.4, 2.6, 3, plumage);
    // Slightly darker back
    g.recolor((_x, _y, z, c) => (z <= -2 ? shade(c, 0.9) : c));
  });

  // Red shoulder, yellow band, then blue and green flight feathers.
  const wingBand = (y: number) => (y > -2 ? RED : y > -4 ? YELLOW : y > -5 ? GREEN : BLUE);
  const arm = (s: 1 | -1) => wing(s, 7, (y, z) => fur(wingBand(y), 0.05, 3)(0, y, z));

  const head = part((g) => {
    g.ellipsoid(0, 3, 0, 3.6, 3.4, 3.4, plumage);
    // White bare face patches around the eyes, with fine dark feather lines
    g.recolor((x, y, z, c) => (Math.abs(x) >= 1.5 && z >= 0.5 && y >= 1.5 && y <= 4.5 ? ((y + x) % 3 === 0 ? 0xd8d0c8 : FACE) : c));
    // Big hooked beak: ivory upper mandible curving down, dark lower mandible
    g.box(-1, 2, 3, 1, 3, 4, IVORY);
    g.box(-1, 1, 5, 1, 2, 5, IVORY);
    g.set(0, 0, 5, IVORY);
    g.set(0, -1, 5, shade(IVORY, 0.85));
    g.box(-1, 0, 3, 1, 1, 4, BEAK_D);
    g.set(0, 3, 5, shade(IVORY, 1.05));
    // Crown feathers
    g.set(0, 7, -1, RED);
    g.set(0, 7, 0, RED_D);
  });

  // Very long tail: red feathers ending in blue.
  const seg = (len: number, color: number, w: number): TailSeg => ({
    geo: part((g) => {
      for (let z = 0; z >= -len; z--) g.box(-w, 0, z, w, 0, z, fur(z <= -len + 1 && color === BLUE ? BLUE : color, 0.05)(0, 0, z));
    }),
    next: [0, 0, -len - 1],
  });

  return {
    leg: [leg, leg],
    hip: [1.8, 5.5, 0],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [3.6, 7, -0.2],
    head,
    neck: [0, 8.4, 0.6],
    eye: [eyeGeo(1, 0x14100c, 0xf3e9b5), eyeGeo(-1, 0x14100c, 0xf3e9b5)],
    eyeAt: [2.6, 3.4, 2],
    tailAt: [0, 1, -2.8],
    tail: [seg(3, RED, 1), seg(4, RED, 1), seg(4, BLUE, 0)],
  };
});

// ───────────────────────── Puddles the duck ─────────────────────────

const WHITE = 0xf6f4ee;
const WHITE_D = 0xdcdad4;
const BILL = 0xf2982c;
const BILL_D = 0xd07a1c;
const SPECULUM = 0x4a7ad0;

const down = (x: number, y: number, z: number) => fur(noise3(x, y, z, 3, 4) > 0.75 ? WHITE_D : WHITE, 0.04, 9)(x, y, z);

export const duckVoxels = lazyDef((): CharacterVoxels => {
  const leg = birdLeg(BILL, BILL_D, true);

  const body = part((g) => {
    // Plump, egg-shaped body leaning back
    g.ellipsoid(0, 3, -0.5, 4.2, 4.2, 4, down);
    g.ellipsoid(0, 5.5, 0.6, 3, 2.6, 2.6, down);
    // Soft grey shading under the belly
    g.recolor((_x, y, _z, c) => (y <= 0 ? shade(c, 0.93) : c));
  });

  const arm = (s: 1 | -1) => wing(s, 5, (y, z) => (y <= -3 && z <= 0 ? SPECULUM : y <= -4 ? WHITE_D : down(0, y, z)), 3);

  const head = part((g) => {
    g.ellipsoid(0, 3, 0, 3.3, 3.2, 3.2, down);
    // Wide flat bill with nostrils and a smile line
    g.box(-2, 1, 3, 2, 2, 6, BILL);
    g.box(-1, 1, 7, 1, 2, 7, BILL);
    g.box(-2, 0, 3, 2, 0, 5, BILL_D);
    g.set(-1, 2, 5, BILL_D);
    g.set(1, 2, 5, BILL_D);
    g.delete(-2, 2, 6);
    g.delete(2, 2, 6);
    // A little curl of feathers on top
    g.set(0, 7, 0, WHITE);
    g.set(0, 8, -1, WHITE);
    g.set(0, 8, 0, WHITE_D);
  });

  return {
    leg: [leg, leg],
    hip: [2, 5.5, 0],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [3.9, 5.6, -0.4],
    head,
    neck: [0, 7.6, 0.8],
    eye: [eyeGeo(1, 0x14100c), eyeGeo(-1, 0x14100c)],
    eyeAt: [2, 3.8, 2.6],
    tailAt: [0, 2.5, -4],
    // A perky tail tuft
    tail: [{ geo: part((g) => g.box(-1, 0, 0, 1, 1, -2, down)), next: [0, 0, -3] }],
  };
});

// ───────────────────────── Pip the penguin ─────────────────────────

const BLACK = 0x23262e;
const BLACK_L = 0x343844;
const BELLY = 0xf4f4f0;
const CHEEK = 0xf2b83a;
const FEET = 0xf08a2a;

const coat = (x: number, y: number, z: number) => fur(noise3(x, y, z, 3, 12) > 0.75 ? BLACK_L : BLACK, 0.05, 11)(x, y, z);
const white = fur(BELLY, 0.03, 12);

/** White belly patch on the front of the body. */
function belly(g: VoxelGrid, maxY: number) {
  g.recolor((x, y, z, c) => (z >= 1 && Math.abs(x) <= 3 - Math.max(0, y - maxY + 2) * 0.8 && y <= maxY ? white(x, y, z) : c));
}

export const penguinVoxels = lazyDef((): CharacterVoxels => {
  // Stubby legs mostly hidden by the round body, with big orange feet
  const leg = part((g) => {
    g.box(0, -4, 0, 0, -2, 0, FEET);
    g.box(-1, -5, -1, 1, -5, 2, FEET);
    g.set(-1, -5, 3, shade(FEET, 0.9));
    g.set(1, -5, 3, shade(FEET, 0.9));
  });

  const body = part((g) => {
    // Tall, round body reaching down over the legs
    g.ellipsoid(0, 2.6, 0, 4.2, 5.6, 3.6, coat);
    belly(g, 7);
  });

  // Flippers: black on the outside, white along the inner edge
  const arm = (s: 1 | -1) =>
    part((g) => {
      for (let y = 0; y >= -6; y--) {
        const w = y < -4 ? 0 : 1;
        for (let z = -w; z <= w; z++) g.set(0, y, z, coat(0, y, z));
        g.set(-s, y, 0, y < -1 ? BELLY : coat(0, y, 0));
      }
    });

  const head = part((g) => {
    g.ellipsoid(0, 3, 0, 3.6, 3.4, 3.2, coat);
    // White patches around the eyes so they read against the black head
    g.recolor((x, y, z, c) => (z >= 1 && Math.abs(x) >= 1 && Math.abs(x) <= 3 && y >= 3 && y <= 5 ? white(x, y, z) : c));
    // White face and golden cheek patches
    g.recolor((x, y, z, c) => (z >= 1.5 && y <= 2.2 && Math.abs(x) <= 2 ? white(x, y, z) : c));
    g.recolor((x, y, z, c) => (Math.abs(x) >= 2 && y >= 0 && y <= 2 && z >= -1 && z <= 2 ? fur(CHEEK, 0.05)(x, y, z) : c));
    // Small pointed beak with an orange stripe
    g.box(-1, 2, 3, 1, 2, 4, BLACK);
    g.set(0, 1, 4, FEET);
    g.set(0, 2, 5, BLACK);
    g.set(0, 1, 3, FEET);
  });

  return {
    leg: [leg, leg],
    hip: [1.9, 5.5, 0.6],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [4.1, 6.6, 0],
    head,
    neck: [0, 8, 0.3],
    eye: [eyeGeo(1, 0x14100c), eyeGeo(-1, 0x14100c)],
    eyeAt: [1.6, 3.8, 2.7],
    tailAt: [0, -2, -3.4],
    tail: [{ geo: part((g) => g.box(-1, 0, 0, 1, 0, -1, coat)), next: [0, 0, -2] }],
  };
});
