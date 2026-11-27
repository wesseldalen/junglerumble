import { mixc, noise3, shade } from '../../voxel/VoxelGrid';
import { eyeGeo, fur, lazyDef, part, strand, type CharacterVoxels } from './kit';

/**
 * Scurry the rat: grey-brown mottled fur with a pale belly, big round pink-lined ears, a long
 * pointed snout with a pink nose, buck teeth and whiskers, pink paws with tiny claws and a long
 * ringed pink tail.
 */
const FUR = 0x8a8079;
const FUR_D = 0x6b625c;
const FUR_L = 0xa59c94;
const BELLY = 0xd8cfc4;
const PINK = 0xf2a3ab;
const PINK_D = 0xd9808c;
const NOSE = 0xe25d74;
const CLAW = 0xf6eee2;
const TOOTH = 0xfff5d6;
const WHISKER = 0xc9c0b8;
const EYE = 0x121018;

/** Mottled fur: low-frequency darker patches plus per-block jitter, darker towards the back. */
const coat = (x: number, y: number, z: number) => {
  const n = noise3(x, y, z, 3.2, 7);
  const base = n > 0.68 ? FUR_D : n < 0.25 ? FUR_L : FUR;
  return fur(z < -2 ? shade(base, 0.93) : base, 0.08)(x, y, z);
};

export const ratVoxels = lazyDef((): CharacterVoxels => {
  const leg = part((g) => {
    g.box(-1, -3, -1, 1, 0, 1, coat); // thigh
    g.box(-1, -4, -1, 0, -4, 0, coat); // narrow ankle
    g.set(1, -4, 0, coat(1, -4, 0));
    // Long pink hind foot with toes and claws
    g.box(-1, -5, -1, 1, -5, 2, fur(PINK, 0.06));
    g.set(-1, -5, 3, PINK_D);
    g.set(1, -5, 3, PINK_D);
    g.set(0, -5, 3, PINK);
    g.set(-1, -5, 4, CLAW);
    g.set(1, -5, 4, CLAW);
    g.set(0, -4, 1, PINK_D);
  });

  const body = part((g) => {
    g.ellipsoid(0, 3.5, 0, 4, 4.2, 3.4, coat);
    g.ellipsoid(0, 1.6, 0.2, 4.3, 2.8, 3.7, coat);
    // Pale belly and chest
    g.recolor((x, y, z, c) => (z >= 1 && Math.abs(x) <= 2.6 - Math.max(0, y - 5) * 0.6 && y <= 6.5 ? fur(BELLY, 0.05)(x, y, z) : c));
    // Fluffy chest tuft and a darker stripe down the spine
    g.set(0, 6, 3, fur(BELLY)(0, 6, 3));
    g.set(-1, 5, 4, BELLY);
    g.set(1, 5, 4, BELLY);
    g.recolor((x, _y, z, c) => (z <= -3 && Math.abs(x) <= 1 ? shade(c, 0.88) : c));
  });

  const arm = (s: 1 | -1) =>
    part((g) => {
      g.box(0, -3, -1, s, 0, 0, coat);
      g.box(0, -4, -1, s, -4, 0, fur(PINK, 0.05)); // paw
      g.set(0, -5, 0, PINK_D); // fingers
      g.set(s, -5, 0, PINK_D);
      g.set(0, -5, -1, PINK);
      g.set(0, -6, 0, CLAW);
      g.set(s, -6, 0, CLAW);
    });

  const head = part((g) => {
    g.ellipsoid(0, 3.4, -0.3, 4.2, 3.6, 3.6, coat);
    // Tapering snout
    g.ellipsoid(0, 2.2, 3, 3.1, 2.4, 2.6, coat);
    g.ellipsoid(0, 1.9, 5, 2.1, 1.7, 1.9, coat);
    g.ellipsoid(0, 1.8, 6.4, 1.2, 1.1, 1, coat);
    // Lighter cheeks and muzzle underside
    g.recolor((_x, y, z, c) => (y <= 1.5 && z >= 2 ? mixc(c, BELLY, 0.55) : c));
    // Pink nose
    g.box(-1, 3, 7, 1, 3, 7, NOSE);
    g.set(0, 2, 7, shade(NOSE, 0.85));
    g.set(0, 3, 8, NOSE);
    g.set(0, 4, 7, shade(NOSE, 1.2));
    // Mouth line and buck teeth
    g.paint(-1, 1, 6, FUR_D);
    g.paint(1, 1, 6, FUR_D);
    g.set(0, 0, 7, TOOTH);
    g.set(0, -1, 7, TOOTH);
    g.set(0, 1, 7, shade(FUR_D, 0.8));
    // Whiskers fanning out from the snout
    for (const s of [1, -1]) {
      strand(g, [s * 3, 3, 5], [s * 5, 4, 5], WHISKER);
      strand(g, [s * 3, 2, 5], [s * 5, 1, 6], WHISKER);
      // Whisker pads
      g.paint(s * 2, 2, 6, shade(FUR_L, 1.05));
      // Brow ridge shadow above the eyes
      g.paint(s * 2, 5, 3, FUR_D);
      g.paint(s * 3, 5, 2, FUR_D);
    }
    // Tuft of fur on top
    g.set(0, 7, 0, FUR_L);
    g.set(0, 8, -1, FUR_L);
    g.set(1, 7, -1, FUR);
  });

  const ear = (s: 1 | -1) =>
    part((g) => {
      // Big round ear: fur rim and back, pink inner bowl with a darker centre.
      for (let x = 0; x <= 5; x++)
        for (let y = 0; y <= 5; y++) {
          const dx = (x - 2.5) / 3;
          const dy = (y - 2.5) / 3;
          const d = dx * dx + dy * dy;
          if (d > 1) continue;
          g.set(s * x, y, -1, coat(x, y, -1));
          g.set(s * x, y, 0, d > 0.45 ? coat(x, y, 0) : d < 0.15 ? PINK_D : PINK);
        }
    });

  // Long pink tail: four segments, thinner each time, with darker scale rings.
  const ring = (z: number) => (z % 2 === 0 ? PINK_D : PINK);
  const tail = [
    { geo: part((g) => {
      g.box(0, 0, 0, 0, 1, -4, (_x, _y, z) => ring(z));
      g.set(-1, 0, -1, PINK);
      g.set(1, 0, -1, PINK);
    }), next: [0, 0, -5] as [number, number, number] },
    { geo: part((g) => g.box(0, 0, 0, 0, 1, -4, (_x, _y, z) => ring(z))), next: [0, 0, -5] as [number, number, number] },
    { geo: part((g) => g.box(0, 0, 0, 0, 0, -4, (_x, _y, z) => ring(z))), next: [0, 0, -5] as [number, number, number] },
    { geo: part((g) => g.box(0, 0, 0, 0, 0, -3, (_x, _y, z) => (z === -3 ? shade(PINK, 1.05) : ring(z)))), next: [0, 0, -4] as [number, number, number] },
  ];

  return {
    leg: [leg, leg],
    hip: [2.5, 5.5, 0],
    body,
    bodyAt: [0, 5.5, 0],
    arm: [arm(1), arm(-1)],
    shoulder: [4.5, 6, 0.5],
    head,
    neck: [0, 7.5, 0.4],
    eye: [eyeGeo(1, EYE), eyeGeo(-1, EYE)],
    eyeAt: [2.2, 4.8, 3.5],
    ear: [ear(1), ear(-1)],
    earAt: [2.4, 5.8, -1.2],
    tailAt: [0, 0.5, -3.5],
    tail,
  };
});
