import type { PlatformDef } from '../level/types';
import type { PlatformRuntime, PlayerState } from '../types';
import type { GameSimulation } from '../GameSimulation';
import { PLAYER } from '../config';
import { launchPlayer } from './playerSystem';

const FALL_GRAVITY = 26;
const FALL_KILL_DEPTH = 14;

export function createPlatformRuntime(def: PlatformDef): PlatformRuntime {
  return {
    def,
    x: def.x,
    y: def.y,
    dx: 0,
    dy: 0,
    rot: 0,
    phase: 'idle',
    timer: 0,
    vy: 0,
    enabled: true,
    shake: 0,
    squash: 0,
    opacity: 1,
    drot: 0,
    angVel: 0,
    cycleStart: -Infinity,
  };
}

const SEESAW_TORQUE = 1.6;
const SEESAW_RESTORE = 1.4;
const SEESAW_DAMPING = 2.6;

function moverOffset(b: { dx: number; dy: number; period: number; phase?: number }, time: number) {
  // Smooth ping-pong between the start and end positions.
  const s = 0.5 - 0.5 * Math.cos(((time / b.period) + (b.phase ?? 0)) * Math.PI * 2);
  return { x: b.dx * s, y: b.dy * s };
}

export function updatePlatforms(sim: GameSimulation, dt: number) {
  const physics = sim.physics;
  for (const p of sim.platforms) {
    const b = p.def.behavior;
    const prevX = p.x;
    const prevY = p.y;
    const prevRot = p.rot;
    p.squash = Math.max(0, p.squash - dt * 4);

    switch (b.type) {
      case 'static':
      case 'bounce':
        break;
      case 'moving': {
        const o = moverOffset(b, sim.worldTime);
        p.x = p.def.x + o.x;
        p.y = p.def.y + o.y;
        break;
      }
      case 'swing': {
        const a = b.amp * Math.sin((sim.worldTime / b.period + (b.phase ?? 0)) * Math.PI * 2);
        p.x = p.def.x + Math.sin(a) * b.length;
        p.y = p.def.y + b.length - Math.cos(a) * b.length;
        break;
      }
      case 'seesaw': {
        // Riders push their side down (torque ∝ their offset); empty, it drifts back to level.
        let torque = 0;
        for (const pl of sim.players.values()) if (pl.isAlive && pl.groundId === p.def.id) torque -= (pl.position.x - p.x) * SEESAW_TORQUE;
        p.angVel += (torque - p.rot * SEESAW_RESTORE - p.angVel * SEESAW_DAMPING) * dt;
        p.rot += p.angVel * dt;
        if (Math.abs(p.rot) > b.maxAngle) {
          p.rot = Math.sign(p.rot) * b.maxAngle;
          p.angVel = 0;
        }
        break;
      }
      case 'falling':
      case 'crumble':
      case 'breakable':
        updateCollapsing(sim, p, dt);
        break;
    }

    p.dx = p.x - prevX;
    p.dy = p.y - prevY;
    p.drot = p.rot - prevRot;
    if (physics && b.type !== 'static' && b.type !== 'bounce') {
      physics.setPlatformPose(p.def.id, p.x, p.y, p.rot);
      physics.setPlatformEnabled(p.def.id, p.enabled);
    }
  }
}

