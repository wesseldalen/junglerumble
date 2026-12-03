import type { WorldId } from './worlds';

/**
 * Pure data description of a level. Level files only produce these objects; all behaviour
 * lives in the simulation systems, and all visuals in the render layer.
 */

export type SectionTheme =
  | 'entrance'
  | 'mushroom'
  | 'blossom'
  | 'ruins'
  | 'autumn'
  | 'swamp'
  | 'savanna'
  | 'canopy'
  | 'desert'
  | 'crystal'
  | 'deep'
  | 'frost'
  | 'volcano'
  | 'night'
  // Other worlds (see worlds.ts)
  | 'lunar'
  | 'glacier'
  | 'magma'
  | 'candy';

/** Visual material of a platform. Independent from its behaviour. */
export type PlatformLook =
  | 'grass'
  | 'island'
  | 'stone'
  | 'ruin'
  | 'wood'
  | 'plank'
  | 'mushroom'
  | 'log'
  | 'branch'
  | 'leaf'
  | 'pot'
  | 'crate'
  | 'swing'
  | 'seesaw'
  /** Invisible collider (the body of a hazard that draws itself, e.g. a dart trap). */
  | 'none';

export type PlatformBehavior =
  | { type: 'static' }
  | { type: 'moving'; dx: number; dy: number; period: number; phase?: number }
  | { type: 'falling'; delay: number; respawn: number }
  | { type: 'crumble'; delay: number; respawn: number }
  | { type: 'bounce'; power: number; heldPower: number }
  /** Pendulum: `def.x/y` is the bottom of the arc, the pivot is `length` above it. */
  | { type: 'swing'; length: number; amp: number; period: number; phase?: number }
  /** Tilts around its centre under the weight of whoever stands on it. */
  | { type: 'seesaw'; maxAngle: number }
  /** Crate: smashed by a head-bump from below, a hard landing or an explosion. */
  | { type: 'breakable'; respawn: number };

export interface PlatformDef {
  id: string;
  /** Centre position. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Visual depth (z). Collision depth is fixed. */
  d: number;
  look: PlatformLook;
  behavior: PlatformBehavior;
  theme: SectionTheme;
  /** Bridge planks belong to a group so the renderer can draw ropes between them. */
  group?: string;
  /** Mushrooms: visible stem length below the cap. */
  stem?: number;
}

export type EnemyType = 'beetle' | 'wasp' | 'sporecap' | 'roller' | 'snapjaw' | 'frog' | 'boar' | 'bird' | 'snail' | 'caterpillar' | 'fish';

export interface EnemyDef {
  id: string;
  type: EnemyType;
  /** Spawn position; for ground enemies `y` is the surface they stand on. */
  x: number;
  y: number;
  minX?: number;
  maxX?: number;
  speed?: number;
  ampX?: number;
  ampY?: number;
  period?: number;
  phase?: number;
  /** Frog: second perch. */
  x2?: number;
  y2?: number;
}

export type HazardType =
  | 'spikes'
  | 'thornbush'
  | 'rock'
  | 'branch'
  | 'swinglog'
  | 'crusher'
  | 'darttrap'
  /** Spawns barrels that roll along a surface and off its end. */
  | 'barrels'
  /** Lit by touch, explodes after a short fuse, smashing crates nearby. */
  | 'tnt'
  /** Floor spikes that shoot up on a timer (tips peek out just before). */
  | 'popspikes';

export interface HazardDef {
  id: string;
  type: HazardType;
  x: number;
  /** spikes/thornbush: surface y. rock/branch: spawn y. swinglog: pivot y. crusher: resting (top) y of its bottom face. darttrap: muzzle y. */
  y: number;
  w?: number;
  /** rock/branch: y where it shatters; crusher: lowest y of its bottom face. */
  groundY?: number;
  /** rock/branch: how far ahead of the hazard the player triggers it. */
  trigger?: number;
  length?: number;
  amp?: number;
  period?: number;
  phase?: number;
  /** darttrap: how far darts fly. barrels: how far they roll before dropping off. */
  range?: number;
  /** barrels: roll direction (-1 = left). */
  dir?: number;
  /** tnt: 'crate' or 'barrel'. */
  variant?: string;
}

export interface SectionDef {
  index: number;
  name: string;
  theme: SectionTheme;
  startX: number;
  endX: number;
}

export interface LevelDef {
  name: string;
  /** Which world it is set in (cosmetic; see worlds.ts). Defaults to the jungle. */
  world?: WorldId;
  start: { x: number; y: number };
  goal: { x: number; y: number };
  killY: number;
  waterY: number;
  length: number;
  sections: SectionDef[];
  platforms: PlatformDef[];
  enemies: EnemyDef[];
  hazards: HazardDef[];
}
