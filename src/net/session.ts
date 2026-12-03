import { onValue, ref } from 'firebase/database';
import { ensureSignedIn } from './auth';
import { startServerClock } from './clock';
import { firebase, multiplayerAvailable } from './firebase';
import { attachPresence } from './presence';
import { claimHost, createRoom, joinRoom, leaveRoom, setStatus, startMatch, updateMe } from './rooms';
import { SERIES_RACES } from './series';
import { isHost, useMp, type Profile } from './store';
import { ROOM_ERROR_TEXT, RoomError, type MatchResult, type MatchSetup, type RoomPlayer, type RoomStatus } from './types';

/**
 * The room you're in: focused listeners on the room's slow nodes (never the whole database, and
 * never the high-frequency snap/inputs nodes), presence, and host hand-over when the host drops.
 * UI components call the exported actions; they never talk to Firebase directly.
 */

/** How long a host may be gone before another player takes over. */
const HOST_GRACE_MS = 4000;

interface Active {
  code: string;
  uid: string;
  offs: (() => void)[];
  hostGoneSince: number | null;
}

let active: Active | null = null;
const set = useMp.setState;
const state = useMp.getState;

function roomPath(code: string, path: string) {
  return ref(firebase().db, `rooms/${code}/${path}`);
}

function setUrlRoom(code: string | null) {
  const url = new URL(window.location.href);
  if (code) url.searchParams.set('room', code);
  else url.searchParams.delete('room');
  window.history.replaceState(null, '', url);
}

function fail(e: unknown) {
  const text = e instanceof RoomError ? ROOM_ERROR_TEXT[e.code] : ROOM_ERROR_TEXT.network;
  set({ view: 'home', error: text, busyText: '' });
}

/** Opens (creates or joins) a room and starts following it. */
export async function openRoom(kind: 'create' | 'join', code?: string) {
  if (active) return;
  if (!multiplayerAvailable) {
    set({ error: ROOM_ERROR_TEXT.unavailable });
    return;
  }
  set({ view: 'connecting', busyText: kind === 'create' ? 'Creating room…' : 'Joining room…', error: null, notice: null });
  try {
    startServerClock();
    const uid = await withTimeout(ensureSignedIn(), 12000);
    const profile = state().profile;
    const roomCode = kind === 'create' ? await withTimeout(createRoom(profile), 12000) : (await withTimeout(joinRoom(code!, profile), 12000), code!);
    follow(roomCode, uid);
  } catch (e) {
    fail(e);
  }
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new RoomError('network', 'timeout')), ms))]);
}

function follow(code: string, uid: string) {
  const a: Active = { code, uid, offs: [], hostGoneSince: null };
  active = a;
  set({ code, uid, view: 'room', busyText: '', hostId: null, status: null, players: {}, match: null, result: null });
  setUrlRoom(code);

  let loaded = { header: false, players: false };
  const onHeaderGone = () => {
    if (active !== a) return;
    stopFollowing();
    set({ view: 'home', error: 'That room has closed.' });
  };

  a.offs.push(
    onValue(roomPath(code, 'hostId'), (s) => {
      const hostId = s.val() as string | null;
      const prev = state().hostId;
      if (hostId === null) {
        if (loaded.header) onHeaderGone();
        return;
      }
      loaded.header = true;
      set({ hostId });
      // The host changed mid-round: the round ends (no host migration of a running match).
      const status = state().status;
      if (prev && prev !== hostId && (status === 'countdown' || status === 'playing')) {
        set({ notice: 'The host left, so the match ended.' });
        if (hostId === uid) void setStatus(code, 'lobby').catch(() => {});
      }
    }, () => onHeaderGone()),
  );
  a.offs.push(
    onValue(roomPath(code, 'status'), (s) => {
      const status = s.val() as RoomStatus | null;
      const prev = state().status;
      set({ status });
      // Back in the lobby after a round: everyone readies up again.
      if (status === 'lobby' && prev && prev !== 'lobby' && state().players[uid]?.ready) void updateMe(code, uid, { ready: false }).catch(() => {});
    }),
  );
  a.offs.push(
    onValue(roomPath(code, 'players'), (s) => {
      const players = (s.val() as Record<string, RoomPlayer> | null) ?? {};
      if (loaded.players && !players[uid] && active === a) {
        stopFollowing();
        set({ view: 'home', error: 'You were removed from the room.' });
        return;
      }
      loaded.players = true;
      set({ players });
    }),
  );
  a.offs.push(onValue(roomPath(code, 'match'), (s) => set({ match: s.val() as MatchSetup | null })));
  a.offs.push(onValue(roomPath(code, 'result'), (s) => set({ result: s.val() as MatchResult | null })));
  a.offs.push(attachPresence(code, uid, (connection) => set({ connection })));

  // Host watch: if the host is gone for a while, the longest-seated connected player takes over.
  const timer = window.setInterval(() => void watchHost(a), 1000);
  a.offs.push(() => window.clearInterval(timer));
}

