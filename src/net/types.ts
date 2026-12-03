import type { CharacterId } from '../game/characters';

/**
 * Realtime Database layout (see database.rules.json):
 *
 *   rooms/{CODE}/
 *     hostId, status, createdAt, maxPlayers   room header (slow)
 *     slots/{0..7}: uid                        claimed seats (enforce the 8-player cap)
 *     players/{uid}: RoomPlayer                lobby data, each written only by its owner
 *     match: MatchSetup                        written by the host when a round starts
 *     snap: Snapshot                           host → everyone, ~12 Hz during a round
 *     result: MatchResult                      host's verdict when a round ends
 *     inputs/{uid}: InputMessage               each client → host, ~10-15 Hz while it changes
 *
 * Lobby listeners subscribe to the slow nodes only; the frequent snap/inputs traffic has its own
 * listeners that exist only while a round is running.
 */

export type RoomStatus = 'lobby' | 'countdown' | 'playing' | 'results';

export const MAX_PLAYERS = 8;

export interface RoomPlayer {
  name: string;
  character: CharacterId;
  ready: boolean;
  connected: boolean;
  slot: number;
  joinedAt: number;
}

export interface RosterEntry {
  /** Name, character, slot (fixed for the round). */
  n: string;
  c: CharacterId;
  s: number;
}

export interface MatchSetup {
  round: number;
  seed: number;
  /** Server time (ms) when the countdown ends and everyone starts running. */
  startAt: number;
  roster: Record<string, RosterEntry>;
  /** Race number within the series (1..SERIES_RACES). */
  race: number;
  /** Series standings before this race (absent for the first). */
  standings?: Record<string, Standing>;
}

/** One runner's series total. Name and animal are kept so runners who left still show. */
export interface Standing {
  n: string;
  c: CharacterId;
  /** Points. */
  pts: number;
  /** Races won. */
  wins: number;
  /** Total distance (m), the last tie-breaker. */
  dist: number;
}

export interface RankingEntry {
  place: number;
  distance: number;
  /** Seconds survived. */
  time: number;
  cause: string | null;
}

export interface MatchResult {
  round: number;
  /** Last runner standing (null when a solo round ends). */
  winner: string | null;
  ranking: Record<string, RankingEntry>;
  reason?: 'finished' | 'host-left';
  /** Race number within the series. */
  race: number;
  /** Series standings including this race. */
  standings: Record<string, Standing>;
}

export interface RoomHeader {
  hostId: string;
  status: RoomStatus;
  createdAt: number;
  maxPlayers: number;
}

/** One player in a snapshot: position, velocity and packed flags. */
export interface PlayerSnap {
  x: number;
  y: number;
  /** Velocity. */
  u: number;
  v: number;
  /** FLAG_* bits. */
  f: number;
  /** Animation index (see ANIMS). */
  a: number;
  /** Last input sequence number the host applied for this player. */
  q: number;
  /** Distance run. */
  m: number;
  /** Death cause, when eliminated. */
  d?: string;
}

export interface Snapshot {
  /** Round. */
  r: number;
  /** Server time when taken (ms). */
  k: number;
  /** Host simulation time (s). */
  t: number;
  /** Bramble position. */
  c: number;
  p: Record<string, PlayerSnap>;
  /** Collapsing platforms mid-cycle: platform id → world time (s) their collapse began. */
  w?: Record<string, number>;
}

export interface InputMessage {
  /** Round, so stale inputs from a previous round are ignored. */
  r: number;
  /** Sequence number. */
  s: number;
  /** Held buttons: INPUT_* bits. */
  b: number;
  /** Total jump presses this round (a press can never be lost between messages). */
  j: number;
}

export type RoomErrorCode = 'not-found' | 'full' | 'started' | 'network' | 'denied' | 'unavailable';

export class RoomError extends Error {
  readonly code: RoomErrorCode;
  constructor(code: RoomErrorCode, message?: string) {
    super(message ?? code);
    this.code = code;
  }
}

export const ROOM_ERROR_TEXT: Record<RoomErrorCode, string> = {
  'not-found': "That room doesn't exist. Check the code and try again.",
  full: 'That room is full (8 players max).',
  started: 'That match has already started. Wait for it to finish and try again.',
  network: "Couldn't reach the game servers. Check your connection and try again.",
  denied: "You couldn't join that room.",
  unavailable: "Online play isn't set up in this build.",
};
