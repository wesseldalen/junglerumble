import type RAPIER from '@dimforge/rapier3d-compat';
import { PLAYER } from '../config';
import type { PlatformDef } from '../level/types';
import type { Vec2 } from '../math';
import type { MoveResult, PhysicsAdapter } from './PhysicsAdapter';

type RapierModule = typeof RAPIER;

interface BodyEntry {
  body: RAPIER.RigidBody;
  collider: RAPIER.Collider;
}

/** Collision depth for platforms; gameplay happens on the z = 0 plane. */
const PLATFORM_HALF_DEPTH = 1;
const GROUND_NORMAL_Y = 0.6;
/** Disabled platforms are parked here; disabling the collider alone does not stop the controller from seeing it. */
const PARK_Y = -1000;

/**
 * Rapier implementation. Players are kinematic capsules moved through Rapier's
 * KinematicCharacterController (swept collision, sliding, ground detection, snap-to-ground).
 *
 * Platforms are always `fixed` bodies that we teleport each step. This is deliberate: the
 * controller implicitly drags characters along with *kinematic* bodies by their velocity,
 * which would double up with (and fight) the simulation's own deterministic carry logic.
 */
export class RapierPhysics implements PhysicsAdapter {
  private readonly R: RapierModule;
  private readonly world: RAPIER.World;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly players = new Map<string, BodyEntry>();
  private readonly platforms = new Map<string, BodyEntry>();
  private readonly colliderToPlatform = new Map<number, string>();
  private readonly playerColliders = new Set<number>();
  private readonly lastGround = new Map<string, string | null>();
  private readonly platformEnabled = new Map<string, boolean>();
  private readonly platformPose = new Map<string, { x: number; y: number; rot: number }>();
  private readonly ignorePlayers: (c: RAPIER.Collider) => boolean;

  constructor(R: RapierModule, world: RAPIER.World) {
    this.R = R;
    this.world = world;
    this.controller = world.createCharacterController(PLAYER.skin);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setSlideEnabled(true);
    this.controller.setMaxSlopeClimbAngle((50 * Math.PI) / 180);
    this.controller.setMinSlopeSlideAngle((60 * Math.PI) / 180);
    this.controller.setApplyImpulsesToDynamicBodies(false);
    this.controller.enableSnapToGround(0.12);
    // Walk up small lips (e.g. onto mushroom caps) instead of snagging on them.
    this.controller.enableAutostep(0.35, 0.15, false);
    this.ignorePlayers = (c) => !this.playerColliders.has(c.handle);
  }

  addPlayer(id: string, position: Vec2) {
    const body = this.world.createRigidBody(
      this.R.RigidBodyDesc.kinematicPositionBased().setTranslation(position.x, position.y, 0),
    );
    const collider = this.world.createCollider(this.R.ColliderDesc.capsule(PLAYER.halfHeight, PLAYER.radius), body);
    this.players.set(id, { body, collider });
    this.playerColliders.add(collider.handle);
  }

  removePlayer(id: string) {
    const entry = this.players.get(id);
    if (!entry) return;
    this.playerColliders.delete(entry.collider.handle);
    this.world.removeRigidBody(entry.body);
    this.players.delete(id);
  }

  movePlayer(id: string, from: Vec2, desired: Vec2, carry: Vec2): MoveResult {
    const entry = this.players.get(id);
    if (!entry) return { dx: desired.x + carry.x, dy: desired.y + carry.y, grounded: false, groundId: null, hitCeiling: false, ceilingId: null, hitWall: false };

    // Snapping while moving upwards would glue the player to the floor on jump.
    if (desired.y > 0) this.controller.disableSnapToGround();
    else this.controller.enableSnapToGround(0.12);

    this.controller.computeColliderMovement(
      entry.collider,
      { x: desired.x, y: desired.y, z: 0 },
      this.R.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined,
      this.ignorePlayers,
    );
    const moved = this.controller.computedMovement();
    const grounded = this.controller.computedGrounded();

    let groundId: string | null = null;
    let hitCeiling = false;
    let ceilingId: string | null = null;
    const n = this.controller.numComputedCollisions();
    for (let i = 0; i < n; i++) {
      const c = this.controller.computedCollision(i);
      if (!c || !c.collider) continue;
      // normal1 is the world-space outward normal of the obstacle.
      if (c.normal1.y > GROUND_NORMAL_Y) {
        groundId = this.colliderToPlatform.get(c.collider.handle) ?? groundId;
      } else if (c.normal1.y < -GROUND_NORMAL_Y) {
        hitCeiling = true;
        ceilingId = this.colliderToPlatform.get(c.collider.handle) ?? ceilingId;
      }
    }
    if (grounded && groundId === null) groundId = this.lastGround.get(id) ?? null;
    this.lastGround.set(id, grounded ? groundId : null);

    const hitWall = Math.abs(desired.x) > 1e-5 && Math.abs(moved.x) < Math.abs(desired.x) * 0.5;
    if (desired.y > 1e-5 && moved.y < desired.y * 0.5) hitCeiling = true;

    const dx = moved.x + carry.x;
    const dy = moved.y + carry.y;
    entry.body.setNextKinematicTranslation({ x: from.x + dx, y: from.y + dy, z: 0 });
    return { dx, dy, grounded, groundId, hitCeiling, ceilingId, hitWall };
  }

  addPlatform(def: PlatformDef) {
    const body = this.world.createRigidBody(this.R.RigidBodyDesc.fixed().setTranslation(def.x, def.y, 0));
    const collider = this.world.createCollider(
      this.R.ColliderDesc.cuboid(def.w / 2, def.h / 2, PLATFORM_HALF_DEPTH).setFriction(0),
      body,
    );
    this.platforms.set(def.id, { body, collider });
    this.colliderToPlatform.set(collider.handle, def.id);
    this.platformEnabled.set(def.id, true);
    this.platformPose.set(def.id, { x: def.x, y: def.y, rot: 0 });
  }

  setPlatformPose(id: string, x: number, y: number, rot: number) {
    const pose = this.platformPose.get(id);
    if (!pose) return;
    pose.x = x;
    pose.y = y;
    pose.rot = rot;
    this.applyPose(id);
  }

  setPlatformEnabled(id: string, enabled: boolean) {
    if (this.platformEnabled.get(id) === enabled) return;
    this.platformEnabled.set(id, enabled);
    this.applyPose(id);
  }

  private applyPose(id: string) {
    const entry = this.platforms.get(id);
    const pose = this.platformPose.get(id);
    if (!entry || !pose) return;
    const enabled = this.platformEnabled.get(id) ?? true;
    entry.body.setTranslation({ x: pose.x, y: enabled ? pose.y : PARK_Y, z: 0 }, false);
    const half = pose.rot / 2;
    entry.body.setRotation({ x: 0, y: 0, z: Math.sin(half), w: Math.cos(half) }, false);
  }

  dispose() {
    try {
      for (const id of [...this.players.keys()]) this.removePlayer(id);
      for (const entry of this.platforms.values()) this.world.removeRigidBody(entry.body);
      this.world.removeCharacterController(this.controller);
    } catch {
      // The world may already have been freed when the whole physics scene unmounts.
    }
    this.players.clear();
    this.platforms.clear();
    this.colliderToPlatform.clear();
  }
}
