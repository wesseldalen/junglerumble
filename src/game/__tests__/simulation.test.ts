import RAPIER from '@dimforge/rapier3d-compat';
import { beforeAll, describe, expect, it } from 'vitest';
import { PLAYER } from '../config';
import { GameSimulation, LOCAL_PLAYER_ID } from '../GameSimulation';
import { LevelBuilder } from '../level/LevelBuilder';
import { createJungleLevel } from '../level/jungleLevel';
import type { LevelDef } from '../level/types';
import { RapierPhysics } from '../physics/RapierPhysics';
import type { GameEvent, InputState } from '../types';
import { createAutopilot } from './autopilot';

const DT = 1 / 60;

beforeAll(async () => {
  await RAPIER.init();
});

function makeSim(level: LevelDef, chase = false) {
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  const sim = new GameSimulation(level, { chase });
  sim.attachPhysics(new RapierPhysics(RAPIER, world));
  const player = sim.addPlayer(LOCAL_PLAYER_ID);
  const events: GameEvent[] = [];
  sim.on((e) => events.push(e));
  let prevJump = false;
  const run = (seconds: number, input: Partial<InputState> = {}) => {
    const steps = Math.round(seconds / DT);
    for (let i = 0; i < steps; i++) {
      const jump = input.jump ?? false;
      sim.setInput(LOCAL_PLAYER_ID, {
        left: false,
        right: false,
        sprint: false,
        ...input,
        jump,
        jumpPressed: jump && !prevJump,
      });
      prevJump = jump;
      sim.step(DT);
      world.step();
    }
  };
  return { sim, player, events, run, world };
}

function flatLevel(extra?: (b: LevelBuilder) => void) {
  const b = new LevelBuilder();
  b.section('Test', 'entrance', -20, 200);
  b.ground(-20, 40, 0);
  extra?.(b);
  return b.build({ name: 't', start: { x: 0, y: 1.2 }, goal: { x: 1000, y: 0 }, killY: -3.4, waterY: -3.6, length: 200 });
}

describe('player movement', () => {
  it('falls onto the ground and stands on it', () => {
    const { player, run } = makeSim(flatLevel());
    run(1);
    expect(player.isGrounded).toBe(true);
    expect(player.position.y).toBeGreaterThan(PLAYER.halfExtentY - 0.01);
    expect(player.position.y).toBeLessThan(PLAYER.halfExtentY + 0.08);
    expect(player.currentAnimation).toBe('idle');
  });

  it('accelerates to run speed and sprint speed', () => {
    const { player, run } = makeSim(flatLevel());
    run(0.5);
    run(0.6, { right: true });
    expect(player.velocity.x).toBeCloseTo(PLAYER.runSpeed, 3);
    expect(player.currentAnimation).toBe('run');
    run(0.6, { right: true, sprint: true });
    expect(player.velocity.x).toBeCloseTo(PLAYER.sprintSpeed, 3);
    run(0.4);
    expect(player.velocity.x).toBe(0);
  });

  it('jumps to a consistent apex and cannot jump again in mid-air', () => {
    const { player, run } = makeSim(flatLevel());
    run(0.5);
    const groundY = player.position.y;
    let apex = groundY;
    const sample = () => (apex = Math.max(apex, player.position.y));
    for (let i = 0; i < 30; i++) {
      run(DT, { jump: true });
      sample();
    }
    const apexHeight = apex - groundY;
    expect(apexHeight).toBeGreaterThan(3.0);
    expect(apexHeight).toBeLessThan(3.6);
    // Release and press again while airborne: must not gain height.
    run(DT, { jump: false });
    const before = player.velocity.y;
    run(DT, { jump: true });
    expect(player.velocity.y).toBeLessThanOrEqual(before);
    run(1.5);
    expect(player.isGrounded).toBe(true);
  });

  it('a short tap produces a lower jump than holding (variable jump height)', () => {
    const tap = makeSim(flatLevel());
    tap.run(0.5);
    const g = tap.player.position.y;
    let tapApex = g;
    tap.run(DT, { jump: true });
    for (let i = 0; i < 60; i++) {
      tap.run(DT);
      tapApex = Math.max(tapApex, tap.player.position.y);
    }
    expect(tapApex - g).toBeLessThan(2);
    expect(tapApex - g).toBeGreaterThan(0.8);
  });

  it('buffers a jump pressed just before landing', () => {
    const { player, run } = makeSim(flatLevel());
    run(0.5);
    run(DT, { jump: true });
    run(0.6, { jump: true });
    // Falling now; press jump a few frames before touching down.
    while (player.position.y > PLAYER.halfExtentY + 0.6) run(DT);
    run(DT, { jump: false });
    run(DT, { jump: true });
    run(0.15, { jump: true });
    expect(player.velocity.y).toBeGreaterThan(5);
  });

  it('allows coyote-time jumps just after walking off a ledge', () => {
    const level = flatLevel();
    const { player, run } = makeSim(level);
    run(0.5);
    // Walk right until just past the edge at x=40
    while (player.position.x < 40 + PLAYER.radius + 0.15) run(DT, { right: true });
    expect(player.isGrounded).toBe(false);
    run(DT, { right: true, jump: true });
    expect(player.velocity.y).toBeGreaterThan(10);
  });

  it('collides with walls instead of passing through', () => {
    const { player, run } = makeSim(flatLevel((b) => b.ground(10, 14, 6)));
    run(0.5);
    run(3, { right: true });
    expect(player.position.x).toBeLessThan(10);
    expect(player.position.x).toBeGreaterThan(9);
  });
});

