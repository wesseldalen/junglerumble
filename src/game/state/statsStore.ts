import { create } from 'zustand';
import { loadJSON, saveJSON } from './storage';

export interface PersonalStats {
  longestSurvival: number;
  fastestFinish: number | null;
  totalRuns: number;
  wins: number;
}

export interface RunSummary {
  time: number;
  won: boolean;
}

export interface RecordFlags {
  survival: boolean;
  finish: boolean;
}

const KEY = 'junglerumble.stats.v2';
const DEFAULTS: PersonalStats = {
  longestSurvival: 0,
  fastestFinish: null,
  totalRuns: 0,
  wins: 0,
};

interface StatsStore {
  stats: PersonalStats;
  record: (run: RunSummary) => RecordFlags;
  reset: () => void;
}

export const useStats = create<StatsStore>((set, get) => ({
  stats: loadJSON(KEY, DEFAULTS),
  record: (run) => {
    const prev = get().stats;
    const flags: RecordFlags = {
      survival: !run.won && run.time > prev.longestSurvival,
      finish: run.won && (prev.fastestFinish === null || run.time < prev.fastestFinish),
    };
    const next: PersonalStats = {
      longestSurvival: run.won ? prev.longestSurvival : Math.max(prev.longestSurvival, run.time),
      fastestFinish: flags.finish ? run.time : prev.fastestFinish,
      totalRuns: prev.totalRuns + 1,
      wins: prev.wins + (run.won ? 1 : 0),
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
