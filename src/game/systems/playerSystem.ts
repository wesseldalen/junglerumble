import { PLAYER } from '../config';
import { approach } from '../math';
import type { AnimationState, InputState, PlayerState } from '../types';
import type { GameSimulation } from '../GameSimulation';

export function createPlayerState(id: string, x: number, y: number): PlayerState {
  return {
    id,
    position: { x, y },
    velocity: { x: 0, y: 0 },
    facing: 1,
    isGrounded: false,
    isJumping: false,
    isAlive: true,
    isMoving: false,
    isSprinting: false,
    hasFinished: false,
    currentAnimation: 'fall',
    animationTime: 0,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    landTimer: 0,
    groundId: null,
    stepAccumulator: 0,
    lastImpact: 0,
    stats: { stomps: 0, startX: x, maxX: x },
    eliminatedBy: null,
    sectionIndex: 0,
  };
}

/**
 * Launch the player upwards. Player jumps are `cuttable` (releasing jump shortens them);
 * mushroom bounces and stomps are not, they use a separate "held" power instead.
 */
export function launchPlayer(p: PlayerState, vy: number, cuttable = false) {
  p.velocity.y = vy;
  p.isGrounded = false;
  p.isJumping = cuttable;
  p.coyoteTimer = 0;
  p.jumpBufferTimer = 0;
  p.groundId = null;
}