describe('platforms', () => {
  it('mushrooms bounce the player high', () => {
    const { player, run, events } = makeSim(flatLevel((b) => b.mushroom(0, 1, 0)));
    run(0.2);
    expect(events.some((e) => e.type === 'bounce')).toBe(true);
    let apex = 0;
    for (let i = 0; i < 60; i++) {
      run(DT);
      apex = Math.max(apex, player.position.y);
    }
    expect(apex).toBeGreaterThan(5.5);
  });

  it('moving platforms carry the player', () => {
    const b = new LevelBuilder();
    b.section('t', 'entrance', -20, 100);
    b.moving(-1.5, 1.5, 0, 6, 0, 4);
    const level = b.build({ name: 't', start: { x: 0, y: 1.2 }, goal: { x: 1000, y: 0 }, killY: -10, waterY: -11, length: 100 });
    const { sim, player, run } = makeSim(level);
    run(0.3);
    expect(player.isGrounded).toBe(true);
    const offset = player.position.x - sim.platforms[0].x;
    run(1.7);
    expect(player.isAlive).toBe(true);
    expect(player.isGrounded).toBe(true);
    expect(player.position.x).toBeGreaterThan(5);
    // Carried exactly with the platform, no drift.
    expect(Math.abs(player.position.x - sim.platforms[0].x - offset)).toBeLessThan(0.02);
  });

  it('vertical lifts keep the player grounded while rising', () => {
    const b = new LevelBuilder();
    b.section('t', 'entrance', -20, 100);
    b.moving(-1.5, 1.5, 0, 0, 5, 4, 'wood');
    const level = b.build({ name: 't', start: { x: 0, y: 1.2 }, goal: { x: 1000, y: 0 }, killY: -10, waterY: -11, length: 100 });
    const { player, run, events } = makeSim(level);
    run(0.3);
    const landings = events.filter((e) => e.type === 'land').length;
    run(2);
    expect(player.position.y).toBeGreaterThan(4.5);
    expect(player.isGrounded).toBe(true);
    expect(events.filter((e) => e.type === 'land').length).toBe(landings);
  });

  it('crumbling platforms collapse and drop the player', () => {
    const b = new LevelBuilder();
    b.section('t', 'ruins', -20, 100);
    b.crumble(-1.5, 1.5, 0);
    const level = b.build({ name: 't', start: { x: 0, y: 1.2 }, goal: { x: 1000, y: 0 }, killY: -3.4, waterY: -3.6, length: 100 });
    const { sim, player, run } = makeSim(level);
    run(0.3);
    expect(player.isGrounded).toBe(true);
    run(1.5);
    expect(sim.platforms[0].phase).toBe('gone');
    expect(player.isAlive).toBe(false);
    expect(player.eliminatedBy).toBe('water');
  });
});

