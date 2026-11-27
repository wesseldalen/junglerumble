import { mixc, noise3, shade } from '../../voxel/VoxelGrid';
import { fur, lazyDef, part, type CharacterVoxels, type TailSeg } from './kit';

/**
 * Twig the chameleon: leaf-green scales banded with teal and yellow, a casqued head with a
 * ridged crest, big turret eyes, grasping two-toed feet and a long tail that curls into a spiral.
 */
const G = 0x5cbc3c;
const G_D = 0x3e9a34;
const TEAL = 0x2fae9a;
const STRIPE = 0xe8d440;
const BELLY = 0xc8e070;
const MOUTH = 0x2a4a20;
const TURRET = 0x4aa83a;

/** Scales banded with teal stripes and yellow speckles. */
const hide = (x: number, y: number, z: number) => {
  const n = noise3(x, y, z, 2.6, 41);
  const band = Math.sin((z + y * 0.5) * 0.9) > 0.75;
  const base = band ? TEAL : n > 0.78 ? STRIPE : n > 0.6 ? G_D : G;
  return fur(base, 0.07, 41)(x, y, z);
};

const turretEye = (side: 1 | -1) =>
  part((g) => {
    // A round scaly cone with a small dark pupil looking forward-out
    g.ellipsoid(0, 0, 0, 1.6, 1.6, 1.6, (x, y, z) => fur(TURRET, 0.06)(x, y, z));
    g.set(side, 0, 1, 0x101010);
    g.set(side, 1, 1, mixc(TURRET, 0xffffff, 0.3));
    g.set(0, 0, 2, 0x101010);
  });

export const chameleonVoxels = lazyDef((): CharacterVoxels => {
  const leg = part((g) => {
    g.box(-1, -3, -1, 1, 0, 1, hide);
    g.box(-1, -4, -1, 0, -4, 0, hide);
    // Two-toed grasping foot
    g.box(-1, -5, 1, 0, -5, 2, shade(G, 0.85));
    g.box(-1, -5, -2, 0, -5, -1, shade(G, 0.85));
    g.set(0, -5, 0, shade(G, 0.8));
  });

  const body = part((g) => {
    // Tall, laterally flattened body with a crest down the back
    g.ellipsoid(0, 3.2, -0.4, 3, 4.2, 3.6, hide);
    g.ellipsoid(0, 1.4, 0, 3.2, 2.6, 3.6, hide);
    g.recolor((x, y, z, c) => (z >= 1.5 && Math.abs(x) <= 1.8 && y <= 5 ? fur(BELLY, 0.05)(x, y, z) : c));
    for (let z = -3; z <= 1; z++) if (z % 2 === 0) g.set(0, 7 - Math.abs(z + 1) * 0.5, z, G_D);
  });

  const arm = (s: 1 | -1) =>
    part((g) => {
      g.box(0, -3, -1, s, 0, 0, hide);
      g.box(0, -4, 0, 0, -4, 1, shade(G, 0.85));
      g.set(0, -4, -1, shade(G, 0.85));
    });

  const head = part((g) => {
    // Pointed snout and a tall casque sweeping back
    g.ellipsoid(0, 2.6, 0.6, 3, 2.8, 3.4, hide);
    g.ellipsoid(0, 2, 3.4, 2, 1.8, 1.8, hide);
    for (let z = -3; z <= 1; z++) g.box(0, 5, z, 0, 6 + Math.max(0, 1 - Math.abs(z + 1)) , z, G_D);
    g.set(0, 7, -1, STRIPE);
    // Long smiling mouth line
    for (let z = 1; z <= 4; z++) {
      g.paint(2, 1, z, MOUTH);
      g.paint(-2, 1, z, MOUTH);
    }
    g.paint(0, 1, 5, MOUTH);
    g.recolor((_x, y, z, c) => (y <= 0.5 && z >= 0 ? fur(BELLY, 0.05)(0, y, z) : c));
  });

  // Tail tapering and curling down into a spiral (each segment bends further).
  const seg = (len: number, w: number, curl: number): TailSeg => ({
    geo: part((g) => {
      for (let i = 0; i <= len; i++) g.box(-w, 0, -i, w, w, -i, (x, y, z) => (i % 3 === 0 ? TEAL : hide(x, y, z)));
    }),
    next: [0, -curl, -len - 1],
  });

  return {
    leg: [leg, leg],
    hip: [2.2, 5.5, 0],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [3.3, 5.6, 0.8],
    head,
    neck: [0, 7.6, 1.4],
    eye: [turretEye(1), turretEye(-1)],
    eyeAt: [2.4, 3.6, 1.6],
    tailAt: [0, 1.5, -3.6],
    tail: [seg(3, 1, 0), seg(3, 1, 1), seg(2, 0, 2), seg(2, 0, 2)],
  };
});