/** Integrates one player's movement for a single step. */
export function updatePlayer(sim: GameSimulation, p: PlayerState, input: InputState, dt: number) {
  const physics = sim.physics;
  if (!physics) return;

  const controllable = p.isAlive && !p.hasFinished;
  const dir = controllable ? (input.right ? 1 : 0) - (input.left ? 1 : 0) : 0;
  const sprinting = controllable && input.sprint && dir !== 0;
  const maxSpeed = sprinting ? PLAYER.sprintSpeed : PLAYER.runSpeed;

  if (!p.isAlive) {
    p.velocity.x = 0;
    p.velocity.y = 0;
    setAnimation(p, 'eliminated', dt);
    return;
  }

  // ── Horizontal: snappy acceleration, faster turnaround, lighter air control.
  const vx = p.velocity.x;
  let accel: number;
  if (p.isGrounded) {
    if (dir === 0) accel = PLAYER.groundDecel;
    else if (vx !== 0 && Math.sign(vx) !== dir) accel = PLAYER.turnAccel;
    else accel = PLAYER.groundAccel;
  } else {
    accel = dir === 0 ? PLAYER.airDecel : PLAYER.airAccel;
  }
  // When above max speed (e.g. sprint released) bleed off gently instead of snapping.
  const target = dir * maxSpeed;
  if (Math.abs(vx) > maxSpeed && Math.sign(vx) === dir) accel = PLAYER.airDecel;
  p.velocity.x = approach(vx, target, accel * dt);
  if (dir !== 0) p.facing = dir as 1 | -1;
  p.isSprinting = sprinting;

  // ── Jump timers: coyote time lets you jump just after leaving a ledge, the buffer
  // remembers a press made just before landing.
  if (p.isGrounded) p.coyoteTimer = PLAYER.coyoteTime;
  else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  if (controllable && input.jumpPressed) p.jumpBufferTimer = PLAYER.jumpBuffer;
  else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

  if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
    launchPlayer(p, PLAYER.jumpVelocity, true);
    sim.emit({ type: 'jump', playerId: p.id, x: p.position.x, y: p.position.y - PLAYER.halfExtentY });
  }

  // ── Gravity with variable jump height and a slight hang at the apex.
  let g = p.velocity.y > 0 ? PLAYER.gravityUp : PLAYER.gravityDown;
  if (p.velocity.y > 0 && !input.jump && p.isJumping) g *= PLAYER.jumpCutGravity;
  else if (input.jump && Math.abs(p.velocity.y) < PLAYER.apexHangThreshold && !p.isGrounded) g *= PLAYER.apexHangGravity;
  p.velocity.y = Math.max(p.velocity.y - g * dt, -PLAYER.maxFallSpeed);
  if (p.velocity.y <= 0) p.isJumping = false;

  // ── Move through the physics engine, riding whatever platform we stood on.
  let carryX = 0;
  let carryY = 0;
  if (p.groundId) {
    const plat = sim.platformById.get(p.groundId);
    if (plat && plat.enabled) {
      // Move with the platform, including its rotation (seesaws): rotate our offset from its
      // previous centre by the rotation it made this step.
      const rx = p.position.x - (plat.x - plat.dx);
      const ry = p.position.y - (plat.y - plat.dy);
      const c = Math.cos(plat.drot);
      const sn = Math.sin(plat.drot);
      carryX = plat.x + rx * c - ry * sn - p.position.x;
      carryY = plat.y + rx * sn + ry * c - p.position.y;
    }
  }
  const wasGrounded = p.isGrounded;
  const fallSpeed = p.velocity.y;
  const res = physics.movePlayer(
    p.id,
    p.position,
    { x: p.velocity.x * dt, y: p.velocity.y * dt },
    { x: carryX, y: carryY },
  );
  p.position.x += res.dx;
  p.position.y += res.dy;

  if (res.hitWall) p.velocity.x = 0;
  if (res.hitCeiling && p.velocity.y > 0 && res.ceilingId) sim.onPlayerBump(p, res.ceilingId);
  if (res.hitCeiling && p.velocity.y > 0) {
    p.velocity.y = 0;
    p.isJumping = false;
  }

  // A rising lift moves us upwards, which the controller does not report as grounded.
  const riding = !res.grounded && wasGrounded && carryY > 0 && p.velocity.y <= 0;
  const grounded = (res.grounded || riding) && p.velocity.y <= 0;
  p.isGrounded = grounded;
  p.groundId = grounded ? (riding ? p.groundId : res.groundId) : null;
  if (grounded) {
    p.velocity.y = 0;
    p.isJumping = false;
  }

  if (grounded && !wasGrounded) {
    p.lastImpact = -fallSpeed;
    p.landTimer = PLAYER.landAnimTime;
    sim.emit({ type: 'land', playerId: p.id, x: p.position.x, y: p.position.y - PLAYER.halfExtentY, impact: -fallSpeed });
  }
  if (grounded && p.groundId) sim.onPlayerStand(p, p.groundId);

  // Footsteps
  p.isMoving = Math.abs(p.velocity.x) > 0.6;
  if (p.isGrounded && p.isMoving) {
    p.stepAccumulator += Math.abs(res.dx - carryX);
    const stride = PLAYER.stepDistance * (sprinting ? 1.25 : 1);
    if (p.stepAccumulator > stride) {
      p.stepAccumulator = 0;
      sim.emit({ type: 'step', playerId: p.id, x: p.position.x, y: p.position.y - PLAYER.halfExtentY, sprint: sprinting });
    }
  }

  p.landTimer = Math.max(0, p.landTimer - dt);
  p.stats.maxX = Math.max(p.stats.maxX, p.position.x);

  setAnimation(p, resolveAnimation(p), dt);
}

function resolveAnimation(p: PlayerState): AnimationState {
  if (!p.isAlive) return 'eliminated';
  if (p.hasFinished) return 'victory';
  if (p.isGrounded) {
    if (p.landTimer > 0 && p.lastImpact > 8) return 'land';
    return p.isMoving ? 'run' : 'idle';
  }
  return p.velocity.y > 0 ? 'jump' : 'fall';
}

function setAnimation(p: PlayerState, anim: AnimationState, dt: number) {
  if (p.currentAnimation !== anim) {
    p.currentAnimation = anim;
    p.animationTime = 0;
  } else {
    p.animationTime += dt;
  }
}