describe('new platforms', () => {
  const lvl = (extra: (b: LevelBuilder) => void, start = { x: 0, y: 1.2 }, killY = -10) => {
    const b = new LevelBuilder();
    b.section('t', 'entrance', -30, 100);
    extra(b);
    return b.build({ name: 't', start, goal: { x: 1000, y: 0 }, killY, waterY: killY - 1, length: 100 });
  };

  it('a rope swing carries its rider along the arc', () => {
    const { sim, player, run } = makeSim(lvl((b) => b.swing(0, 0, 3, 6, 0.6, 4)));
    run(0.3);
    expect(player.isGrounded).toBe(true);
    const offset = player.position.x - sim.platforms[0].x;
    run(1);
    expect(player.isAlive).toBe(true);
    expect(player.isGrounded).toBe(true);
    expect(Math.abs(player.position.x - sim.platforms[0].x - offset)).toBeLessThan(0.1);
    expect(Math.abs(sim.platforms[0].x)).toBeGreaterThan(2);
  });

  it('a seesaw tilts down on the side you stand on and carries you with it', () => {
    const { sim, player, run } = makeSim(lvl((b) => b.seesaw(-3, 3, 0), { x: 2, y: 1.2 }));
    run(1.5);
    expect(sim.platforms[0].rot).toBeLessThan(-0.15);
    expect(player.isGrounded).toBe(true);
    expect(player.position.y).toBeLessThan(0.7);
  });

  it('crates break when bumped from below', () => {
    const { sim, player, run, events } = makeSim(lvl((b) => {
      b.ground(-5, 5, 0);
      b.block(-0.5, 0.5, 3.4, 1, 'crate', { type: 'breakable', respawn: 8 });
    }));
    run(0.5);
    expect(player.isGrounded).toBe(true);
    run(0.4, { jump: true });
    expect(sim.platforms[1].phase).toBe('gone');
    expect(events.some((e) => e.type === 'shatter' && e.kind === 'crate')).toBe(true);
  });

  it('crates break under a hard landing but hold a gentle one', () => {
    const soft = makeSim(lvl((b) => b.crates(0, -1), { x: 0, y: 0.9 }));
    soft.run(1);
    expect(soft.sim.platforms[0].phase).toBe('idle');
    const hard = makeSim(lvl((b) => b.crates(0, -1), { x: 0, y: 8 }));
    hard.run(1);
    expect(hard.sim.platforms[0].phase).toBe('gone');
  });
});

describe('new hazards and enemies', () => {
  it('TNT lights on touch and explodes, eliminating a runner who lingers', () => {
    const { sim, player, run, events } = makeSim(flatLevel((b) => b.hazard({ type: 'tnt', x: 0.6, y: 0 })));
    run(0.4);
    expect(events.some((e) => e.type === 'fuse')).toBe(true);
    run(1.2);
    expect(events.some((e) => e.type === 'explosion')).toBe(true);
    expect(player.eliminatedBy).toBe('tnt');
    expect(sim.hazards[0].state).not.toBe('idle');
  });

  it('TNT can be outrun', () => {
    const { player, run } = makeSim(flatLevel((b) => b.hazard({ type: 'tnt', x: 0.6, y: 0 })));
    run(0.3);
    run(1.6, { right: true });
    expect(player.isAlive).toBe(true);
  });

  it('rolling barrels are lethal', () => {
    const { player, run } = makeSim(flatLevel((b) => b.hazard({ type: 'barrels', x: 8, y: 0, dir: -1, range: 20, period: 1 })));
    run(4);
    expect(player.eliminatedBy).toBe('barrel');
  });

  it('a boar charges a runner it spots', () => {
    const { sim, player, run } = makeSim(flatLevel((b) => b.enemy({ type: 'boar', x: 6, y: 0, minX: -5, maxX: 10 })));
    run(2);
    expect(['charge', 'stun']).toContain(sim.enemies[0].state);
    expect(player.eliminatedBy).toBe('boar');
  });

  it('a snail shell bounces you without hurting either of you', () => {
    const { sim, player, run, events } = makeSim({
      ...flatLevel((b) => b.enemy({ type: 'snail', x: 0, y: 0, minX: -0.01, maxX: 0.01, speed: 0 })),
      start: { x: 0, y: 4 },
    });
    run(0.6);
    expect(events.some((e) => e.type === 'bounce')).toBe(true);
    expect(player.isAlive).toBe(true);
    expect(sim.enemies[0].alive).toBe(true);
  });

  it('a bluebird dives at a runner passing below', () => {
    const { sim, run } = makeSim(flatLevel((b) => b.enemy({ type: 'bird', x: 1, y: 5, ampX: 0.1 })));
    run(1.6);
    expect(['dive', 'rise']).toContain(sim.enemies[0].state);
  });
});

