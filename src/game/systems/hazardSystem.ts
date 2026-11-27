import type { AABB, Circle } from '../math';
import type { HazardDef } from '../level/types';
import type { DeathCause, HazardRuntime } from '../types';
import type { GameSimulation } from '../GameSimulation';
import { breakCrate } from './platformSystem';

const ROCK_GRAVITY = 34;
const CRUSHER_SLAM_ACCEL = 70;
const CRUSHER_RISE_SPEED = 3;
const DART_SPEED = 10;

export const CRUSHER_HEIGHT = 2.2;
export const ROCK_RADIUS = 0.75;

export function createHazardRuntime(def: HazardDef): HazardRuntime {
  const h: HazardRuntime = {
    def,
    x: def.x,
    y: def.y,
    state: 'idle',
    timer: 0,
    vy: 0,
    angle: 0,
    warn: 0,
    darts: [],
    barrels: [],
  };
  if (def.type === 'rock' || def.type === 'branch') h.state = 'waiting';
  if (def.type === 'crusher') {
    h.state = 'up';
    h.timer = (def.phase ?? 0) * (def.period ?? 3.4);
  }
  if (def.type === 'darttrap' || def.type === 'barrels') h.timer = (def.phase ?? 0) * (def.period ?? 2);
  if (def.type === 'tnt') h.state = 'idle';
  return h;
}

function playerInTriggerZone(sim: GameSimulation, h: HazardRuntime) {
  const trigger = h.def.trigger ?? 4;
  for (const p of sim.players.values()) {
    if (!p.isAlive) continue;
    const dx = p.position.x - h.def.x;
    if (dx > -trigger && dx < 1.5 && p.position.y < h.def.y) return true;
  }
  return false;
}

export function updateHazards(sim: GameSimulation, dt: number) {
  for (const h of sim.hazards) {
    const d = h.def;
    h.timer += dt;
    switch (d.type) {
      case 'spikes':
      case 'thornbush':
        break;
      case 'rock':
      case 'branch':
        updateFaller(sim, h, dt);
        break;
      case 'swinglog': {
        h.angle = (d.amp ?? 1) * Math.sin(((sim.worldTime / (d.period ?? 3)) + (d.phase ?? 0)) * Math.PI * 2);
        const L = d.length ?? 5;
        h.x = d.x + Math.sin(h.angle) * L;
        h.y = d.y - Math.cos(h.angle) * L;
        break;
      }
      case 'crusher':
        updateCrusher(sim, h, dt);
        break;
      case 'darttrap':
        updateDartTrap(sim, h, dt);
        break;
      case 'barrels':
        updateBarrels(sim, h, dt);
        break;
      case 'tnt':
        updateTnt(sim, h, dt);
        break;
    }
  }
}

function updateFaller(sim: GameSimulation, h: HazardRuntime, dt: number) {
  const d = h.def;
  switch (h.state) {
    case 'waiting':
      h.warn = 0;
      if (playerInTriggerZone(sim, h)) {
        h.state = 'warning';
        h.timer = 0;
        sim.emit({ type: 'hazardWarn', x: d.x, y: d.y, kind: d.type });
      }
      break;
    case 'warning':
      h.warn = Math.min(1, h.timer / 0.7);
      if (h.timer > 0.75) {
        h.state = 'falling';
        h.timer = 0;
        h.vy = 0;
      }
      break;
    case 'falling': {
      h.vy += ROCK_GRAVITY * dt;
      h.y -= h.vy * dt;
      h.warn = 0;
      const ground = d.groundY ?? -10;
      const bottomOffset = d.type === 'rock' ? ROCK_RADIUS : 0.3;
      if (h.y - bottomOffset <= ground) {
        h.y = ground + bottomOffset;
        h.state = 'gone';
        h.timer = 0;
        if (ground > sim.level.killY) sim.emit({ type: 'shatter', x: h.x, y: h.y, kind: d.type === 'rock' ? 'rock' : 'branch' });
        else sim.emit({ type: 'splash', x: h.x, y: sim.level.waterY });
      }
      break;
    }
    case 'gone':
      if (h.timer > 2.2) {
        h.state = 'waiting';
        h.timer = 0;
        h.y = d.y;
      }
      break;
  }
}

