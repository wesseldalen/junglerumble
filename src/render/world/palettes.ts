import * as THREE from 'three';
import type { LevelDef, SectionTheme } from '../../game/level/types';
import { smoothstep } from '../../game/math';

export interface Palette {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fog: THREE.Color;
  fogNear: number;
  fogFar: number;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemi: number;
  sun: THREE.Color;
  sunIntensity: number;
  water: THREE.Color;
  waterGlow: THREE.Color;
}

const c = (hex: string) => new THREE.Color(hex);

/**
 * Bright, cheerful toy-world lighting: saturated blue sky fading to a warm pastel horizon,
 * a strong coloured sky fill (soft, low-contrast shading), a warm but gentle sun, and pastel
 * aerial fog that melts distant layers into the sky. Sections only nudge the mood.
 */
export const PALETTES: Record<SectionTheme, Palette> = {
  entrance: {
    skyTop: c('#4fa8f5'), skyHorizon: c('#c9ecff'), fog: c('#bfe4fa'), fogNear: 50, fogFar: 200,
    hemiSky: c('#d9eeff'), hemiGround: c('#9fc77a'), hemi: 1.37, sun: c('#fff1d6'), sunIntensity: 2.62,
    water: c('#3fc4d8'), waterGlow: c('#c8fbff'),
  },
  mushroom: {
    skyTop: c('#6a9ff2'), skyHorizon: c('#e6dcff'), fog: c('#d6dcfa'), fogNear: 48, fogFar: 190,
    hemiSky: c('#e6e4ff'), hemiGround: c('#a7b97f'), hemi: 1.37, sun: c('#fff0e6'), sunIntensity: 2.50,
    water: c('#4bb8e0'), waterGlow: c('#d8f2ff'),
  },
  ruins: {
    skyTop: c('#52a6f2'), skyHorizon: c('#fbe9cc'), fog: c('#f0e4cf'), fogNear: 50, fogFar: 200,
    hemiSky: c('#fff1dc'), hemiGround: c('#b8b07a'), hemi: 1.37, sun: c('#ffe7c4'), sunIntensity: 2.75,
    water: c('#3fc0c8'), waterGlow: c('#d0fff4'),
  },
  deep: {
    skyTop: c('#3f97e6'), skyHorizon: c('#cdeee0'), fog: c('#bfe6d8'), fogNear: 46, fogFar: 180,
    hemiSky: c('#d7f2e8'), hemiGround: c('#86b46c'), hemi: 1.30, sun: c('#f8f2da'), sunIntensity: 2.38,
    water: c('#36b8b0'), waterGlow: c('#c4fff0'),
  },
  canopy: {
    skyTop: c('#4aa6fa'), skyHorizon: c('#ffe6d2'), fog: c('#fbe2d6'), fogNear: 54, fogFar: 220,
    hemiSky: c('#ffffff'), hemiGround: c('#b4cd84'), hemi: 1.44, sun: c('#ffe6c8'), sunIntensity: 2.75,
    water: c('#48c6e0'), waterGlow: c('#d6faff'),
  },
};

const scratch: Palette = {
  skyTop: new THREE.Color(), skyHorizon: new THREE.Color(), fog: new THREE.Color(), fogNear: 20, fogFar: 0,
  hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), hemi: 0.00, sun: new THREE.Color(), sunIntensity: 0.00,
  water: new THREE.Color(), waterGlow: new THREE.Color(),
};

const BLEND = 12;

/** Palette at world x, blending smoothly across section borders. Returns a shared object. */
export function paletteAt(level: LevelDef, x: number): Palette {
  const secs = level.sections;
  let i = 0;
  while (i < secs.length - 1 && x >= secs[i + 1].startX) i++;
  const cur = PALETTES[secs[i].theme];
  let other = cur;
  let t = 0;
  if (i < secs.length - 1 && x > secs[i + 1].startX - BLEND) {
    other = PALETTES[secs[i + 1].theme];
    t = 0.5 * smoothstep(secs[i + 1].startX - BLEND, secs[i + 1].startX, x);
  } else if (i > 0 && x < secs[i].startX + BLEND) {
    other = PALETTES[secs[i - 1].theme];
    t = 0.5 * (1 - smoothstep(secs[i].startX, secs[i].startX + BLEND, x));
  }
  for (const k of ['skyTop', 'skyHorizon', 'fog', 'hemiSky', 'hemiGround', 'sun', 'water', 'waterGlow'] as const) {
    scratch[k].copy(cur[k]).lerp(other[k], t);
  }
  for (const k of ['fogNear', 'fogFar', 'hemi', 'sunIntensity'] as const) {
    scratch[k] = cur[k] + (other[k] - cur[k]) * t;
  }
  return scratch;
}