describe('rules', () => {
  it('falling into the swamp eliminates the player', () => {
    const { sim, player, run } = makeSim(flatLevel());
    run(0.3);
    run(8, { right: true });
    expect(player.isAlive).toBe(false);
    expect(player.eliminatedBy).toBe('water');
    expect(sim.status).toBe('eliminated');
    const t = sim.time;
    run(1);
    expect(sim.time).toBe(t);
  });

  it('spikes eliminate the player', () => {
    const { player, run } = makeSim(flatLevel((b) => b.hazard({ type: 'spikes', x: 6, y: 0, w: 2 })));
    run(0.3);
    run(2, { right: true });
    expect(player.eliminatedBy).toBe('spikes');
  });

  it('stomping an enemy defeats it and bounces; walking into it eliminates', () => {
    const stompLevel = flatLevel((b) => b.enemy({ type: 'beetle', x: 0, y: 0, minX: -0.01, maxX: 0.01, speed: 0 }));
    const { sim, player, run } = makeSim({ ...stompLevel, start: { x: 0, y: 4 } });
    run(0.5);
    expect(sim.enemies[0].alive).toBe(false);
    expect(player.isAlive).toBe(true);
    expect(player.stats.stomps).toBe(1);

    const walk = makeSim(flatLevel((b) => b.enemy({ type: 'beetle', x: 5, y: 0, minX: 4.99, maxX: 5.01, speed: 0 })));
    walk.run(0.3);
    walk.run(2, { right: true });
    expect(walk.player.eliminatedBy).toBe('beetle');
  });

  it('the bramble catches a player who stands still', () => {
    const { player, run } = makeSim(flatLevel(), true);
    run(14);
    expect(player.isAlive).toBe(false);
    expect(player.eliminatedBy).toBe('bramble');
  });
});

describe('the jungle level', () => {
  const level = createJungleLevel();

  it('has five sections in order covering the level', () => {
    expect(level.sections.map((s) => s.theme)).toEqual(['entrance', 'mushroom', 'ruins', 'deep', 'canopy']);
    for (let i = 1; i < level.sections.length; i++) {
      expect(level.sections[i].startX).toBe(level.sections[i - 1].endX);
    }
  });

  it('has unique ids and a standing spot for the start and goal', () => {
    const ids = [...level.platforms, ...level.enemies, ...level.hazards].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    const under = (x: number, y: number) =>
      level.platforms.some((p) => Math.abs(p.x - x) < p.w / 2 && Math.abs(p.y + p.h / 2 - y) < 0.01);
    expect(under(level.start.x, 0)).toBe(true);
    expect(under(level.goal.x, level.goal.y)).toBe(true);
  });

  it('runs a full simulation of the level without errors', () => {
    const { sim, player, run } = makeSim(level, true);
    run(2);
    expect(player.isGrounded).toBe(true);
    run(20, { right: true, sprint: true, jump: false });
    expect(Number.isFinite(player.position.x)).toBe(true);
    expect(sim.time).toBeGreaterThan(0);
  });
});