function updateCrusher(sim: GameSimulation, h: HazardRuntime, dt: number) {
  const d = h.def;
  const ground = d.groundY ?? 0;
  const upWait = Math.max(0.4, (d.period ?? 3.4) - 2.2);
  switch (h.state) {
    case 'up':
      h.y = d.y;
      h.warn = 0;
      if (h.timer > upWait) {
        h.state = 'warn';
        h.timer = 0;
        sim.emit({ type: 'hazardWarn', x: h.x, y: h.y, kind: 'crusher' });
      }
      break;
    case 'warn':
      h.warn = Math.min(1, h.timer / 0.45);
      if (h.timer > 0.45) {
        h.state = 'slam';
        h.timer = 0;
        h.vy = 0;
      }
      break;
    case 'slam':
      h.warn = 0;
      h.vy += CRUSHER_SLAM_ACCEL * dt;
      h.y -= h.vy * dt;
      if (h.y <= ground) {
        h.y = ground;
        h.state = 'down';
        h.timer = 0;
        sim.emit({ type: 'slam', x: h.x, y: ground });
      }
      break;
    case 'down':
      if (h.timer > 0.5) {
        h.state = 'rise';
        h.timer = 0;
      }
      break;
    case 'rise':
      h.y += CRUSHER_RISE_SPEED * dt;
      if (h.y >= d.y) {
        h.y = d.y;
        h.state = 'up';
        h.timer = 0;
      }
      break;
  }
}

function updateDartTrap(sim: GameSimulation, h: HazardRuntime, dt: number) {
  const d = h.def;
  const period = d.period ?? 2;
  const range = d.range ?? 8;
  h.warn = Math.min(1, Math.max(0, (h.timer - (period - 0.5)) / 0.5));
  // Holds fire while someone is right in front of the muzzle: a dart from point blank couldn't
  // be dodged. (It fires as soon as they step back or hop over the stone.)
  let pointBlank = false;
  for (const p of sim.players.values()) {
    if (p.isAlive && p.position.x > d.x - 2.2 && p.position.x < d.x && Math.abs(p.position.y - d.y) < 1.2) pointBlank = true;
  }
  if (h.timer >= period && !pointBlank) {
    h.timer -= period;
    h.darts.push({ x: d.x - 0.3, y: d.y, vx: -DART_SPEED, life: range / DART_SPEED });
    sim.emit({ type: 'dart', x: d.x, y: d.y });
  }
  for (const dart of h.darts) {
    dart.x += dart.vx * dt;
    dart.life -= dt;
  }
  if (h.darts.length && h.darts[0].life <= 0) h.darts = h.darts.filter((dd) => dd.life > 0);
}

export const BARREL_RADIUS = 0.42;
const BARREL_SPEED = 4.6;

/** Rolling barrels: released periodically, roll along the surface, then tumble off its end. */
function updateBarrels(sim: GameSimulation, h: HazardRuntime, dt: number) {
  const d = h.def;
  const dir = d.dir ?? -1;
  const period = d.period ?? 3;
  const range = d.range ?? 10;
  if (h.timer >= period) {
    h.timer -= period;
    h.barrels.push({ x: d.x, y: d.y + BARREL_RADIUS, vy: 0, rot: 0, travelled: 0 });
  }
  h.warn = Math.max(0, (h.timer - (period - 0.6)) / 0.6);
  for (const b of h.barrels) {
    const step = BARREL_SPEED * dt;
    b.x += dir * step;
    b.rot -= (dir * step) / BARREL_RADIUS;
    b.travelled += step;
    if (b.travelled > range) {
      b.vy += 28 * dt;
      b.y -= b.vy * dt;
    }
  }
  if (h.barrels.length && h.barrels[0].y < sim.level.killY - 4) {
    sim.emit({ type: 'splash', x: h.barrels[0].x, y: sim.level.waterY });
    h.barrels.shift();
  }
}

