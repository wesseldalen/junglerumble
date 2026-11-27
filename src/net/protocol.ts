import type { AnimationState, DeathCause, InputState, PlayerState } from '../game/types';
import type { InputMessage, PlayerSnap } from './types';

/** Compact encodings for the network messages. */

export const INPUT_LEFT = 1;
export const INPUT_RIGHT = 2;
export const INPUT_JUMP = 4;
export const INPUT_SPRINT = 8;

export const FLAG_FACING_RIGHT = 1;
export const FLAG_GROUNDED = 2;
export const FLAG_ALIVE = 4;
export const FLAG_SPRINT = 8;
export const FLAG_JUMPING = 16;

export const ANIMS: AnimationState[] = ['idle', 'run', 'jump', 'fall', 'land', 'victory', 'eliminated'];

export function inputBits(i: InputState) {
  return (i.left ? INPUT_LEFT : 0) | (i.right ? INPUT_RIGHT : 0) | (i.jump ? INPUT_JUMP : 0) | (i.sprint ? INPUT_SPRINT : 0);
}

export function inputFromMessage(m: InputMessage | undefined, jumpPressed: boolean): InputState {
  const b = m?.b ?? 0;
  return { left: !!(b & INPUT_LEFT), right: !!(b & INPUT_RIGHT), jump: !!(b & INPUT_JUMP), sprint: !!(b & INPUT_SPRINT), jumpPressed };
}

const r2 = (v: number) => Math.round(v * 100) / 100;

export function encodePlayer(p: PlayerState, ack: number): PlayerSnap {
  const s: PlayerSnap = {
    x: r2(p.position.x),
    y: r2(p.position.y),
    u: r2(p.velocity.x),
    v: r2(p.velocity.y),
    f:
      (p.facing > 0 ? FLAG_FACING_RIGHT : 0) |
      (p.isGrounded ? FLAG_GROUNDED : 0) |
      (p.isAlive ? FLAG_ALIVE : 0) |
      (p.isSprinting ? FLAG_SPRINT : 0) |
      (p.isJumping ? FLAG_JUMPING : 0),
    a: Math.max(0, ANIMS.indexOf(p.currentAnimation)),
    q: ack,
    m: Math.max(0, Math.floor(p.stats.maxX - p.stats.startX)),
  };
  if (p.eliminatedBy) s.d = p.eliminatedBy;
  return s;
}

export const isAliveFlag = (f: number) => (f & FLAG_ALIVE) !== 0;
export const causeOf = (s: PlayerSnap): DeathCause => (s.d as DeathCause) ?? 'water';
