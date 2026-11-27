import { create } from 'zustand';
import type { RecordFlags, RunSummary } from './statsStore';

export type Phase = 'menu' | 'select' | 'playing' | 'paused' | 'gameover' | 'victory' | 'multiplayer';

/** A single-player run is on screen (HUD, pause, results). */
export const isSoloRun = (phase: Phase) => phase === 'playing' || phase === 'paused' || phase === 'gameover' || phase === 'victory';

/** Opened from an invite link (?room=CODE): start in the online mode. */
const invited = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('room');
export type Overlay = 'none' | 'settings' | 'howto' | 'stats';

export interface HudState {
  time: number;
  distance: number;
  chaseGap: number | null;
  sectionIndex: number;
}

export interface RunResult {
  summary: RunSummary;
  flags: RecordFlags;
}

export interface Banner {
  id: number;
  title: string;
  subtitle: string;
  /** Colour of the zone's biome, for the banner's accent. */
  accent?: string;
}

const EMPTY_HUD: HudState = {
  time: 0,
  distance: 0,
  chaseGap: null,
  sectionIndex: 0,
};

interface GameStore {
  phase: Phase;
  overlay: Overlay;
  runId: number;
  hud: HudState;
  result: RunResult | null;
  banner: Banner | null;
  /** Bumped on damage-like events so the UI can flash the screen. */
  flash: { id: number; kind: 'hurt' } | null;

  openSelect: () => void;
  openMultiplayer: () => void;
  startRun: () => void;
  restart: () => void;
  pause: () => void;
  resume: () => void;
  toMenu: () => void;
  finishRun: (phase: 'gameover' | 'victory', result: RunResult) => void;
  setOverlay: (overlay: Overlay) => void;
  setHud: (hud: HudState) => void;
  showBanner: (title: string, subtitle: string, accent?: string) => void;
  triggerFlash: (kind: 'hurt') => void;
}

let bannerId = 0;
let flashId = 0;

export const useGame = create<GameStore>((set, get) => ({
  phase: invited ? 'multiplayer' : 'menu',
  overlay: 'none',
  runId: 0,
  hud: EMPTY_HUD,
  result: null,
  banner: null,
  flash: null,

  openSelect: () => set({ phase: 'select', overlay: 'none' }),
  openMultiplayer: () => set({ phase: 'multiplayer', overlay: 'none', banner: null, hud: EMPTY_HUD }),
  startRun: () => set((s) => ({ phase: 'playing', overlay: 'none', runId: s.runId + 1, hud: EMPTY_HUD, result: null, banner: null })),
  restart: () => get().startRun(),
  pause: () => {
    if (get().phase === 'playing') set({ phase: 'paused', overlay: 'none' });
  },
  resume: () => {
    if (get().phase === 'paused') set({ phase: 'playing', overlay: 'none' });
  },
  toMenu: () => set({ phase: 'menu', overlay: 'none', result: null, banner: null }),
  finishRun: (phase, result) => set({ phase, result, overlay: 'none' }),
  setOverlay: (overlay) => set({ overlay }),
  setHud: (hud) => set({ hud }),
  showBanner: (title, subtitle, accent) => set({ banner: { id: ++bannerId, title, subtitle, accent } }),
  triggerFlash: (kind) => set({ flash: { id: ++flashId, kind } }),
}));