export const TNT_FUSE = 1.1;
export const TNT_BLAST = 2.3;

/** TNT: touching it lights the fuse; it explodes, smashing crates nearby, then is replaced. */
function updateTnt(sim: GameSimulation, h: HazardRuntime, _dt: number) {
  const d = h.def;
  switch (h.state) {
    case 'idle':
      h.warn = 0;
      for (const p of sim.players.values()) {
        if (!p.isAlive) continue;
        if (Math.abs(p.position.x - d.x) < 0.95 && p.position.y - 0.7 < d.y + 1.05 && p.position.y + 0.7 > d.y) {
          h.state = 'lit';
          h.timer = 0;
          sim.emit({ type: 'fuse', x: d.x, y: d.y + 1 });
          break;
        }
      }
      break;
    case 'lit':
      h.warn = h.timer / TNT_FUSE;
      if (h.timer >= TNT_FUSE) {
        h.state = 'boom';
        h.timer = 0;
        sim.emit({ type: 'explosion', x: d.x, y: d.y + 0.5 });
        for (const plat of sim.platforms) {
          if (Math.hypot(plat.x - d.x, plat.y - (d.y + 0.5)) < TNT_BLAST + 0.6) breakCrate(sim, plat);
        }
      }
      break;
    case 'boom':
      if (h.timer > 0.25) {
        h.state = 'gone';
        h.timer = 0;
      }
      break;
    case 'gone':
      if (h.timer > 5) {
        h.state = 'idle';
        h.timer = 0;
      }
      break;
  }
}

export interface HazardHit {
  boxes: AABB[];
  circles: Circle[];
  cause: DeathCause;
}

/** Lethal volumes of a hazard right now. */
export function hazardHitboxes(h: HazardRuntime): HazardHit | null {
  const d = h.def;
  switch (d.type) {
    case 'spikes':
      return { boxes: [{ x: d.x, y: d.y + 0.28, hw: (d.w ?? 2) / 2 - 0.1, hh: 0.28 }], circles: [], cause: 'spikes' };
    case 'thornbush':
      return { boxes: [], circles: [{ x: d.x, y: d.y + 0.7, r: 0.75 }], cause: 'thornbush' };
    case 'rock':
      if (h.state !== 'falling') return null;
      return { boxes: [], circles: [{ x: h.x, y: h.y, r: ROCK_RADIUS }], cause: 'rock' };
    case 'branch':
      if (h.state !== 'falling') return null;
      return { boxes: [{ x: h.x, y: h.y, hw: 1.5, hh: 0.3 }], circles: [], cause: 'branch' };
    case 'swinglog':
      return { boxes: [], circles: [{ x: h.x, y: h.y, r: 0.78 }], cause: 'swinglog' };
    case 'crusher':
      return {
        boxes: [{ x: h.x, y: h.y + CRUSHER_HEIGHT / 2, hw: (d.w ?? 2.6) / 2 - 0.08, hh: CRUSHER_HEIGHT / 2 }],
        circles: [],
        cause: 'crusher',
      };
    case 'barrels':
      if (!h.barrels.length) return null;
      return { boxes: [], circles: h.barrels.map((b) => ({ x: b.x, y: b.y, r: BARREL_RADIUS })), cause: 'barrel' };
    case 'tnt':
      if (h.state !== 'boom') return null;
      return { boxes: [], circles: [{ x: d.x, y: d.y + 0.5, r: TNT_BLAST }], cause: 'tnt' };
    case 'darttrap':
      if (!h.darts.length) return null;
      return {
        boxes: h.darts.map((dart) => ({ x: dart.x, y: dart.y, hw: 0.4, hh: 0.12 })),
        circles: [],
        cause: 'dart',
      };
  }
}
