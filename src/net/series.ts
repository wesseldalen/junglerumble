import type { RankingEntry, RosterEntry, Standing } from './types';

/**
 * A series: a set of races whose places earn points. The host carries the standings from race to
 * race (in each MatchSetup and MatchResult), so a new host after a hand-over still has them.
 */

/** Races in a series. */
export const SERIES_RACES = 5;

/** Points by finishing place (1st, 2nd, …); places past the table earn nothing. */
export const PLACE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

export const pointsFor = (place: number) => PLACE_POINTS[place - 1] ?? 0;

/** Standings after adding one race's ranking to the standings before it. */
export function addRace(before: Record<string, Standing> | undefined, ranking: Record<string, RankingEntry>, roster: Record<string, RosterEntry>) {
  const after: Record<string, Standing> = {};
  for (const [id, s] of Object.entries(before ?? {})) after[id] = { ...s };
  for (const [id, r] of Object.entries(ranking)) {
    const e = roster[id];
    const s = (after[id] ??= { n: e?.n ?? 'Runner', c: e?.c ?? 'rat', pts: 0, wins: 0, dist: 0 });
    if (e) {
      s.n = e.n;
      s.c = e.c;
    }
    s.pts += pointsFor(r.place);
    if (r.place === 1) s.wins++;
    s.dist += r.distance;
  }
  return after;
}

/** Standings best first: points, then race wins, then total distance. */
export function sortStandings(standings: Record<string, Standing> | undefined) {
  return Object.entries(standings ?? {}).sort((a, b) => b[1].pts - a[1].pts || b[1].wins - a[1].wins || b[1].dist - a[1].dist);
}
