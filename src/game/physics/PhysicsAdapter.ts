import type { Vec2 } from '../math';
import type { PlatformDef } from '../level/types';

export interface MoveResult {
  /** Translation actually applied after collision resolution. */
  dx: number;
  dy: number;
  grounded: boolean;
  groundId: string | null;
  hitCeiling: boolean;
  /** Platform hit from below this step, if any. */
  ceilingId: string | null;
  hitWall: boolean;
}

/**
 * The only surface the simulation uses to talk to the physics engine.
 * Keeps game rules engine-agnostic and lets tests or a future server run the same simulation.
 */
export interface PhysicsAdapter {
  addPlayer(id: string, position: Vec2): void;
  removePlayer(id: string): void;
  /**
   * Sweep the player's collider by `desired`, sliding along obstacles. `carry` is the motion of
   * the platform the player stands on; it is applied directly (the platform is known to be free
   * space for its rider) so riding is exact and never snags on the platform surface.
   */
  movePlayer(id: string, from: Vec2, desired: Vec2, carry: Vec2): MoveResult;
  addPlatform(def: PlatformDef): void;
  removePlatform(id: string): void;
  /** Called every step for non-static platforms. Applied on the next physics step. */
  setPlatformPose(id: string, x: number, y: number, rot: number): void;
  setPlatformEnabled(id: string, enabled: boolean): void;
  dispose(): void;
}
