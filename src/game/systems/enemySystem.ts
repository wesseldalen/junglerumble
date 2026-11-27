import type { AABB, Circle } from '../math';
import type { EnemyDef } from '../level/types';
import type { DeathCause, EnemyRuntime } from '../types';
import type { GameSimulation } from '../GameSimulation';

export function createEnemyRuntime(def: EnemyDef): EnemyRuntime {
  return {
    def,
    x: def.x,
    y: def.y,
    vx: def.speed ?? 0,
    vy: 0,
    facing: -1,
    alive: true,
    state: def.type === 'snapjaw' || def.type === 'sporecap' ? 'dormant' : def.type === 'fish' ? 'under' : 'move',
    // Fish stagger their first leap by phase so neighbours don't jump in unison.
    timer: def.type === 'fish' ? -(def.phase ?? 0) * (def.period ?? 2.6) : 0,
    deathTimer: 0,
    phase: (def.x * 0.37) % (Math.PI * 2),
    t: 0,
    fromX: def.x,
    fromY: def.y,
    toX: def.x2 ?? def.x,
    toY: def.y2 ?? def.y,
  };
}

/** Distance from the enemy to the nearest living player, used for "wake up when approached". */
function nearestPlayerDistance(sim: GameSimulation, e: EnemyRuntime) {
  let best = Infinity;
  for (const p of sim.players.values()) {
    if (!p.isAlive) continue;
    best = Math.min(best, Math.hypot(p.position.x - e.x, p.position.y - e.y));
  }
  return best;
}

export function updateEnemies(sim: GameSimulation, dt: number) {
  for (const e of sim.enemies) {
    e.phase += dt;
    if (!e.alive) {
      e.deathTimer += dt;
      continue;
    }
    const d = e.def;
    switch (d.type) {
      case 'beetle':
      case 'roller':
      case 'snail':
      case 'caterpillar': {
        if (e.state === 'hide') {
          // Snail tucked into its shell after being bounced on
          e.timer += dt;
          if (e.timer > 1.2) e.state = 'move';
          break;
        }
        const speed = d.speed ?? 2;
        e.x += e.facing * speed * dt;
        if (e.x <= (d.minX ?? e.x)) {
          e.x = d.minX ?? e.x;
          e.facing = 1;
        } else if (e.x >= (d.maxX ?? e.x)) {
          e.x = d.maxX ?? e.x;
          e.facing = -1;
        }
        e.vx = e.facing * speed;
        break;
      }
      case 'wasp': {
        const w = (Math.PI * 2) / (d.period ?? 3);
        const t = sim.worldTime * w + (d.phase ?? 0);
        const nx = d.x + Math.sin(t) * (d.ampX ?? 2);
        e.y = d.y + Math.sin(t * 2) * (d.ampY ?? 1);
        e.facing = nx >= e.x ? 1 : -1;
        e.x = nx;
        break;
      }
      case 'sporecap':
        updateSporecap(sim, e, dt);
        break;
      case 'snapjaw':
        updateSnapjaw(sim, e, dt);
        break;
      case 'frog':
        updateFrog(e, dt);
        break;
      case 'boar':
        updateBoar(sim, e, dt);
        break;
      case 'bird':
        updateBird(sim, e, dt);
        break;
      case 'fish':
        updateFish(sim, e, dt);
        break;
    }
  }
}

function updateSporecap(sim: GameSimulation, e: EnemyRuntime, dt: number) {
  e.timer += dt;
  switch (e.state) {
    case 'dormant':
      e.t = 0;
      if (nearestPlayerDistance(sim, e) < 6.5) {
        e.state = 'charge';
        e.timer = 0;
        sim.emit({ type: 'enemyAlert', x: e.x, y: e.y + 1, enemy: 'sporecap' });
      }
      break;
    case 'charge':
      e.t = 0;
      if (e.timer > 0.7) {
        e.state = 'puff';
        e.timer = 0;
        sim.emit({ type: 'puff', x: e.x, y: e.y + 1.3 });
      }
      break;
    case 'puff':
      e.t = Math.min(1, e.timer / 0.25);
      if (e.timer > 1.3) {
        e.state = 'cooldown';
        e.timer = 0;
      }
      break;
    case 'cooldown':
      e.t = Math.max(0, 1 - e.timer / 0.4);
      if (e.timer > 1.5) {
        e.state = nearestPlayerDistance(sim, e) < 6.5 ? 'charge' : 'dormant';
        e.timer = 0;
      }
      break;
  }
}

