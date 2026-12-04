import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Fake network: every write reaches the other side's listeners LATENCY ms later. */
const net = vi.hoisted(() => ({
  now: 0,
  latency: 100,
  listeners: [] as { path: string; cb: (s: { val: () => unknown }) => void }[],
  queue: [] as { at: number; path: string; value: unknown }[],
  inputs: {} as Record<string, unknown>,
}));
vi.mock('../firebase', () => ({ firebase: () => ({ db: null }), multiplayerAvailable: true }));
vi.mock('../clock', () => ({ serverNow: () => net.now, startServerClock: () => {} }));
vi.mock('../rooms', () => ({ setStatus: async () => {}, publishResult: async () => {} }));
vi.mock('firebase/database', () => ({
  ref: (_db: unknown, path: string) => path,
  onValue: (path: string, cb: (s: { val: () => unknown }) => void) => {
    net.listeners.push({ path, cb });
    return () => {};
  },
  set: async (path: string, value: unknown) => {
    net.queue.push({ at: net.now + net.latency, path, value: JSON.parse(JSON.stringify(value)) });
  },
}));

const keys = vi.hoisted(() => ({ left: false, right: false, jump: false, sprint: false, jumpPressed: false }));
vi.mock('../../game/input/InputManager', () => ({ inputManager: { sample: () => ({ ...keys }), clearPresses: () => {}, reset: () => {} } }));

import { MatchSession } from '../match/MatchSession';
import { useMp } from '../store';
import type { MatchSetup } from '../types';

const START = 1_000_000;
const FRAME = 1000 / 60;

function deliver() {
  const due = net.queue.filter((m) => m.at <= net.now);
  net.queue = net.queue.filter((m) => m.at > net.now);
  for (const m of due) {
    const inputs = /^(.*\/inputs)\/(.+)$/.exec(m.path);
    if (inputs) net.inputs[inputs[2]] = m.value;
    const path = inputs ? inputs[1] : m.path;
    const value = inputs ? { ...net.inputs } : m.value;
    for (const l of net.listeners) if (l.path === path) l.cb({ val: () => value });
  }
}

function setup() {
  const match = { round: 1, seed: 5, startAt: START, race: 1, roster: { host: { n: 'H', c: 'rat', s: 0 }, me: { n: 'M', c: 'fox', s: 1 } } } as MatchSetup;
  const host = new MatchSession('ROOM', 'host', match, true);
  const client = new MatchSession('ROOM', 'me', match, false);
  // Flat endless ground: only the networking is under test.
  for (const s of [host, client]) {
    s.sim.chase.enabled = false;
    s.sim.options.generator = undefined;
    for (const p of [...s.sim.platforms]) s.sim.physics!.removePlatform(p.def.id);
    s.sim.platforms = [];
    s.sim.platformById.clear();
    s.sim.enemies = [];
    s.sim.hazards = [];
    s.sim.addChunk({ platforms: [{ id: 'floor', x: 0, y: -1, w: 4000, h: 2, d: 4, behavior: { type: 'static' }, style: 'ground' }], enemies: [], hazards: [] } as never);
    for (const p of s.sim.players.values()) p.position.y = 0.72;
  }
  return { host, client };
}

/** Runs both devices; returns the biggest per-frame move of `id` on the client's screen. */
function run(host: MatchSession, client: MatchSession, ms: number, id = 'me', clientFrozen = false) {
  let biggest = 0;
  for (let t = 0; t < ms; t += FRAME) {
    net.now += FRAME;
    deliver();
    // The host's player stands still; the keys are the client's.
    const held = { ...keys };
    Object.assign(keys, { left: false, right: id !== 'me', jump: false, sprint: false, jumpPressed: false });
    host.tick(FRAME / 1000);
    Object.assign(keys, held);
    if (clientFrozen) continue;
    const p = client.sim.getPlayer(id)!;
    const x = p.position.x;
    client.tick(FRAME / 1000);
    biggest = Math.max(biggest, Math.abs(p.position.x - x));
  }
  return biggest;
}

const gap = (a: MatchSession, b: MatchSession) => Math.abs(a.sim.getPlayer('me')!.position.x - b.sim.getPlayer('me')!.position.x);

describe('client sync over a laggy connection', () => {
  beforeEach(() => {
    net.now = START;
    net.latency = 100;
    net.listeners = [];
    net.queue = [];
    net.inputs = {};
    Object.assign(keys, { left: false, right: false, jump: false, sprint: false, jumpPressed: false });
    useMp.setState({ players: { host: { connected: true }, me: { connected: true } } as never });
  });
  afterEach(() => vi.restoreAllMocks());

  for (const error of [2, 8]) {
    it(`settles after a ${error} m disagreement instead of bouncing around`, () => {
      const { host, client } = setup();
      run(host, client, 1000);
      client.sim.getPlayer('me')!.position.x += error;
      let worst = 0;
      for (let i = 0; i < 120; i++) {
        run(host, client, FRAME);
        worst = Math.max(worst, gap(host, client));
      }
      expect(worst).toBeLessThan(error + 0.5);
      expect(gap(host, client)).toBeLessThan(0.7);
    });
  }

  it('gets back onto the ground when only the client fell', () => {
    const { host, client } = setup();
    run(host, client, 1000);
    client.sim.getPlayer('me')!.position.y = -4;
    run(host, client, 3000);
    expect(client.sim.getPlayer('me')!.position.y).toBeCloseTo(host.sim.getPlayer('me')!.position.y, 1);
  });

  it('stays on the shared clock after a device stalls', () => {
    const { host, client } = setup();
    run(host, client, 1000);
    run(host, client, 5000, 'me', true);
    run(host, client, 500);
    expect(client.sim.time).toBeCloseTo(host.sim.time, 1);
    expect(client.sim.worldTime).toBeCloseTo(host.sim.worldTime, 1);
    keys.right = true;
    run(host, client, 1500);
    expect(run(host, client, 2000)).toBeLessThan(0.4);
  });

  it('draws other runners smoothly', () => {
    const { host, client } = setup();
    run(host, client, 2000, 'host');
    // 7.5 m/s is 0.125 m per frame; stuttering shows up as bigger jumps.
    expect(run(host, client, 2000, 'host')).toBeLessThan(0.2);
  });

  for (const latency of [50, 100, 200, 300]) {
    it(`never yanks a running, jumping player around at ${latency} ms`, () => {
      net.latency = latency;
      const { host, client } = setup();
      run(host, client, 1000);
      let biggest = 0;
      for (let i = 0; i < 900; i++) {
        keys.right = i % 200 < 140;
        keys.left = i % 200 >= 160;
        keys.jump = i % 47 < 15;
        keys.jumpPressed = i % 47 === 0;
        biggest = Math.max(biggest, run(host, client, FRAME));
      }
      expect(biggest).toBeLessThan(0.6);
    });
  }
});
