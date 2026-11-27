import { create } from 'zustand';
import { loadJSON, saveJSON } from './storage';

export interface PersonalStats {
  bestDistance: number;
  longestSurvival: number;
  totalRuns: number;
  totalDistance: number;
}

export interface RunSummary {
  time: number;
  distance: number;
}

export interface RecordFlags {
  distance: boolean;
}

const KEY = 'junglerumble.stats.v3';
const DEFAULTS: PersonalStats = {
  bestDistance: 0,
  longestSurvival: 0,
  totalRuns: 0,
  totalDistance: 0,
};

interface StatsStore {
  stats: PersonalStats;
  record: (run: RunSummary) => RecordFlags;
  reset: () => void;
}

export const useStats = create<StatsStore>((set, get) => ({
  stats: { ...DEFAULTS, ...loadJSON(KEY, DEFAULTS) },
  record: (run) => {
    const prev = get().stats;
    const flags: RecordFlags = { distance: run.distance > prev.bestDistance };
    const next: PersonalStats = {
      bestDistance: Math.max(prev.bestDistance, run.distance),
      longestSurvival: Math.max(prev.longestSurvival, run.time),
      totalRuns: prev.totalRuns + 1,
      totalDistance: prev.totalDistance + run.distance,
    };
    saveJSON(KEY, next);
    set({ stats: next });
    return flags;
  },
  reset: () => {
    saveJSON(KEY, DEFAULTS);
    set({ stats: DEFAULTS });
  },
}));