describe('the whole level can be beaten by a reflex bot', () => {
  it.each([false, true])('reaches the Canopy Shrine (bramble: %s)', (chase) => {
    const level = createJungleLevel();
    const world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    const sim = new GameSimulation(level, { chase });
    sim.attachPhysics(new RapierPhysics(RAPIER, world));
    const p = sim.addPlayer(LOCAL_PLAYER_ID);
    const plat = (left: number) => sim.platforms.find((q) => Math.abs(q.def.x - q.def.w / 2 - left) < 0.05)!;
    const off = (left: number) => {
      const q = plat(left);
      return { x: q.x - q.def.x, y: q.y - q.def.y };
    };
    const haz = (x: number) => sim.hazards.find((h) => Math.abs(h.def.x - x) < 0.05)!;
    const enemy = (type: string) => sim.enemies.find((e) => e.def.type === type)!;
    const bot = createAutopilot([
      { atX: 113, until: () => off(120).x < -4.4 },
      { atX: 115.5, until: () => off(120).x > 4.4 },
      { atX: 167.6, until: () => off(169).y < 0.15 },
      { atX: 169.6, until: () => off(169).y > 4.9 },
      { atX: 248, until: () => haz(253.2).angle > 0.41 && haz(253.2).angle < 0.6 && Math.cos(sim.worldTime * (2 * Math.PI) / 3.6) > 0 },
      { atX: 280, until: () => haz(283.5).state === 'rise' && haz(283.5).y > 6.6 },
      { atX: 285.6, until: () => haz(288.4).state === 'rise' && haz(288.4).y > 6.6 },
      { atX: 290.2, until: () => haz(293.9).darts.length === 0 && haz(293.9).timer > 0.55 && haz(293.9).timer < 0.9 },
      { atX: 296.6, until: () => off(298.5).x < 0.3 },
      { atX: 299, until: () => off(298.5).x > 4.1 },
      { atX: 355.4, until: () => { const r = sim.enemies.find((e) => e.def.type === 'roller' && e.def.x === 372)!; const w = enemy('wasp'); return r.facing === 1 && r.x > 364 && r.x < 368 && w.x < 355 && w.facing === -1; } },
      { atX: 377.2, until: () => enemy('snapjaw').state === 'hidden' && enemy('snapjaw').timer < 0.2 },
      { atX: 429, until: () => off(432).y < 0.15 },
      { atX: 432.5, until: () => off(432).y > 2.85 && off(438).x < 0.4 },
      { atX: 438.6, until: () => off(438).x > 4.6 },
    ]);
    let prevJump = false;
    let trace = '';
    for (let i = 0; i < 60 * 240 && sim.status === 'running'; i++) {
      const input = bot(sim, p);
      input.jumpPressed = input.jump && !prevJump;
      prevJump = input.jump;
      sim.setInput(LOCAL_PLAYER_ID, input);
      sim.step(DT);
      world.step();
      if (i % 120 === 0) trace += ` ${p.position.x.toFixed(0)}`;
    }
    const where = `x=${p.position.x.toFixed(2)} y=${p.position.y.toFixed(2)} cause=${p.eliminatedBy} t=${sim.time.toFixed(1)} trace:${trace}`;
    console.log(`bot finished=${sim.status} chase=${chase} time=${sim.time.toFixed(1)}s ${where}`);
    expect(sim.status, where).toBe('victory');
    expect(sim.time).toBeLessThan(240);
  });
});

describe('section spawn points', () => {
  it('every ?section=N spawn lands safely on ground', async () => {
    const { levelForUrl } = await import('../level');
    const base = createJungleLevel();
    for (let n = 2; n <= 5; n++) {
      (globalThis as { window?: unknown }).window = { location: { search: `?section=${n}` } };
      const level = levelForUrl(base);
      const { player, run } = makeSim(level);
      run(1);
      expect(player.isAlive, `section ${n}`).toBe(true);
      expect(player.isGrounded, `section ${n}`).toBe(true);
    }
    delete (globalThis as { window?: unknown }).window;
  });
});
