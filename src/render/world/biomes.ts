import * as THREE from 'three';
import { ZONE_LENGTH, zoneAt, zoneIndexAt } from '../../game/level/endless';
import type { SectionTheme } from '../../game/level/types';
import type { ParticleKind } from '../effects/Particles';

/**
 * How each biome looks beyond its ground blocks: sky, grading of the painted panorama, water,
 * light, weather particles and the emblem on its border gate. Around every zone border these
 * blend smoothly (see `biomeMix`), so walking into a new biome visibly changes the whole world.
 */
export interface BiomeLook {
  sky: string;
  /** Panorama grading: colour multiply, haze colour and amount, saturation (1 = unchanged). */
  tint: string;
  haze: string;
  hazeAmt: number;
  sat: number;
  /** Recolouring of the panorama's greenery and sky (amount 0 = untouched). */
  foliage: string;
  foliageAmt: number;
  skyTint: string;
  skyAmt: number;
  /** Water surface, depths and crest; `glow` > 0 makes it shimmer like lava. */
  water: [top: string, deep: string, crest: string];
  glow: number;
  /** Hemisphere sky / ground light and the sun. */
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  sun: string;
  sunI: number;
  /** Weather drifting through the view, and its rate (particles per second). */
  weather: ParticleKind | null;
  rate: number;
  /** Particles kicked up by footsteps. */
  step: ParticleKind;
  /** Banner and gate colour. */
  accent: string;
  /** 7×7 pixel emblem on the border gate ('#' = filled). */
  emblem: string[];
}

const E = {
  leaf: ['...#...', '..###..', '.#####.', '.#####.', '..###..', '...#...', '...#...'],
  shroom: ['..###..', '.#####.', '##.#.##', '#######', '...#...', '...#...', '..###..'],
  flower: ['.#...#.', '###.###', '.#.#.#.', '...#...', '.#.#.#.', '###.###', '.#...#.'],
  column: ['#######', '.#####.', '.#.#.#.', '.#.#.#.', '.#.#.#.', '.#####.', '#######'],
  maple: ['...#...', '#.###.#', '.#####.', '#######', '..###..', '...#...', '...#...'],
  wave: ['.......', '.##..##', '#..##..', '.......', '.##..##', '#..##..', '.......'],
  sun: ['#..#..#', '.#...#.', '..###..', '#.###.#', '..###..', '.#...#.', '#..#..#'],
  tree: ['..###..', '.#####.', '#######', '.#####.', '...#...', '...#...', '..###..'],
  cactus: ['...#...', '.#.#...', '.#.#.#.', '.###.#.', '...###.', '...#...', '...#...'],
  gem: ['.#####.', '#.#.#.#', '#######', '.#####.', '..###..', '...#...', '.......'],
  eye: ['.......', '..###..', '.#...#.', '#..#..#', '.#...#.', '..###..', '.......'],
  flake: ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#'],
  flame: ['...#...', '..##...', '..###..', '.####..', '.#####.', '##.####', '.#####.'],
  moon: ['..###..', '.##....', '##.....', '##.....', '##.....', '.##....', '..###..'],
  planet: ['..###..', '.#####.', '#######', '#.###.#', '#######', '.#####.', '..###..'],
  tusk: ['.......', '#......', '#......', '.#.....', '..##...', '....###', '.......'],
  candy: ['.......', '#.###.#', '##...##', '#.....#', '##...##', '#.###.#', '.......'],
};

