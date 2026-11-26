import { createJungleLevel } from './jungleLevel';
import type { LevelDef } from './types';

/** The level used by the game. Created once; level data is immutable. */
export const JUNGLE_LEVEL = createJungleLevel();

/** Safe spawn points at the start of each section (used by `?section=N` for practice/testing). */
const SECTION_SPAWNS = [
  { x: 0, y: 1.2 },
  { x: 108, y: 7.6 },
  { x: 198, y: 3.6 },
  { x: 308, y: 6.2 },
  { x: 414, y: 5.2 },
];

export function levelForUrl(level: LevelDef = JUNGLE_LEVEL): LevelDef {
  if (typeof window === 'undefined') return level;
  const n = Number(new URLSearchParams(window.location.search).get('section'));
  if (!Number.isInteger(n) || n < 2 || n > SECTION_SPAWNS.length) return level;
  return { ...level, start: SECTION_SPAWNS[n - 1] };
}
