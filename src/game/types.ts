import type { Vec2 } from './math';
import type { EnemyDef, HazardDef, PlatformDef } from './level/types';

export type AnimationState = 'idle' | 'run' | 'jump' | 'fall' | 'land' | 'victory' | 'eliminated';

/** One input sample for one player. Produced locally by InputManager; later also by the network. */
export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  sprint: boolean;
  /** True for exactly one sample after the jump button went down. */
  jumpPressed: boolean;
}

export const EMPTY_INPUT: InputState = { left: false, right: false, jump: false, sprint: false, jumpPressed: false };

export type DeathCause =
  | 'water'
  | 'bramble'
  | 'spikes'
  | 'thornbush'
  | 'rock'
  | 'branch'
  | 'swinglog'
  | 'crusher'
  | 'dart'
  | 'beetle'
  | 'wasp'
  | 'sporecap'
  | 'roller'
  | 'snapjaw'
  | 'frog'
  | 'boar'
  | 'bird'
  | 'snail'
  | 'caterpillar'
  | 'fish'
  | 'barrel'
  | 'tnt'
  /** Multiplayer: the player's connection dropped mid-match. */
  | 'disconnect';

export interface PlayerStats {
  stomps: number;
  startX: number;
  maxX: number;
}

export interface PlayerState {
  id: string;
  position: Vec2;
  velocity: Vec2;
  facing: 1 | -1;
  isGrounded: boolean;
  isJumping: boolean;
  isAlive: boolean;
  isMoving: boolean;
  isSprinting: boolean;
  hasFinished: boolean;
  currentAnimation: AnimationState;
  /** Seconds spent in currentAnimation. */
  animationTime: number;

  coyoteTimer: number;
  jumpBufferTimer: number;
  landTimer: number;
  /** Platform id the player is standing on (for carrying and triggers). */
  groundId: string | null;
  stepAccumulator: number;
  /** Vertical speed at the last landing, used for landing effects. */
  lastImpact: number;

  stats: PlayerStats;
  eliminatedBy: DeathCause | null;
  sectionIndex: number;
}

// ───────────────────────── Runtime entity state ─────────────────────────

export type PlatformPhase = 'idle' | 'triggered' | 'falling' | 'gone' | 'respawning';

export interface PlatformRuntime {
  def: PlatformDef;
  x: number;
  y: number;
  /** Movement since the previous step (used to carry players). */
  dx: number;
  dy: number;
  rot: number;
  phase: PlatformPhase;
  timer: number;
  vy: number;
  enabled: boolean;
  /** 0..1 visual shake intensity for triggered platforms. */
  shake: number;
  /** 0..1 squash amount for bounce pads. */
  squash: number;
  /** 0..1 visual opacity, used when respawning. */
  opacity: number;
  /** Rotation change since the previous step (seesaws), for carrying riders. */
  drot: number;
  /** Seesaw angular velocity. */
  angVel: number;
  /** World time when the current collapse (or crate break) began; -Infinity if never. */
  cycleStart: number;
}

export interface EnemyRuntime {
  def: EnemyDef;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  alive: boolean;
  state: string;
  timer: number;
  /** Seconds since defeat, for the squash animation. */
  deathTimer: number;
  /** Free running animation phase. */
  phase: number;
  /** Hop progress for frogs (0..1), extension for snapjaws (0..1), puff for sporecaps. */
  t: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface Dart {
  x: number;
  y: number;
  vx: number;
  life: number;
}

export interface Barrel {
  x: number;
  y: number;
  vy: number;
  rot: number;
  travelled: number;
}

export interface HazardRuntime {
  def: HazardDef;
  x: number;
  y: number;
  state: string;
  timer: number;
  vy: number;
  /** Swinging log angle. */
  angle: number;
  /** 0..1 warning intensity (shaking rocks, glowing dart eyes, crusher rumble). */
  warn: number;
  darts: Dart[];
  barrels: Barrel[];
}

export interface ChaseState {
  enabled: boolean;
  active: boolean;
  x: number;
  speed: number;
}

export type GameEvent =
  | { type: 'jump'; playerId: string; x: number; y: number }
  | { type: 'land'; playerId: string; x: number; y: number; impact: number }
  | { type: 'step'; playerId: string; x: number; y: number; sprint: boolean }
  | { type: 'bounce'; playerId: string; x: number; y: number }
  | { type: 'stomp'; playerId: string; x: number; y: number; enemy: EnemyDef['type'] }
  | { type: 'eliminated'; playerId: string; cause: DeathCause; x: number; y: number }
  | { type: 'victory'; playerId: string; x: number; y: number }
  | { type: 'crumble'; x: number; y: number }
  | { type: 'platformTrigger'; x: number; y: number }
  | { type: 'shatter'; x: number; y: number; kind: 'rock' | 'branch' | 'crate' }
  | { type: 'explosion'; x: number; y: number }
  | { type: 'fuse'; x: number; y: number }
  | { type: 'hazardWarn'; x: number; y: number; kind: HazardDef['type'] }
  | { type: 'slam'; x: number; y: number }
  | { type: 'dart'; x: number; y: number }
  | { type: 'enemyAlert'; x: number; y: number; enemy: EnemyDef['type'] }
  | { type: 'puff'; x: number; y: number }
  | { type: 'splash'; x: number; y: number }
  | { type: 'section'; playerId: string; index: number; name: string };

export type GameStatus = 'running' | 'eliminated' | 'victory';