export const BIOMES: Record<SectionTheme, BiomeLook> = {
  entrance: {
    sky: '#b9cdd6', tint: '#ffffff', haze: '#ccdbde', hazeAmt: 0.22, sat: 0.75,
    foliage: '#5a9a4a', foliageAmt: 0, skyTint: '#a8c8e0', skyAmt: 0,
    water: ['#6b9490', '#385759', '#99b8ad'], glow: 0,
    hemiSky: '#f4f1e4', hemiGround: '#8d9a84', hemi: 1.25, sun: '#fff4e0', sunI: 1.5,
    weather: 'leaf', rate: 1.2, step: 'leaf', accent: '#7cc45a', emblem: E.leaf,
  },
  mushroom: {
    sky: '#c3bfd8', tint: '#efe6ff', haze: '#d6cce6', hazeAmt: 0.25, sat: 0.8,
    foliage: '#4aa890', foliageAmt: 0.45, skyTint: '#c4ace8', skyAmt: 0.5,
    water: ['#6a8aa0', '#3a4a66', '#a8b8d6'], glow: 0,
    hemiSky: '#f4ecfa', hemiGround: '#8a849a', hemi: 1.25, sun: '#fff0f4', sunI: 1.4,
    weather: 'spore', rate: 3, step: 'spore', accent: '#ff6a5a', emblem: E.shroom,
  },
  blossom: {
    sky: '#f2d4de', tint: '#fff0f4', haze: '#f6dce6', hazeAmt: 0.3, sat: 0.8,
    foliage: '#f08ab8', foliageAmt: 0.7, skyTint: '#f8c8dc', skyAmt: 0.5,
    water: ['#8aa6b0', '#4a6070', '#d6c8d8'], glow: 0,
    hemiSky: '#fff2f4', hemiGround: '#a8909a', hemi: 1.3, sun: '#fff0ea', sunI: 1.45,
    weather: 'petal', rate: 7, step: 'petal', accent: '#ff8fc0', emblem: E.flower,
  },
  ruins: {
    sky: '#d8d2bc', tint: '#fff6e4', haze: '#e0d8c2', hazeAmt: 0.28, sat: 0.65,
    foliage: '#9aa858', foliageAmt: 0.4, skyTint: '#ecdcb8', skyAmt: 0.45,
    water: ['#7a9488', '#465a54', '#a8b8a4'], glow: 0,
    hemiSky: '#f8f0dc', hemiGround: '#9a927c', hemi: 1.25, sun: '#fff0d0', sunI: 1.55,
    weather: 'dust', rate: 1.5, step: 'dust', accent: '#d8c08a', emblem: E.column,
  },
  autumn: {
    sky: '#e6c49e', tint: '#ffe2c0', haze: '#ebcfaa', hazeAmt: 0.26, sat: 0.85,
    foliage: '#e8782a', foliageAmt: 0.85, skyTint: '#f4c088', skyAmt: 0.45,
    water: ['#7a8a80', '#40504c', '#b8b098'], glow: 0,
    hemiSky: '#ffeccc', hemiGround: '#9a7a5c', hemi: 1.2, sun: '#ffd8a8', sunI: 1.6,
    weather: 'autumn', rate: 6, step: 'autumn', accent: '#f08a3a', emblem: E.maple,
  },
  swamp: {
    sky: '#9eae94', tint: '#c8d8b4', haze: '#a8b898', hazeAmt: 0.42, sat: 0.55,
    foliage: '#5a6e34', foliageAmt: 0.55, skyTint: '#a4ac88', skyAmt: 0.65,
    water: ['#5a6e48', '#2e3a26', '#7e906a'], glow: 0,
    hemiSky: '#dce6c8', hemiGround: '#6a7258', hemi: 1.15, sun: '#e8f0d0', sunI: 1.2,
    weather: 'firefly', rate: 2.5, step: 'splashlet', accent: '#8aa04a', emblem: E.wave,
  },
  savanna: {
    sky: '#f0d89a', tint: '#fff0c8', haze: '#f2dfaa', hazeAmt: 0.25, sat: 0.8,
    foliage: '#d0b040', foliageAmt: 0.75, skyTint: '#fae0a0', skyAmt: 0.5,
    water: ['#7a9a96', '#466260', '#b8c4a8'], glow: 0,
    hemiSky: '#fff6d8', hemiGround: '#a8946a', hemi: 1.3, sun: '#ffe6b0', sunI: 1.7,
    weather: 'sand', rate: 2, step: 'dust', accent: '#e8b440', emblem: E.sun,
  },
  canopy: {
    sky: '#b4dcc8', tint: '#eaffee', haze: '#c6e2d2', hazeAmt: 0.2, sat: 0.85,
    foliage: '#3ab45a', foliageAmt: 0.35, skyTint: '#98e4d0', skyAmt: 0.3,
    water: ['#5e9a8c', '#2e5650', '#94c4b0'], glow: 0,
    hemiSky: '#f0f8e8', hemiGround: '#7c9a7a', hemi: 1.3, sun: '#fffae0', sunI: 1.55,
    weather: 'leaf', rate: 3, step: 'leaf', accent: '#5ac87a', emblem: E.tree,
  },
  desert: {
    sky: '#f4dcb0', tint: '#ffe8c4', haze: '#f6e2bc', hazeAmt: 0.34, sat: 0.6,
    foliage: '#c8a860', foliageAmt: 0.75, skyTint: '#fae6b8', skyAmt: 0.6,
    water: ['#5aa8a8', '#2e6a70', '#a8dcd0'], glow: 0,
    hemiSky: '#fff4dc', hemiGround: '#c4a878', hemi: 1.35, sun: '#fff0c8', sunI: 1.8,
    weather: 'sand', rate: 6, step: 'sand', accent: '#e8a050', emblem: E.cactus,
  },
  crystal: {
    sky: '#a89ac8', tint: '#d4c8ff', haze: '#b4a8d8', hazeAmt: 0.3, sat: 0.8,
    foliage: '#9068e0', foliageAmt: 0.7, skyTint: '#8c78d8', skyAmt: 0.6,
    water: ['#5a6aa8', '#2a2e5a', '#9aa8e8'], glow: 0.25,
    hemiSky: '#ece4ff', hemiGround: '#6a5e8a', hemi: 1.2, sun: '#e8e0ff', sunI: 1.35,
    weather: 'mote', rate: 5, step: 'mote', accent: '#b98cff', emblem: E.gem,
  },
  deep: {
    sky: '#8eaa9a', tint: '#c4dcc8', haze: '#9cb4a4', hazeAmt: 0.32, sat: 0.7,
    foliage: '#2a6a48', foliageAmt: 0.5, skyTint: '#86a894', skyAmt: 0.5,
    water: ['#4a7a6e', '#1e3e38', '#7ea896'], glow: 0,
    hemiSky: '#dceee0', hemiGround: '#5e7462', hemi: 1.15, sun: '#eef6e0', sunI: 1.3,
    weather: 'spore', rate: 1.5, step: 'leaf', accent: '#4a9a6a', emblem: E.eye,
  },
  frost: {
    sky: '#d4e2ee', tint: '#eaf4ff', haze: '#e4eef8', hazeAmt: 0.38, sat: 0.45,
    foliage: '#d8e8f4', foliageAmt: 0.85, skyTint: '#dce8f6', skyAmt: 0.5,
    water: ['#8ab4cc', '#4a6e88', '#e0f0fa'], glow: 0,
    hemiSky: '#f4f8ff', hemiGround: '#9aaabc', hemi: 1.35, sun: '#f0f6ff', sunI: 1.4,
    weather: 'snow', rate: 14, step: 'snow', accent: '#8ad0f4', emblem: E.flake,
  },
  volcano: {
    sky: '#6e4a44', tint: '#d0948a', haze: '#7a4e44', hazeAmt: 0.38, sat: 0.6,
    foliage: '#4a2018', foliageAmt: 0.85, skyTint: '#c84a28', skyAmt: 0.8,
    water: ['#ff8a2a', '#c43a14', '#ffd060'], glow: 1,
    hemiSky: '#ffd8c0', hemiGround: '#6a3a30', hemi: 1.15, sun: '#ffb080', sunI: 1.55,
    weather: 'ember', rate: 9, step: 'ember', accent: '#ff6a2a', emblem: E.flame,
  },
  night: {
    sky: '#2e3a5e', tint: '#7484b8', haze: '#3a4670', hazeAmt: 0.32, sat: 0.55,
    foliage: '#1e4658', foliageAmt: 0.6, skyTint: '#141c40', skyAmt: 0.9,
    water: ['#3a5a7e', '#182a44', '#7aa0c8'], glow: 0.15,
    hemiSky: '#a8b8f0', hemiGround: '#3a4058', hemi: 1.0, sun: '#c8d4ff', sunI: 0.9,
    weather: 'firefly', rate: 6, step: 'mote', accent: '#8aa4ff', emblem: E.moon,
  },
  // Other worlds: their skies are drawn by the SkyScape (see skies.ts), not the painted jungle.
  lunar: {
    sky: '#07081a', tint: '#ffffff', haze: '#10122a', hazeAmt: 0, sat: 1,
    foliage: '#888888', foliageAmt: 0, skyTint: '#000000', skyAmt: 0,
    water: ['#24223a', '#08070f', '#6a6884'], glow: 0.1,
    hemiSky: '#e4eaff', hemiGround: '#4a4a5a', hemi: 1.1, sun: '#ffffff', sunI: 1.9,
    weather: 'moondust', rate: 2, step: 'moondust', accent: '#b8c4e8', emblem: E.planet,
  },
  glacier: {
    sky: '#cfe6f2', tint: '#ffffff', haze: '#e4f2fa', hazeAmt: 0, sat: 1,
    foliage: '#888888', foliageAmt: 0, skyTint: '#000000', skyAmt: 0,
    water: ['#7ab4d4', '#2e6488', '#f4fbff'], glow: 0,
    hemiSky: '#f4faff', hemiGround: '#9ab4c8', hemi: 1.35, sun: '#fff8ee', sunI: 1.4,
    weather: 'snow', rate: 10, step: 'snow', accent: '#7fd4ff', emblem: E.tusk,
  },
  magma: {
    sky: '#2a0f0c', tint: '#ffffff', haze: '#3a1410', hazeAmt: 0, sat: 1,
    foliage: '#888888', foliageAmt: 0, skyTint: '#000000', skyAmt: 0,
    water: ['#ff6a1a', '#a02a0a', '#ffd060'], glow: 1,
    hemiSky: '#ffc0a0', hemiGround: '#5a2a20', hemi: 1.05, sun: '#ff9a60', sunI: 1.6,
    weather: 'ash', rate: 9, step: 'ember', accent: '#ff4a1a', emblem: E.flame,
  },
  candy: {
    sky: '#ffd6ea', tint: '#ffffff', haze: '#fff0f6', hazeAmt: 0, sat: 1,
    foliage: '#888888', foliageAmt: 0, skyTint: '#000000', skyAmt: 0,
    water: ['#7a4428', '#4a2414', '#c8864e'], glow: 0.15,
    hemiSky: '#fff0f8', hemiGround: '#c890b0', hemi: 1.35, sun: '#fff4f0', sunI: 1.5,
    weather: 'sprinkle', rate: 5, step: 'sprinkle', accent: '#ff5aa8', emblem: E.candy,
  },
};

