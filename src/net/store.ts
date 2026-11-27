import { create } from 'zustand';
import { CHARACTERS, isCharacterId, type CharacterId } from '../game/characters';
import { loadJSON, saveJSON } from '../game/state/storage';
import type { MatchSession } from './match/MatchSession';
import type { ConnectionState } from './presence';
import type { MatchResult, MatchSetup, RoomPlayer, RoomStatus } from './types';

/** Everything the multiplayer UI shows, kept in sync by the RoomSession (session.ts). */

export interface Profile {
  name: string;
  character: CharacterId;
}

const PROFILE_KEY = 'junglerumble.mp-profile.v1';

const ADJECTIVES = ['Brave', 'Swift', 'Sneaky', 'Mighty', 'Lucky', 'Wild', 'Bouncy', 'Zippy', 'Fuzzy', 'Daring'];
function randomName() {
  const c = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
  return `${ADJECTIVES[Math.floor(Math.random() * ADJECTIVES.length)]} ${c.species}`.slice(0, 16);
}

const savedProfile = loadJSON<Profile>(PROFILE_KEY, { name: '', character: 'rat' });
if (!savedProfile.name) savedProfile.name = randomName();
if (!isCharacterId(savedProfile.character)) savedProfile.character = 'rat';

export type MpView = 'home' | 'connecting' | 'room';

export interface MpState {
  view: MpView;
  /** What the connecting screen says. */
  busyText: string;
  error: string | null;
  /** A passing message (e.g. "The host left"). */
  notice: string | null;
  profile: Profile;

  uid: string | null;
  code: string | null;
  connection: ConnectionState;
  hostId: string | null;
  status: RoomStatus | null;
  players: Record<string, RoomPlayer>;
  match: MatchSetup | null;
  result: MatchResult | null;
  /** The round being played or shown on this device. */
  session: MatchSession | null;

  setProfile: (p: Partial<Profile>) => void;
}

export const useMp = create<MpState>((set, get) => ({
  view: 'home',
  busyText: '',
  error: null,
  notice: null,
  profile: savedProfile,
  uid: null,
  code: null,
  connection: 'connecting',
  hostId: null,
  status: null,
  players: {},
  match: null,
  result: null,
  session: null,
  setProfile: (p) => {
    const profile = { ...get().profile, ...p };
    set({ profile });
    saveJSON(PROFILE_KEY, profile);
  },
}));

export const isHost = (s: MpState) => !!s.uid && s.uid === s.hostId;
