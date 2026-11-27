import { CHASE, PLAYER } from '../config';
import { aabbCircleOverlap, aabbOverlap, type AABB } from '../math';
import type { DeathCause, PlayerState } from '../types';
import type { GameSimulation } from '../GameSimulation';
import { enemyAuraHitbox, enemyHitbox } from './enemySystem';
import { hazardHitboxes } from './hazardSystem';
import { launchPlayer } from './playerSystem';

export function playerBox(p: PlayerState): AABB {
  return { x: p.position.x, y: p.position.y, hw: PLAYER.radius * 0.9, hh: PLAYER.halfExtentY * 0.92 };
}

/** Resolve one player's interactions with the world after everything has moved. */
export function resolvePlayerInteractions(sim: GameSimulation, p: PlayerState) {
  if (!p.isAlive || p.hasFinished) return;
  const box = playerBox(p);

  // Environmental kills that nothing protects against.
  if (p.position.y < sim.level.killY) {
    sim.emit({ type: 'splash', x: p.position.x, y: sim.level.waterY });
    eliminate(sim, p, 'water');
    return;
  }
  if (sim.chase.active && p.position.x - PLAYER.radius < sim.chase.x) {
    eliminate(sim, p, 'bramble');
    return;
  }

  // Enemies: landing on top of a stompable enemy defeats it, any other touch is lethal.
  for (const e of sim.enemies) {
    const hb = enemyHitbox(e);
    if (hb) {
      const hit = hb.box ? aabbOverlap(box, hb.box) : aabbCircleOverlap(box, hb.circle!);
      if (hit) {
        const enemyTop = hb.box ? hb.box.y + hb.box.hh : hb.circle!.y + hb.circle!.r * 0.5;
        const feet = p.position.y - PLAYER.halfExtentY;
        // A fast fall can carry the feet well past the top within one step: allow for it.
        const onTop = p.velocity.y < 1 && feet > enemyTop - 0.45 - Math.max(0, -p.velocity.y) / 60;
        if (hb.bouncy && onTop) {
          // Shells are springy: bounce off without harming either of you.
          launchPlayer(p, sim.inputFor(p.id).jump ? PLAYER.stompBounceHeld + 2 : PLAYER.stompBounce + 3);
          e.state = 'hide';
          e.timer = 0;
          sim.emit({ type: 'bounce', playerId: p.id, x: e.x, y: e.y + 0.8 });
          continue;
        }
        const stomp = hb.stompable && onTop;
        if (stomp) {
          e.alive = false;
          e.deathTimer = 0;
          p.stats.stomps += 1;
          launchPlayer(p, sim.inputFor(p.id).jump ? PLAYER.stompBounceHeld : PLAYER.stompBounce);
          sim.emit({ type: 'stomp', playerId: p.id, x: e.x, y: e.y + 0.5, enemy: e.def.type });
        } else {
          eliminate(sim, p, hb.cause);
          return;
        }
      }
    }
    const aura = enemyAuraHitbox(e);
    if (aura && aabbCircleOverlap(box, aura)) {
      eliminate(sim, p, 'sporecap');
      return;
    }
  }

  // Hazards
  for (const h of sim.hazards) {
    const hit = hazardHitboxes(h);
    if (!hit) continue;
    const touched = hit.boxes.some((b) => aabbOverlap(box, b)) || hit.circles.some((c) => aabbCircleOverlap(box, c));
    if (touched) {
      eliminate(sim, p, hit.cause);
      return;
    }
  }

  // Goal
  const goal = sim.level.goal;
  if (Math.abs(p.position.x - goal.x) < 1.2 && p.position.y > goal.y - 0.5 && p.position.y < goal.y + 4) {
    p.hasFinished = true;
    p.velocity.x = 0;
    sim.emit({ type: 'victory', playerId: p.id, x: p.position.x, y: p.position.y });
  }
}

export function eliminate(sim: GameSimulation, p: PlayerState, cause: DeathCause) {
  // A non-authoritative (multiplayer client) simulation waits for the host's verdict.
  if (!p.isAlive || !sim.authoritative) return;
  p.isAlive = false;
  p.eliminatedBy = cause;
  p.velocity.x = 0;
  p.velocity.y = 0;
  sim.emit({ type: 'eliminated', playerId: p.id, cause, x: p.position.x, y: p.position.y });
}

/** The Creeping Bramble: a wall of thorns advancing from the left, speeding up over time. */
export function updateChase(sim: GameSimulation, dt: number) {
  const c = sim.chase;
  if (!c.enabled || sim.status !== 'running') return;
  if (!c.active) {
    if (sim.time > CHASE.startDelay) c.active = true;
    else return;
  }
  let leader = -Infinity;
  for (const p of sim.players.values()) if (p.isAlive) leader = Math.max(leader, p.position.x);
  const base = Math.min(CHASE.maxSpeed, CHASE.baseSpeed + (sim.time - CHASE.startDelay) * CHASE.rampPerSecond);
  const gap = leader - c.x;
  c.speed = base + (gap > CHASE.catchUpGap ? (gap - CHASE.catchUpGap) * CHASE.catchUpFactor : 0);
  // The bramble stops before the final platform so a finishing player is never caught.
  c.x = Math.min(c.x + c.speed * dt, sim.level.goal.x - 14);
}