/** Distance over which two biomes blend on each side of their border. */
export const BLEND = 16;

export interface BiomeMix {
  a: SectionTheme;
  b: SectionTheme;
  /** 0 = all `a`, 1 = all `b`. */
  t: number;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Which biomes are visible at world position `x`, and how far the blend between them is. */
export function biomeMix(x: number, out: BiomeMix = { a: 'entrance', b: 'entrance', t: 0 }): BiomeMix {
  const z = zoneIndexAt(x);
  const local = x - z * ZONE_LENGTH;
  if (z > 0 && local < BLEND) {
    out.a = zoneAt(z - 1).theme;
    out.b = zoneAt(z).theme;
    out.t = smooth(0.5 + local / (2 * BLEND));
  } else if (local > ZONE_LENGTH - BLEND) {
    out.a = zoneAt(z).theme;
    out.b = zoneAt(z + 1).theme;
    out.t = smooth((local - (ZONE_LENGTH - BLEND)) / (2 * BLEND));
  } else {
    out.a = out.b = zoneAt(z).theme;
    out.t = 0;
  }
  return out;
}

/** Parsed (linear) colours, so per-frame blending allocates nothing. */
const colorCache = new Map<string, THREE.Color>();
export function col(hex: string) {
  let c = colorCache.get(hex);
  if (!c) colorCache.set(hex, (c = new THREE.Color(hex)));
  return c;
}

/** `out` = colour `key` of biome a blended towards biome b. */
export function mixColor(out: THREE.Color, m: BiomeMix, pick: (l: BiomeLook) => string) {
  return out.copy(col(pick(BIOMES[m.a]))).lerp(col(pick(BIOMES[m.b])), m.t);
}

export function mixNum(m: BiomeMix, pick: (l: BiomeLook) => number) {
  const a = pick(BIOMES[m.a]);
  return a + (pick(BIOMES[m.b]) - a) * m.t;
}