async function watchHost(a: Active) {
  const s = state();
  if (!s.hostId || s.hostId === a.uid) {
    a.hostGoneSince = null;
    return;
  }
  const host = s.players[s.hostId];
  const gone = !host || !host.connected;
  if (!gone) {
    a.hostGoneSince = null;
    return;
  }
  a.hostGoneSince ??= Date.now();
  const playing = s.status === 'countdown' || s.status === 'playing';
  if (playing && !s.notice) set({ notice: 'The host disconnected, so the match ended.' });
  if (Date.now() - a.hostGoneSince < HOST_GRACE_MS) return;
  const successor = Object.entries(s.players)
    .filter(([, p]) => p.connected)
    .sort((x, y) => x[1].slot - y[1].slot)[0]?.[0];
  if (successor !== a.uid) return;
  const oldHost = s.hostId;
  if (await claimHost(a.code, a.uid, oldHost)) {
    a.hostGoneSince = null;
    if (playing) await setStatus(a.code, 'lobby').catch(() => {});
    else if (s.status === 'results') await setStatus(a.code, 'lobby').catch(() => {});
  }
}

function stopFollowing() {
  if (!active) return;
  active.offs.forEach((off) => off());
  active = null;
  setUrlRoom(null);
  set({ code: null, hostId: null, status: null, players: {}, match: null, result: null, connection: 'connecting', notice: null });
}

// ───────────────────────── Actions for the UI ─────────────────────────

export async function leave() {
  const s = state();
  const a = active;
  if (!a) {
    set({ view: 'home' });
    return;
  }
  stopFollowing();
  set({ view: 'home', error: null });
  await leaveRoom(a.code, a.uid, s.players, s.hostId ?? '');
}

export function updateProfile(p: Partial<Profile>) {
  state().setProfile(p);
  const a = active;
  if (a && (p.name !== undefined || p.character !== undefined)) void updateMe(a.code, a.uid, p).catch((e) => fail(e));
}

export function setReady(ready: boolean) {
  const a = active;
  if (a) void updateMe(a.code, a.uid, { ready }).catch(() => set({ error: ROOM_ERROR_TEXT.network }));
}

/** Everyone connected (other than the host) is ready. */
export function everyoneReady() {
  const s = state();
  return Object.entries(s.players).every(([id, p]) => !p.connected || p.ready || id === s.hostId);
}

/** Whether the race just finished leaves more races in its series. */
export function seriesContinues() {
  const s = state();
  return s.status === 'results' && !!s.result && s.result.round === s.match?.round && s.result.race < SERIES_RACES;
}

/** Starts the next race of the series, or race 1 of a new one (from the lobby or after the last). */
export async function start() {
  const s = state();
  const a = active;
  if (!a || !isHost(s)) return;
  const next = seriesContinues() && s.result ? { race: s.result.race + 1, standings: s.result.standings } : { race: 1, standings: undefined };
  try {
    await startMatch(a.code, s.players, s.match?.round ?? 0, next.race, next.standings);
  } catch (e) {
    fail(e);
  }
}

export async function backToLobby() {
  const a = active;
  if (a && isHost(state())) await setStatus(a.code, 'lobby').catch(() => {});
}

export function dismissNotice() {
  set({ notice: null });
}

export function clearError() {
  set({ error: null });
}

/** Room code from an invite link (?room=CODE), if the page was opened with one. */
export function roomFromUrl(): string | null {
  return new URL(window.location.href).searchParams.get('room');
}

export function currentRoom() {
  return active;
}