function updateSnapjaw(sim: GameSimulation, e: EnemyRuntime, dt: number) {
  e.timer += dt;
  switch (e.state) {
    case 'dormant':
      e.t = 0;
      if (nearestPlayerDistance(sim, e) < 8) {
        e.state = 'hidden';
        e.timer = 0.6;
      }
      break;
    case 'hidden':
      e.t = 0;
      if (e.timer > 1.3) {
        e.state = 'rise';
        e.timer = 0;
        sim.emit({ type: 'enemyAlert', x: e.x, y: e.y + 1, enemy: 'snapjaw' });
      }
      break;
    case 'rise':
      e.t = Math.min(1, e.timer / 0.3);
      if (e.timer > 0.3) {
        e.state = 'snap';
        e.timer = 0;
      }
      break;
    case 'snap':
      e.t = 1;
      if (e.timer > 1.4) {
        e.state = 'retract';
        e.timer = 0;
      }
      break;
    case 'retract':
      e.t = Math.max(0, 1 - e.timer / 0.35);
      if (e.timer > 0.35) {
        e.state = nearestPlayerDistance(sim, e) < 8 ? 'hidden' : 'dormant';
        e.timer = 0;
      }
      break;
  }
}

function updateFrog(e: EnemyRuntime, dt: number) {
  e.timer += dt;
  const d = e.def;
  const hopTime = 0.75;
  if (e.state === 'move') {
    // Sitting on a perch, croaking.
    if (e.timer > (d.period ?? 2) - hopTime) {
      e.state = 'hop';
      e.timer = 0;
      e.fromX = e.x;
      e.fromY = e.y;
      const atFirst = Math.abs(e.x - d.x) < 0.1;
      e.toX = atFirst ? (d.x2 ?? d.x) : d.x;
      e.toY = atFirst ? (d.y2 ?? d.y) : d.y;
      e.facing = e.toX > e.fromX ? 1 : -1;
    }
  } else if (e.state === 'hop') {
    const t = Math.min(1, e.timer / hopTime);
    e.t = t;
    e.x = e.fromX + (e.toX - e.fromX) * t;
    e.y = e.fromY + (e.toY - e.fromY) * t + 3.2 * 4 * t * (1 - t);
    if (t >= 1) {
      e.state = 'move';
      e.timer = 0;
      e.t = 0;
    }
  }
}

/** Boar: snorts on patrol; when a runner is ahead at its level it paws the ground, then charges. */
function updateBoar(sim: GameSimulation, e: EnemyRuntime, dt: number) {
  const d = e.def;
  const minX = d.minX ?? e.x;
  const maxX = d.maxX ?? e.x;
  e.timer += dt;
  switch (e.state) {
    case 'move': {
      // Slow patrol
      e.x += e.facing * 1.2 * dt;
      if (e.x <= minX) e.facing = 1;
      if (e.x >= maxX) e.facing = -1;
      e.x = Math.max(minX, Math.min(maxX, e.x));
      for (const p of sim.players.values()) {
        if (!p.isAlive) continue;
        const dx = p.position.x - e.x;
        if (Math.abs(dx) < 8 && Math.abs(p.position.y - (e.y + 0.7)) < 1.4 && p.position.x > minX - 2 && p.position.x < maxX + 2) {
          e.facing = dx > 0 ? 1 : -1;
          e.state = 'windup';
          e.timer = 0;
          sim.emit({ type: 'enemyAlert', x: e.x, y: e.y + 1, enemy: 'boar' });
          break;
        }
      }
      break;
    }
    case 'windup':
      if (e.timer > 0.55) {
        e.state = 'charge';
        e.timer = 0;
      }
      break;
    case 'charge':
      e.x += e.facing * 9 * dt;
      if (e.x <= minX || e.x >= maxX) {
        e.x = Math.max(minX, Math.min(maxX, e.x));
        e.state = 'stun';
        e.timer = 0;
      }
      break;
    case 'stun':
      if (e.timer > 1.1) {
        e.state = 'move';
        e.timer = 0;
        e.facing = e.facing > 0 ? -1 : 1;
      }
      break;
  }
}

/** Bluebird: flutters on patrol, swoops at a runner below (from behind), then climbs back. */
function updateBird(sim: GameSimulation, e: EnemyRuntime, dt: number) {
  const d = e.def;
  e.timer += dt;
  switch (e.state) {
    case 'move': {
      const nx = d.x + Math.sin(e.phase * 1.4) * (d.ampX ?? 2.5);
      e.facing = nx >= e.x ? 1 : -1;
      e.x = nx;
      e.y = d.y + Math.sin(e.phase * 3) * 0.25;
      if (e.timer < 1.2) break;
      for (const p of sim.players.values()) {
        if (!p.isAlive) continue;
        const dx = p.position.x - e.x;
        // It waits until a runner has passed underneath, then swoops in from behind and pulls up
        // just short of them: only turning back into it is dangerous.
        if (dx > 0 && dx < 4.5 && p.position.y < e.y - 1 && p.position.y > e.y - 9) {
          e.state = 'dive';
          e.timer = 0;
          e.fromX = e.x;
          e.fromY = e.y;
          e.toX = p.position.x - 1.3;
          e.toY = p.position.y;
          e.facing = dx > 0 ? 1 : -1;
          sim.emit({ type: 'enemyAlert', x: e.x, y: e.y, enemy: 'bird' });
          break;
        }
      }
      break;
    }
    case 'dive': {
      const t = Math.min(1, e.timer / 0.75);
      e.t = t;
      e.x = e.fromX + (e.toX - e.fromX) * t;
      e.y = e.fromY + (e.toY - e.fromY) * Math.sin((t * Math.PI) / 2);
      if (t >= 1) {
        e.state = 'rise';
        e.timer = 0;
        e.fromX = e.x;
        e.fromY = e.y;
      }
      break;
    }
    case 'rise': {
      const t = Math.min(1, e.timer / 1.1);
      e.x = e.fromX + (d.x - e.fromX) * t;
      e.y = e.fromY + (d.y - e.fromY) * (1 - (1 - t) * (1 - t));
      e.facing = d.x >= e.fromX ? 1 : -1;
      if (t >= 1) {
        e.state = 'move';
        e.timer = 0;
        e.phase = Math.asin(Math.max(-1, Math.min(1, (e.x - d.x) / (d.ampX ?? 2.5)))) / 1.4;
      }
      break;
    }
  }
}

