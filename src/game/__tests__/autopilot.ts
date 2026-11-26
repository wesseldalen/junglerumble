import { PLAYER } from '../config';
import type { GameSimulation } from '../GameSimulation';
import type { InputState, PlayerState } from '../types';
import { enemyHitbox } from '../systems/enemySystem';

export interface Wait {
  /** Hold position once the player passes this x… */
  atX: number;
  /** …until this returns true. */
  until: (sim: GameSimulation, p: PlayerState) => boolean;
}

/**
 * A simple reflex bot: runs right, jumps at ledges, walls, spikes, enemies and darts,
 * and waits at scripted spots for timing-based obstacles. Used to prove the level is beatable.
 */
export function createAutopilot(waits: Wait[]) {
  const pending = [...waits].sort((a, b) => a.atX - b.atX);
  let jumpHeld = false;
  let releaseFrames = 0;
  let airTime = 0;
  let holdLimit = 0.6;
  let selfJump = false;

  return (sim: GameSimulation, p: PlayerState): InputState => {
    const x = p.position.x;
    const feet = p.position.y - PLAYER.halfExtentY;
    airTime = p.isGrounded ? 0 : airTime + 1 / 60;

    // Waiting for a timing window?
    while (pending.length && x >= pending[0].atX && pending[0].until(sim, p)) pending.shift();
    const waiting = pending.length > 0 && x >= pending[0].atX && p.isGrounded;

    const supportAt = (ax: number) =>
      sim.platforms.some((pl) => {
        if (!pl.enabled) return false;
        const top = pl.y + pl.def.h / 2;
        return top - feet < 0.45 && feet - top < 2.5 && ax > pl.x - pl.def.w / 2 && ax < pl.x + pl.def.w / 2;
      });
    const wallAhead = sim.platforms.some((pl) => {
      if (!pl.enabled) return false;
      const top = pl.y + pl.def.h / 2;
      const left = pl.x - pl.def.w / 2;
      return top > feet + 0.4 && top < feet + 6 && left > x && left - x < 1.1 && pl.y - pl.def.h / 2 < feet + 1;
    });
    const hazardAhead = sim.hazards.some((h) => {
      if (h.def.type === 'spikes') {
        const l = h.def.x - (h.def.w ?? 2) / 2;
        return Math.abs(h.def.y - feet) < 0.5 && l - x > 0 && l - x < 1.3;
      }
      if (h.def.type === 'thornbush') return Math.abs(h.def.y - feet) < 0.6 && h.def.x - x > 0.8 && h.def.x - x < 2.0;
      if (h.def.type === 'barrels') return h.barrels.some((bb) => bb.x - x > 0.4 && bb.x - x < 2.6 && Math.abs(bb.y - p.position.y) < 1.2);
      if (h.def.type === 'darttrap') {
        // Only dodge darts that will actually reach us before running out of range.
        return h.darts.some((d) => d.x - x > 0 && d.x - x < 2.6 && d.x + d.vx * d.life < x + 0.8 && Math.abs(d.y - p.position.y) < 0.8);
      }
      return false;
    });
    const enemyAhead = sim.enemies.some((e) => {
      const hb = enemyHitbox(e);
      if (!hb) return false;
      const ex = hb.box ? hb.box.x : hb.circle!.x;
      const ey = hb.box ? hb.box.y : hb.circle!.y;
      const range = e.def.type === 'roller' ? 3.2 : 2.2;
      return ex - x > 0.3 && ex - x < range && Math.abs(ey - p.position.y) < 1.6;
    });

    const needJump =
      p.isGrounded &&
      (hazardAhead || (!waiting && (!(supportAt(x + 0.75) || supportAt(x + 0.6) || supportAt(x + 0.9)) || wallAhead || enemyAhead)));

    if (p.isGrounded && !needJump) selfJump = false;
    // Variable jump height: short hops onto close, narrow platforms; full jumps otherwise.
    if (needJump) {
      selfJump = true;
      const target = sim.platforms
        .filter((pl) => pl.enabled && pl.x - pl.def.w / 2 > x + 0.3 && pl.x - pl.def.w / 2 < x + 5)
        .filter((pl) => Math.abs(pl.y + pl.def.h / 2 - feet) < 2.5)
        .sort((a, b) => a.x - b.x)[0];
      const rise = target ? target.y + target.def.h / 2 - feet : 0;
      holdLimit = target && target.def.w < 2.5 && rise < 1.5 && target.x - target.def.w / 2 - x < 3.5 ? 0.16 : 0.6;
    }
    // Keep jump held for full-height jumps and held bounces; release briefly to re-press.
    if (releaseFrames > 0) {
      releaseFrames--;
      jumpHeld = false;
    } else if (needJump && jumpHeld) {
      releaseFrames = 1;
      jumpHeld = false;
    } else if (needJump || (selfJump && !p.isGrounded && airTime < holdLimit)) {
      jumpHeld = true;
    } else {
      jumpHeld = false;
    }
    // Air steering: when descending over a platform, brake so we don't overshoot narrow ones.
    let left = false;
    let right = !waiting;
    if (!p.isGrounded && p.velocity.y < 0) {
      const below = sim.platforms.find((pl) => {
        if (!pl.enabled) return false;
        const top = pl.y + pl.def.h / 2;
        return top < feet + 0.05 && top > feet - 5 && x > pl.x - pl.def.w / 2 - 0.2 && x < pl.x + pl.def.w / 2;
      });
      if (below && below.def.w < 4 && x > below.x - 0.2) {
        right = false;
        left = p.velocity.x > 1;
      }
    }
    return { left, right, sprint: false, jump: jumpHeld, jumpPressed: false };
  };
}
