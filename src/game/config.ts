/**
 * Movement tuning. Units are metres / seconds; characters are up to ~1.4m tall.
 * Jump apex ≈ v² / 2g = 15.6² / 76 ≈ 3.2m. A full-speed jump covers ~5.5m, sprinting ~7.5m.
 */
export const PLAYER = {
  radius: 0.4,
  halfHeight: 0.3, // capsule half-height of the cylinder part
  halfExtentY: 0.7, // halfHeight + radius: centre-to-feet distance
  skin: 0.02,

  runSpeed: 7.5,
  sprintSpeed: 10.5,
  groundAccel: 58,
  groundDecel: 70,
  turnAccel: 120,
  airAccel: 40,
  airDecel: 10,

  jumpVelocity: 15.6,
  gravityUp: 38,
  gravityDown: 62,
  jumpCutGravity: 2.6, // gravity multiplier while rising with jump released
  apexHangGravity: 0.6, // gravity multiplier near apex while jump is held
  apexHangThreshold: 2.2,
  maxFallSpeed: 24,

  coyoteTime: 0.1,
  jumpBuffer: 0.13,
  landAnimTime: 0.16,

  stompBounce: 12,
  stompBounceHeld: 16.5,
  stepDistance: 1.25,
} as const;

export const CHASE = {
  startDelay: 5,
  startOffset: 20,
  baseSpeed: 2.2,
  rampPerSecond: 0.025,
  maxSpeed: 6.4,
  /** If the player is far ahead the bramble catches up faster so pressure never disappears. */
  catchUpGap: 32,
  catchUpFactor: 0.35,
} as const;
