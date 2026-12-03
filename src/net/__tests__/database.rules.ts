/// <reference types="node" />
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { get, ref, remove, runTransaction, set, update } from 'firebase/database';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

/**
 * Proves database.rules.json against the emulator: who may create, join, change, start, publish
 * and decide what in a multiplayer room.
 */
let env: RulesTestEnvironment;
const CODE = 'ABCDE';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-junglerumble',
    database: { host: '127.0.0.1', port: 9000, rules: readFileSync('database.rules.json', 'utf8') },
  });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearDatabase());

const db = (uid: string | null) => (uid ? env.authenticatedContext(uid).database() : env.unauthenticatedContext().database());
const player = (slot: number, extra = {}) => ({ name: 'Runner', character: 'rat', ready: false, connected: true, slot, joinedAt: Date.now() - 10, ...extra });
const room = (host = 'host') => ({
  hostId: host,
  status: 'lobby',
  createdAt: Date.now() - 10,
  maxPlayers: 8,
  slots: { 0: host },
  players: { [host]: player(0) },
});

/** Seeds a room (bypassing rules) with the host plus `others` in slots 1.. */
async function seed(others: string[] = [], status = 'lobby') {
  await env.withSecurityRulesDisabled(async (ctx) => {
    const r = room();
    r.status = status;
    others.forEach((uid, i) => {
      (r.slots as Record<number, string>)[i + 1] = uid;
      (r.players as Record<string, unknown>)[uid] = player(i + 1);
    });
    await set(ref(ctx.database(), `rooms/${CODE}`), r);
  });
}

/** What a client does to join: claim a free slot, then write its player entry. */
async function join(uid: string, slot: number) {
  const d = db(uid);
  await set(ref(d, `rooms/${CODE}/slots/${slot}`), uid);
  await set(ref(d, `rooms/${CODE}/players/${uid}`), player(slot));
}

describe('rooms', () => {
  it('only signed-in players can read or create rooms', async () => {
    await assertFails(get(ref(db(null), `rooms/${CODE}`)));
    await assertFails(set(ref(db(null), `rooms/${CODE}`), room()));
    await assertSucceeds(set(ref(db('host'), `rooms/${CODE}`), room()));
    await assertSucceeds(get(ref(db('alice'), `rooms/${CODE}`)));
    await assertFails(get(ref(db('alice'), 'rooms')));
  });

  it('the creator must be the host, and an existing room cannot be overwritten', async () => {
    await assertFails(set(ref(db('alice'), `rooms/${CODE}`), room('host')));
    await assertSucceeds(set(ref(db('host'), `rooms/${CODE}`), room()));
    await assertFails(set(ref(db('alice'), `rooms/${CODE}`), room('alice')));
  });

  it('rejects malformed room codes and extra fields', async () => {
    await assertFails(set(ref(db('host'), 'rooms/abc'), room()));
    await assertFails(set(ref(db('host'), `rooms/${CODE}`), { ...room(), admin: true }));
  });
});

