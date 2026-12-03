import type { WorldId } from '../../game/level/worlds';

/**
 * Painted-by-shader backdrops for the worlds beyond the jungle (the jungle keeps its painted
 * panorama): a sky gradient, stars, a sun / planet, aurora, clouds and three layers of hills
 * scrolling at different speeds. Drawn by `SkyScape` in Backdrop.tsx.
 */

/** Shape of a hill layer's skyline (the number the shader switches on). */
export const Ridge = { Hills: 0, Peaks: 1, Craters: 2, Cones: 3, Drops: 4 } as const;
export type Ridge = (typeof Ridge)[keyof typeof Ridge];

export interface SkyLayer {
  color: string;
  /** Skyline height as a fraction of the screen (from the bottom), and how much it varies. */
  base: number;
  amp: number;
  shape: Ridge;
  /** Parallax: how fast it scrolls with the camera (0 = fixed, 1 = with the track). */
  speed: number;
  /** Second colour, for snow caps, glowing vents or a lighter top edge. */
  cap: string;
}

export interface SkyLook {
  top: string;
  bottom: string;
  stars: number;
  /** Sun, planet or moon on the sky: centre (screen fractions), radius (of screen height), colours. */
  body: { x: number; y: number; r: number; color: string; color2: string; kind: 'earth' | 'sun' | 'moon'; halo: number };
  aurora: number;
  auroraColor: string;
  clouds: number;
  cloudColor: string;
  layers: [SkyLayer, SkyLayer, SkyLayer];
}

export const SKIES: Record<Exclude<WorldId, 'jungle'>, SkyLook> = {
  moon: {
    top: '#02030a',
    bottom: '#14162c',
    stars: 1,
    body: { x: 0.78, y: 0.76, r: 0.1, color: '#3a7ad8', color2: '#5ab45a', kind: 'earth', halo: 0.5 },
    aurora: 0,
    auroraColor: '#000000',
    clouds: 0,
    cloudColor: '#000000',
    layers: [
      { color: '#3a3a48', base: 0.58, amp: 0.12, shape: Ridge.Peaks, speed: 0.03, cap: '#5a5a6a' },
      { color: '#5c5c6a', base: 0.47, amp: 0.08, shape: Ridge.Craters, speed: 0.07, cap: '#8a8a98' },
      { color: '#7c7c8a', base: 0.38, amp: 0.06, shape: Ridge.Craters, speed: 0.14, cap: '#a8a8b4' },
    ],
  },
  iceage: {
    top: '#7fb4d8',
    bottom: '#e6f4fa',
    stars: 0,
    body: { x: 0.22, y: 0.76, r: 0.07, color: '#fffaf0', color2: '#fff4d8', kind: 'sun', halo: 0.9 },
    aurora: 0.85,
    auroraColor: '#6af0c0',
    clouds: 0.35,
    cloudColor: '#ffffff',
    layers: [
      { color: '#a8c8de', base: 0.58, amp: 0.2, shape: Ridge.Peaks, speed: 0.03, cap: '#ffffff' },
      { color: '#7fa8c8', base: 0.47, amp: 0.14, shape: Ridge.Peaks, speed: 0.07, cap: '#eef8ff' },
      { color: '#cfe4f2', base: 0.38, amp: 0.05, shape: Ridge.Hills, speed: 0.14, cap: '#ffffff' },
    ],
  },
  volcano: {
    top: '#1a0606',
    bottom: '#8a2a10',
    stars: 0,
    body: { x: 0.8, y: 0.8, r: 0.06, color: '#ff6a3a', color2: '#ffb070', kind: 'moon', halo: 0.6 },
    aurora: 0,
    auroraColor: '#000000',
    clouds: 0.5,
    cloudColor: '#3a2220',
    layers: [
      { color: '#3a1612', base: 0.56, amp: 0.15, shape: Ridge.Cones, speed: 0.03, cap: '#ff7a20' },
      { color: '#241010', base: 0.46, amp: 0.08, shape: Ridge.Peaks, speed: 0.07, cap: '#4a1c14' },
      { color: '#160a0a', base: 0.38, amp: 0.05, shape: Ridge.Hills, speed: 0.14, cap: '#30120e' },
    ],
  },
  candy: {
    top: '#ffb0d8',
    bottom: '#fff0e0',
    stars: 0,
    body: { x: 0.2, y: 0.78, r: 0.08, color: '#fff27a', color2: '#ffd04a', kind: 'sun', halo: 0.7 },
    aurora: 0,
    auroraColor: '#000000',
    clouds: 0.8,
    cloudColor: '#ffffff',
    layers: [
      { color: '#d8b0ff', base: 0.58, amp: 0.07, shape: Ridge.Drops, speed: 0.03, cap: '#f4e4ff' },
      { color: '#8ae0c8', base: 0.47, amp: 0.08, shape: Ridge.Hills, speed: 0.07, cap: '#d8fff0' },
      { color: '#ff8cc0', base: 0.38, amp: 0.05, shape: Ridge.Drops, speed: 0.14, cap: '#ffffff' },
    ],
  },
};
