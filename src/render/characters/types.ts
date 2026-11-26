import type * as THREE from 'three';
import type { AnimationState } from '../../game/types';

/** Everything a character's animator needs to know, independent of where it comes from. */
export interface CharacterPose {
  x: number;
  /** Feet position. */
  y: number;
  vx: number;
  vy: number;
  grounded: boolean;
  anim: AnimationState;
  animTime: number;
  facing: 1 | -1;
  sprinting: boolean;
  /** Ground height below the character, for the blob shadow. */
  shadowY: number | null;
  /** Face the camera (character select) instead of turning towards the run direction. */
  front?: boolean;
}

/**
 * Animatable parts every character model registers. Index 0 of paired parts is the character's
 * left side (+x), index 1 its right. Limbs hang/extend along -y from their pivot; tail segments
 * extend along -z and are nested (each one is the parent of the next).
 */
export interface Rig {
  body: THREE.Object3D | null;
  head: THREE.Object3D | null;
  legs: (THREE.Object3D | null)[];
  arms: (THREE.Object3D | null)[];
  tail: (THREE.Object3D | null)[];
  eyes: (THREE.Object3D | null)[];
  ears: (THREE.Object3D | null)[];
}

export interface ModelProps {
  rig: Rig;
  castShadow: boolean;
}

export function createRig(): Rig {
  return { body: null, head: null, legs: [null, null], arms: [null, null], tail: [], eyes: [], ears: [] };
}
