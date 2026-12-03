import { describe, expect, it } from 'vitest';
import { PLAYER } from '../config';
import { GameSimulation, LOCAL_PLAYER_ID } from '../GameSimulation';
import { LevelBuilder } from '../level/LevelBuilder';
import { EndlessGenerator, FORK_RISE } from '../level/endless';
import { WORLD_ORDER, worldForRace } from '../level/worlds';
import type { LevelDef } from '../level/types';
import { SimplePhysics } from '../physics/SimplePhysics';
import { syncCollapse } from '../systems/platformSystem';
import type { GameEvent, InputState } from '../types';
import { createAutopilot } from './autopilot';

const DT = 1 / 60;

function makeSim(level: LevelDef, chase = false) {
  const sim = new GameSimulation(level, { chase });
  sim.attachPhysics(new SimplePhysics());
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
    }
  };
  return { sim, player, events, run };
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

  it('a collapse decided elsewhere catches up to the same timeline', () => {
    const level = () => {
      const b = new LevelBuilder();
      b.section('t', 'ruins', -20, 100);
      b.crumble(-1.5, 1.5, 0);
      return b.build({ name: 't', start: { x: 0, y: 1.2 }, goal: { x: 1000, y: 0 }, killY: -3.4, waterY: -3.6, length: 100 });
    };
    // The host's runner stands on the platform; on a client that runner is remote, so nothing
    // triggers locally until the host's timeline is applied.
    const host = makeSim(level());
    const client = new GameSimulation(level(), { chase: false });
    for (let i = 0; i < 18; i++) client.step(DT);
    host.run(0.3);
    expect(host.sim.platforms[0].phase).not.toBe('idle');
    expect(client.platforms[0].phase).toBe('idle');
    syncCollapse(client, client.platforms[0], host.sim.platforms[0].cycleStart);
    for (let i = 0; i < 60; i++) {
      host.run(DT);
      client.step(DT);
    }
    expect(client.platforms[0].phase).toBe(host.sim.platforms[0].phase);
    expect(client.platforms[0].enabled).toBe(host.sim.platforms[0].enabled);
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

  it('stays grounded (and can jump) while running down a tilting seesaw', () => {
    const { player, run } = makeSim(lvl((b) => b.seesaw(-3, 3, 0, 0.24), { x: 0.3, y: 1.2 }));
    run(0.3);
    let airborne = 0;
    for (let i = 0; i < 90 && player.position.x < 2.6; i++) {
      run(DT, { right: true });
      if (!player.isGrounded) airborne++;
    }
    expect(player.position.x).toBeGreaterThan(1.5);
    expect(airborne).toBe(0);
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

  it('a dart trap holds fire while a runner is right in front of it', () => {
    const { sim, player, run } = makeSim(flatLevel((b) => b.hazard({ type: 'darttrap', x: 1.5, y: 0.45, period: 0.6, range: 5 })));
    run(3);
    expect(player.isAlive).toBe(true);
    expect(sim.hazards[0].darts.length).toBe(0);
    // Step back out of point-blank range: it fires.
    run(0.6, { left: true });
    run(0.5);
    expect(sim.hazards[0].darts.length + (player.isAlive ? 0 : 1)).toBeGreaterThan(0);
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

  it('a bluebird swoops at a runner who has passed below, pulling up short of them', () => {
    const { sim, player, run } = makeSim(flatLevel((b) => b.enemy({ type: 'bird', x: -1, y: 5, ampX: 0.1 })));
    run(1.6);
    expect(['dive', 'rise']).toContain(sim.enemies[0].state);
    run(1.5);
    expect(player.isAlive).toBe(true);
  });

  it('a jumping fish leaps out of the water and is lethal mid-leap', () => {
    const { sim, run } = makeSim(flatLevel((b) => b.enemy({ type: 'fish', x: 60, y: 1, period: 2 })));
    const fish = sim.enemies[0];
    expect(fish.state).toBe('under');
    let peak = -Infinity;
    for (let i = 0; i < 4 * 60; i++) {
      run(1 / 60);
      peak = Math.max(peak, fish.y);
    }
    expect(peak).toBeGreaterThan(0.9);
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

  it('pop-up spikes are harmless while down and lethal once they stab up', () => {
    const { sim, player, run } = makeSim(flatLevel((b) => b.hazard({ type: 'popspikes', x: 0, y: 0, w: 1.6, period: 3, phase: 0 })));
    const spikes = sim.hazards[0];
    run(1);
    expect(spikes.state).toBe('down');
    expect(player.isAlive).toBe(true);
    run(0.8);
    expect(spikes.state).toBe('warn');
    expect(player.isAlive).toBe(true);
    run(0.5);
    expect(player.eliminatedBy).toBe('spikes');
  });

  it('a barrel stack holds its barrel while a runner is right in front of it', () => {
    const { sim, run } = makeSim({
      ...flatLevel((b) => b.hazard({ type: 'barrels', x: 3, y: 0, dir: -1, range: 10, variant: 'break', period: 1, phase: 0 })),
      start: { x: 1, y: 1.2 },
    });
    run(2.5);
    expect(sim.hazards[0].barrels.length).toBe(0);
  });

  it('the bramble catches a player who stands still', () => {
    const { player, run } = makeSim(flatLevel(), true);
    run(14);
    expect(player.isAlive).toBe(false);
    expect(player.eliminatedBy).toBe('bramble');
  });
});

describe('the endless level', () => {
  it('starts on safe flat ground and has unique ids as it grows', () => {
    const gen = new EndlessGenerator(7);
    gen.extendTo(3000);
    const ids = [...gen.level.platforms, ...gen.level.enemies, ...gen.level.hazards].map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(gen.generatedTo).toBeGreaterThanOrEqual(3000);
    const start = gen.level.platforms[0];
    expect(Math.abs(start.y + start.h / 2)).toBeLessThan(0.01);
    expect(gen.level.sections.length).toBeGreaterThan(10);
  });

  it('never leaves a gap wider than a plain running jump', () => {
    const gen = new EndlessGenerator(3);
    gen.extendTo(5000);
    // Moving platforms cover their whole travel range.
    const spans = gen.level.platforms
      .map((p) => {
        const dx = p.behavior.type === 'moving' ? p.behavior.dx : 0;
        return { left: p.x - p.w / 2 + Math.min(0, dx), right: p.x + p.w / 2 + Math.max(0, dx) };
      })
      .sort((a, b) => a.left - b.left);
    let reach = spans[0].right;
    for (const s of spans.slice(1)) {
      if (s.left > reach) expect(s.left - reach, `gap at ${reach.toFixed(1)}`).toBeLessThan(4.9);
      reach = Math.max(reach, s.right);
    }
  });

  it('forks: a mushroom in a gap bounces you up onto a high route above the low one', () => {
    let tried = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const gen = new EndlessGenerator(seed);
      gen.extendTo(2500);
      const forks = gen.level.platforms.filter((p) => p.behavior.type === 'bounce' && p.behavior.power > 22);
      for (const m of forks.slice(0, 3)) {
        tried++;
        const capTop = m.y + m.h / 2;
        const hi = capTop + 0.9 + FORK_RISE;
        // The high route is there, ahead of the mushroom.
        expect(gen.level.platforms.some((p) => Math.abs(p.y + p.h / 2 - hi) < 0.01 && p.x > m.x)).toBe(true);
        // Drop onto it while running right, without even holding jump: you land up there.
        const sim = new GameSimulation(gen.level, { chase: false });
        sim.attachPhysics(new SimplePhysics());
        const p = sim.addPlayer(LOCAL_PLAYER_ID);
        p.position.x = m.x - 1;
        p.position.y = capTop + 2;
        let landedHigh = false;
        for (let i = 0; i < 90 && !landedHigh; i++) {
          sim.setInput(LOCAL_PLAYER_ID, { left: false, right: true, jump: false, sprint: false, jumpPressed: false });
          sim.step(DT);
          landedHigh = p.isGrounded && p.position.y - PLAYER.halfExtentY > hi - 0.1;
        }
        expect(p.isAlive).toBe(true);
        expect(landedHigh, `fork at ${m.x.toFixed(0)} seed ${seed}`).toBe(true);
      }
    }
    expect(tried).toBeGreaterThan(5);
  });

  it('streams the world: generates ahead and forgets what is far behind', () => {
    const gen = new EndlessGenerator(11);
    const sim = new GameSimulation(gen.level, { chase: false, generator: gen });
    sim.attachPhysics(new SimplePhysics());
    const p = sim.addPlayer(LOCAL_PLAYER_ID);
    sim.step(DT);
    expect(gen.generatedTo).toBeGreaterThan(60);
    // Teleport far ahead: the world follows.
    p.position.x = 400;
    sim.step(DT);
    expect(gen.generatedTo).toBeGreaterThan(470);
    expect(sim.platforms.every((q) => q.def.x + q.def.w / 2 > 400 - 60)).toBe(true);
  });
});

describe('the endless level can be run by a reflex bot', () => {
  it.each([1, 2, 3, 4, 5, 6])('survives the first 1500 m (seed %s)', (seed) => {
    const gen = new EndlessGenerator(seed);
    const sim = new GameSimulation(gen.level, { chase: false, generator: gen });
    sim.attachPhysics(new SimplePhysics());
    const p = sim.addPlayer(LOCAL_PLAYER_ID);
    const bot = createAutopilot([]);
    let prevJump = false;
    let trace = '';
    for (let i = 0; i < 60 * 500 && sim.status === 'running' && p.position.x < 1500; i++) {
      const input = bot(sim, p);
      input.jumpPressed = input.jump && !prevJump;
      prevJump = input.jump;
      sim.setInput(LOCAL_PLAYER_ID, input);
      sim.step(DT);
      if (i % 120 === 0) trace += ` ${p.position.x.toFixed(0)}`;
    }
    const where = `x=${p.position.x.toFixed(2)} y=${p.position.y.toFixed(2)} cause=${p.eliminatedBy} t=${sim.time.toFixed(1)} trace:${trace}`;
    expect(p.isAlive, where).toBe(true);
    expect(p.position.x, where).toBeGreaterThanOrEqual(1500);
  });
});

describe('worlds', () => {
  it('a world changes only the look: the same seed builds the same track everywhere', () => {
    const track = (world: (typeof WORLD_ORDER)[number]) => {
      const gen = new EndlessGenerator(77, world);
      gen.extendTo(900);
      return {
        shape: gen.level.platforms.map((p) => [p.id, p.x, p.y, p.w, p.h, p.behavior.type]),
        hazards: gen.level.hazards.map((h) => [h.type, h.x, h.y]),
        enemies: gen.level.enemies.map((e) => [e.type, e.x, e.y]),
        themes: new Set(gen.level.platforms.map((p) => p.theme)),
      };
    };
    const jungle = track('jungle');
    for (const world of WORLD_ORDER) {
      const t = track(world);
      expect(t.shape).toEqual(jungle.shape);
      expect(t.hazards).toEqual(jungle.hazards);
      expect(t.enemies).toEqual(jungle.enemies);
      if (world !== 'jungle') expect([...t.themes].some((th) => jungle.themes.has(th))).toBe(false);
    }
  });

  it('a series visits a different world in each race', () => {
    const worlds = [1, 2, 3, 4, 5].map(worldForRace);
    expect(new Set(worlds).size).toBe(5);
    expect(worlds[0]).toBe('jungle');
  });
});