/** Leap duration of a jumping fish (out of the water and back). */
export const FISH_LEAP = 1.3;

/**
 * Jumping fish: waits under the water in a gap, then leaps straight up to `def.y` and drops
 * back in. Only dangerous mid-leap; the splash as it leaves the water is the warning.
 */
function updateFish(sim: GameSimulation, e: EnemyRuntime, dt: number) {
  const d = e.def;
  const water = sim.level.waterY;
  e.timer += dt;
  if (e.state === 'under') {
    e.y = water - 1;
    e.t = 0;
    if (e.timer > (d.period ?? 2.6) - FISH_LEAP) {
      e.state = 'leap';
      e.timer = 0;
      sim.emit({ type: 'splash', x: e.x, y: water });
    }
  } else {
    const t = Math.min(1, e.timer / FISH_LEAP);
    e.t = t;
    // Parabola from below the surface up to the apex and back.
    e.y = water - 1 + (d.y - water + 1) * 4 * t * (1 - t);
    e.facing = t < 0.5 ? 1 : -1;
    if (t >= 1) {
      e.state = 'under';
      e.timer = 0;
      sim.emit({ type: 'splash', x: e.x, y: water });
    }
  }
}

export interface EnemyHitbox {
  box?: AABB;
  circle?: Circle;
  /** Whether jumping on top of it defeats it. */
  stompable: boolean;
  /** Landing on top bounces the runner without defeating it (snail shell). */
  bouncy?: boolean;
  cause: DeathCause;
}

/** Current lethal volume of an enemy (null when it is harmless right now). */
export function enemyHitbox(e: EnemyRuntime): EnemyHitbox | null {
  if (!e.alive) return null;
  switch (e.def.type) {
    case 'beetle':
      return { box: { x: e.x, y: e.y + 0.4, hw: 0.6, hh: 0.4 }, stompable: true, cause: 'beetle' };
    case 'wasp':
      return { circle: { x: e.x, y: e.y, r: 0.5 }, stompable: true, cause: 'wasp' };
    case 'roller':
      return { circle: { x: e.x, y: e.y + 0.6, r: 0.62 }, stompable: false, cause: 'roller' };
    case 'frog':
      return { box: { x: e.x, y: e.y + 0.35, hw: 0.5, hh: 0.35 }, stompable: true, cause: 'frog' };
    case 'sporecap':
      return { box: { x: e.x, y: e.y + 0.6, hw: 0.6, hh: 0.6 }, stompable: e.state !== 'puff', cause: 'sporecap' };
    case 'snapjaw':
      if (e.t < 0.35) return null;
      return { circle: { x: e.x, y: e.y + 0.4 + 1.6 * e.t, r: 0.72 }, stompable: false, cause: 'snapjaw' };
    case 'boar':
      return { box: { x: e.x, y: e.y + 0.5, hw: 0.7, hh: 0.5 }, stompable: true, cause: 'boar' };
    case 'bird':
      return { circle: { x: e.x, y: e.y, r: 0.48 }, stompable: true, cause: 'bird' };
    case 'snail':
      return { box: { x: e.x, y: e.y + 0.4, hw: 0.6, hh: 0.4 }, stompable: false, bouncy: true, cause: 'snail' };
    case 'caterpillar':
      return { box: { x: e.x, y: e.y + 0.28, hw: 0.75, hh: 0.28 }, stompable: true, cause: 'caterpillar' };
    case 'fish':
      if (e.state !== 'leap') return null;
      return { circle: { x: e.x, y: e.y, r: 0.42 }, stompable: true, cause: 'fish' };
  }
}

/** Extra lethal area that is not the enemy's body (spore cloud). */
export function enemyAuraHitbox(e: EnemyRuntime): Circle | null {
  if (e.alive && e.def.type === 'sporecap' && e.state === 'puff' && e.t > 0.2) {
    return { x: e.x, y: e.y + 1.4, r: 0.8 + 1.1 * e.t };
  }
  return null;
}
