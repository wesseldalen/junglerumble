import { get, ref, remove, runTransaction, serverTimestamp, set, update } from 'firebase/database';
import type { CharacterId } from '../game/characters';
import { ensureSignedIn } from './auth';
import { serverNow } from './clock';
import { firebase } from './firebase';
import { randomRoomCode } from './roomCode';
import { MAX_PLAYERS, RoomError, type MatchResult, type MatchSetup, type RoomHeader, type RoomPlayer, type RoomStatus, type RosterEntry, type Standing } from './types';

/**
 * Room service: creating, joining and leaving rooms, and the host's room-level operations.
 * Concurrent operations (claiming a seat, creating a code) use transactions.
 */

export interface Profile {
  name: string;
  character: CharacterId;
}

const roomRef = (code: string, path = '') => ref(firebase().db, `rooms/${code}${path ? `/${path}` : ''}`);

/** Firebase errors → friendly room errors. */
function asRoomError(e: unknown): RoomError {
  if (e instanceof RoomError) return e;
  const msg = String((e as { message?: string })?.message ?? e);
  if (/permission|denied/i.test(msg)) return new RoomError('denied', msg);
  return new RoomError('network', msg);
}

function newPlayer(profile: Profile, slot: number): Record<string, unknown> {
  return { name: profile.name, character: profile.character, ready: false, connected: true, slot, joinedAt: serverTimestamp() };
}

/** Creates a room with a fresh code (retrying on the rare collision) and makes you its host. */
export async function createRoom(profile: Profile): Promise<string> {
  try {
    const uid = await ensureSignedIn();
    for (let attempt = 0; attempt < 6; attempt++) {
      const code = randomRoomCode();
      const res = await runTransaction(
        roomRef(code),
        (cur) => {
          if (cur !== null) return undefined; // taken: abort and try another code
          return {
            hostId: uid,
            status: 'lobby',
            createdAt: serverTimestamp(),
            maxPlayers: MAX_PLAYERS,
            slots: { 0: uid },
            players: { [uid]: newPlayer(profile, 0) },
          };
        },
        { applyLocally: false },
      );
      if (res.committed) return code;
    }
    throw new RoomError('network', 'Could not find a free room code');
  } catch (e) {
    throw asRoomError(e);
  }
}

/**
 * Joins a room: claims the first free seat with a transaction (so two players can never take
 * the same one), then writes your player entry. Coming back to a room you're already in (after
 * a refresh) just marks you connected again.
 */
export async function joinRoom(code: string, profile: Profile): Promise<void> {
  let claimed: number | null = null;
  try {
    const uid = await ensureSignedIn();
    const header = await get(roomRef(code));
    if (!header.exists()) throw new RoomError('not-found');
    const room = header.val() as RoomHeader & { players?: Record<string, RoomPlayer>; slots?: Record<string, string> };
    const mine = room.players?.[uid];
    if (mine) {
      await update(roomRef(code, `players/${uid}`), { connected: true });
      return;
    }
    if (room.status !== 'lobby') throw new RoomError('started');
    const taken = Object.keys(room.slots ?? {}).length;
    if (taken >= MAX_PLAYERS) throw new RoomError('full');
    for (let slot = 0; slot < MAX_PLAYERS && claimed === null; slot++) {
      if (room.slots?.[slot]) continue;
      const res = await runTransaction(roomRef(code, `slots/${slot}`), (cur) => (cur === null ? uid : undefined), { applyLocally: false });
      if (res.committed) claimed = slot;
    }
    if (claimed === null) throw new RoomError('full');
    await set(roomRef(code, `players/${uid}`), newPlayer(profile, claimed));
  } catch (e) {
    // Don't keep a seat we couldn't sit in.
    if (claimed !== null) await remove(roomRef(code, `slots/${claimed}`)).catch(() => {});
    const err = asRoomError(e);
    // A denied seat claim almost always means the match started between our read and the claim.
    if (err.code === 'denied' && claimed === null) throw new RoomError('started');
    throw err;
  }
}

/**
 * Leaves a room. A leaving host hands the room to the longest-seated connected player, or
 * deletes it when nobody else is left.
 */
export async function leaveRoom(code: string, uid: string, players: Record<string, RoomPlayer>, hostId: string): Promise<void> {
  const me = players[uid];
  const others = Object.entries(players)
    .filter(([id, p]) => id !== uid && p.connected)
    .sort((a, b) => a[1].slot - b[1].slot);
  try {
    if (hostId === uid) {
      if (!others.length) {
        await remove(roomRef(code));
        return;
      }
      await set(roomRef(code, 'hostId'), others[0][0]);
    }
    const updates: Record<string, null> = { [`players/${uid}`]: null, [`inputs/${uid}`]: null };
    if (me) updates[`slots/${me.slot}`] = null;
    await update(roomRef(code), updates);
  } catch {
    // Leaving must never get stuck: presence marks us disconnected anyway.
  }
}

export async function updateMe(code: string, uid: string, patch: Partial<Pick<RoomPlayer, 'name' | 'character' | 'ready'>>) {
  try {
    await update(roomRef(code, `players/${uid}`), patch);
  } catch (e) {
    throw asRoomError(e);
  }
}

// ───────────────────────── Host operations ─────────────────────────

/** Seconds of countdown before a round starts. */
export const COUNTDOWN_MS = 4000;

/**
 * Starts a round (race `race` of a series, carrying the standings so far): drops players who have
 * gone, fixes the roster, and schedules the start on the server clock so every client begins at
 * the same moment.
 */
export async function startMatch(code: string, players: Record<string, RoomPlayer>, previousRound: number, race: number, standings?: Record<string, Standing>) {
  const roster: Record<string, RosterEntry> = {};
  const updates: Record<string, unknown> = {};
  for (const [id, p] of Object.entries(players)) {
    if (p.connected) roster[id] = { n: p.name, c: p.character, s: p.slot };
    else {
      updates[`players/${id}`] = null;
      updates[`slots/${p.slot}`] = null;
    }
  }
  const match: MatchSetup = {
    round: previousRound + 1,
    seed: Math.floor(Math.random() * 1e9),
    startAt: Math.round(serverNow() + COUNTDOWN_MS),
    roster,
    race,
  };
  if (standings) match.standings = standings;
  Object.assign(updates, { status: 'countdown', match, result: null, snap: null });
  try {
    await update(roomRef(code), updates);
  } catch (e) {
    throw asRoomError(e);
  }
}

export async function setStatus(code: string, status: RoomStatus) {
  await set(roomRef(code, 'status'), status);
}

/** Ends a round with the host simulation's verdict. */
export async function publishResult(code: string, result: MatchResult) {
  await update(roomRef(code), { result, status: 'results' });
}

/** A player takes over a room whose host has disconnected (allowed by the rules only then). */
export async function claimHost(code: string, uid: string, oldHost: string): Promise<boolean> {
  try {
    const res = await runTransaction(roomRef(code, 'hostId'), (cur) => (cur === oldHost ? uid : undefined), { applyLocally: false });
    return res.committed;
  } catch {
    return false;
  }
}

/** The host removes a player who disconnected (frees their seat). */
export async function removePlayer(code: string, uid: string, slot: number) {
  // (Their inputs node is theirs alone; it is ignored once they're off the roster.)
  await update(roomRef(code), { [`players/${uid}`]: null, [`slots/${slot}`]: null }).catch(() => {});
}