describe('joining', () => {
  it('a player can claim a free slot and write their own entry', async () => {
    await seed();
    await assertSucceeds(join('alice', 1));
  });

  it('cannot take an occupied slot or point an entry at someone else\'s slot', async () => {
    await seed(['bob']);
    await assertFails(set(ref(db('alice'), `rooms/${CODE}/slots/1`), 'alice'));
    await assertFails(set(ref(db('alice'), `rooms/${CODE}/players/alice`), player(1)));
  });

  it('enforces capacity: there are only eight slots', async () => {
    await seed(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
    await assertFails(set(ref(db('late'), `rooms/${CODE}/slots/8`), 'late'));
    const res = await runTransaction(ref(db('late'), `rooms/${CODE}/slots/3`), (cur) => (cur === null ? 'late' : undefined));
    if (res.committed) throw new Error('took a full slot');
  });

  it('nobody new can join once the match has started', async () => {
    await seed([], 'playing');
    await assertFails(set(ref(db('alice'), `rooms/${CODE}/slots/1`), 'alice'));
  });

  it('a returning player may still update their entry mid-match', async () => {
    await seed(['alice'], 'playing');
    await assertSucceeds(update(ref(db('alice'), `rooms/${CODE}/players/alice`), { connected: true }));
  });
});

describe('player data', () => {
  it('players can change only their own character and ready state', async () => {
    await seed(['alice', 'bob']);
    await assertSucceeds(update(ref(db('alice'), `rooms/${CODE}/players/alice`), { character: 'fox', ready: true }));
    await assertFails(update(ref(db('alice'), `rooms/${CODE}/players/bob`), { ready: true }));
    await assertFails(update(ref(db('alice'), `rooms/${CODE}/players/bob`), { character: 'fox' }));
    await assertFails(update(ref(db('host'), `rooms/${CODE}/players/alice`), { ready: true }));
  });

  it('validates the shape and size of player data', async () => {
    await seed(['alice']);
    const me = ref(db('alice'), `rooms/${CODE}/players/alice`);
    await assertFails(update(me, { character: 'dragon' }));
    await assertFails(update(me, { name: 'x'.repeat(40) }));
    await assertFails(update(me, { ready: 'yes' }));
    await assertFails(update(me, { score: 9999 }));
    await assertFails(update(me, { slot: 0 }));
  });

  it('the host may remove a player who has gone, other players may not', async () => {
    await seed(['alice', 'bob']);
    await assertFails(remove(ref(db('alice'), `rooms/${CODE}/players/bob`)));
    await assertSucceeds(remove(ref(db('host'), `rooms/${CODE}/players/bob`)));
  });
});

describe('match control', () => {
  const match = () => ({ round: 1, seed: 42, startAt: Date.now() + 3000, roster: { host: { n: 'Host', c: 'rat', s: 0 } } });

  it('only the host can start the game', async () => {
    await seed(['alice']);
    await assertFails(update(ref(db('alice'), `rooms/${CODE}`), { status: 'countdown', match: match() }));
    await assertSucceeds(update(ref(db('host'), `rooms/${CODE}`), { status: 'countdown', match: match() }));
  });

  it('accepts series race and standings, in the expected shape', async () => {
    await seed();
    const m = ref(db('host'), `rooms/${CODE}/match`);
    const standings = { host: { n: 'Host', c: 'rat', pts: 10, wins: 1, dist: 120 } };
    await assertSucceeds(set(m, { ...match(), race: 2, standings }));
    await assertFails(set(m, { ...match(), race: 6 }));
    await assertFails(set(m, { ...match(), race: 2, standings: { host: { ...standings.host, bonus: 5 } } }));
  });

  it('validates status transitions', async () => {
    await seed();
    const status = ref(db('host'), `rooms/${CODE}/status`);
    await assertFails(set(status, 'results'));
    await assertFails(set(status, 'banana'));
    await assertSucceeds(set(status, 'countdown'));
    await assertSucceeds(set(status, 'playing'));
    await assertSucceeds(set(status, 'results'));
    await assertSucceeds(set(status, 'lobby'));
  });

  it('only the host publishes snapshots and results', async () => {
    await seed(['alice'], 'playing');
    const snap = { k: Date.now(), t: 1, r: 1, p: { alice: { x: 1, y: 1, f: 4 } } };
    await assertFails(set(ref(db('alice'), `rooms/${CODE}/snap`), snap));
    await assertSucceeds(set(ref(db('host'), `rooms/${CODE}/snap`), snap));
    const result = { round: 1, winner: 'alice', ranking: { alice: { place: 1 } } };
    await assertFails(set(ref(db('alice'), `rooms/${CODE}/result`), result));
    await assertSucceeds(set(ref(db('host'), `rooms/${CODE}/result`), result));
  });

  it('players send only their own inputs, in the expected shape', async () => {
    await seed(['alice'], 'playing');
    await assertSucceeds(set(ref(db('alice'), `rooms/${CODE}/inputs/alice`), { r: 1, s: 1, b: 5, j: 0 }));
    await assertFails(set(ref(db('alice'), `rooms/${CODE}/inputs/host`), { r: 1, s: 1, b: 5, j: 0 }));
    await assertFails(set(ref(db('alice'), `rooms/${CODE}/inputs/alice`), { r: 1, s: 1, b: 99, j: 0 }));
    await assertFails(set(ref(db('outsider'), `rooms/${CODE}/inputs/outsider`), { r: 1, s: 1, b: 0, j: 0 }));
  });
});

describe('host changes', () => {
  it('a player can take over only from a disconnected host', async () => {
    await seed(['alice']);
    await assertFails(set(ref(db('alice'), `rooms/${CODE}/hostId`), 'alice'));
    await env.withSecurityRulesDisabled((ctx) => set(ref(ctx.database(), `rooms/${CODE}/players/host/connected`), false));
    await assertSucceeds(set(ref(db('alice'), `rooms/${CODE}/hostId`), 'alice'));
    await assertSucceeds(set(ref(db('alice'), `rooms/${CODE}/status`), 'lobby'));
  });

  it('the host can hand over to another player, but not to an outsider', async () => {
    await seed(['alice']);
    await assertFails(set(ref(db('host'), `rooms/${CODE}/hostId`), 'stranger'));
    await assertSucceeds(set(ref(db('host'), `rooms/${CODE}/hostId`), 'alice'));
  });

  it('only the host can delete a fresh room', async () => {
    await seed(['alice']);
    await assertFails(remove(ref(db('alice'), `rooms/${CODE}`)));
    await assertSucceeds(remove(ref(db('host'), `rooms/${CODE}`)));
  });
});