function updateCollapsing(sim: GameSimulation, p: PlatformRuntime, dt: number) {
  const b = p.def.behavior;
  if (b.type !== 'falling' && b.type !== 'crumble' && b.type !== 'breakable') return;
  p.timer += dt;
  switch (p.phase) {
    case 'idle':
      p.shake = 0;
      break;
    case 'triggered': {
      if (b.type === 'breakable') break;
      p.shake = Math.min(1, p.timer / b.delay);
      if (p.timer >= b.delay) {
        p.timer = 0;
        p.shake = 0;
        if (b.type === 'crumble') {
          p.phase = 'gone';
          p.enabled = false;
          p.opacity = 0;
          sim.emit({ type: 'crumble', x: p.x, y: p.y });
        } else {
          p.phase = 'falling';
          p.vy = 0;
        }
      }
      break;
    }
    case 'falling':
      p.vy += FALL_GRAVITY * dt;
      p.y -= p.vy * dt;
      p.rot += dt * 0.6 * (p.def.id.charCodeAt(p.def.id.length - 1) % 2 ? 1 : -1);
      if (p.y < p.def.y - FALL_KILL_DEPTH) {
        p.phase = 'gone';
        p.enabled = false;
        p.opacity = 0;
        p.timer = 0;
      }
      break;
    case 'gone':
      if (p.timer >= b.respawn) {
        p.phase = 'respawning';
        p.timer = 0;
        p.x = p.def.x;
        p.y = p.def.y;
        p.rot = 0;
        p.vy = 0;
      }
      break;
    case 'respawning':
      p.opacity = Math.min(1, p.timer / 0.6);
      // Do not re-enable collision while a player is overlapping the spawn volume.
      if (p.opacity >= 1 && !sim.anyPlayerInside(p)) {
        p.phase = 'idle';
        p.enabled = true;
        p.timer = 0;
      }
      break;
  }
}

/** Smash a crate: it bursts and its collider disappears until it respawns. */
export function breakCrate(sim: GameSimulation, plat: PlatformRuntime) {
  if (plat.def.behavior.type !== 'breakable' || plat.phase === 'gone' || plat.phase === 'respawning') return;
  plat.phase = 'gone';
  plat.enabled = false;
  plat.opacity = 0;
  plat.timer = 0;
  plat.cycleStart = sim.worldTime;
  sim.emit({ type: 'shatter', x: plat.x, y: plat.y, kind: 'crate' });
}

/** A player's head hit this platform from below. */
export function onPlayerBump(sim: GameSimulation, plat: PlatformRuntime) {
  breakCrate(sim, plat);
}

/** Called by the player system whenever a player is standing on a platform. */
export function onPlayerStand(sim: GameSimulation, player: PlayerState, plat: PlatformRuntime) {
  const b = plat.def.behavior;
  if (b.type === 'breakable') {
    // A hard landing smashes straight through.
    if (player.landTimer === PLAYER.landAnimTime && player.lastImpact > 15) breakCrate(sim, plat);
    return;
  }
  if (b.type === 'bounce') {
    launchPlayer(player, sim.inputFor(player.id).jump ? b.heldPower : b.power);
    plat.squash = 1;
    sim.emit({ type: 'bounce', playerId: player.id, x: player.position.x, y: plat.y + plat.def.h / 2 });
  } else if ((b.type === 'falling' || b.type === 'crumble') && plat.phase === 'idle') {
    plat.phase = 'triggered';
    plat.timer = 0;
    plat.cycleStart = sim.worldTime;
    sim.emit({ type: 'platformTrigger', x: plat.x, y: plat.y });
  }
}

/** Whether a platform collapses or breaks (and so has state other screens must agree on). */
export function isCollapsible(plat: PlatformRuntime) {
  const t = plat.def.behavior.type;
  return t === 'falling' || t === 'crumble' || t === 'breakable';
}

const CATCH_UP_DT = 1 / 60;

/**
 * Restarts a platform's collapse as if it began at world time `startedAt` (decided elsewhere, e.g.
 * by the multiplayer host), then fast-forwards it to now so it lines up with that timeline.
 */
export function syncCollapse(sim: GameSimulation, plat: PlatformRuntime, startedAt: number) {
  if (!isCollapsible(plat)) return;
  plat.x = plat.def.x;
  plat.y = plat.def.y;
  plat.rot = 0;
  plat.vy = 0;
  plat.shake = 0;
  plat.opacity = 1;
  plat.enabled = true;
  plat.phase = 'idle';
  plat.timer = 0;
  if (plat.def.behavior.type === 'breakable') breakCrate(sim, plat);
  else plat.phase = 'triggered';
  plat.cycleStart = startedAt;
  for (let left = sim.worldTime - startedAt; left > 1e-6; left -= CATCH_UP_DT) updateCollapsing(sim, plat, Math.min(CATCH_UP_DT, left));
}
