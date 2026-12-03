import { describe, expect, it } from 'vitest';
import { addRace, pointsFor, sortStandings } from '../series';
import type { RankingEntry, RosterEntry } from '../types';

const roster: Record<string, RosterEntry> = {
  a: { n: 'Ann', c: 'rat', s: 0 },
  b: { n: 'Bo', c: 'dog', s: 1 },
  c: { n: 'Cy', c: 'otter', s: 2 },
};
const race = (places: Record<string, number>, dist = 10): Record<string, RankingEntry> =>
  Object.fromEntries(Object.entries(places).map(([id, place]) => [id, { place, distance: dist, time: 1, cause: null }]));

describe('series standings', () => {
  it('adds points by place across races', () => {
    let st = addRace(undefined, race({ a: 1, b: 2, c: 3 }), roster);
    st = addRace(st, race({ b: 1, a: 2, c: 3 }), roster);
    st = addRace(st, race({ b: 1, c: 2, a: 3 }), roster);
    expect(st.a.pts).toBe(pointsFor(1) + pointsFor(2) + pointsFor(3));
    expect(st.b.wins).toBe(2);
    expect(sortStandings(st).map(([id]) => id)).toEqual(['b', 'a', 'c']);
  });

  it('breaks ties on wins, then distance', () => {
    const st = {
      a: { n: 'Ann', c: 'rat' as const, pts: 20, wins: 1, dist: 500 },
      b: { n: 'Bo', c: 'dog' as const, pts: 20, wins: 2, dist: 100 },
      c: { n: 'Cy', c: 'otter' as const, pts: 20, wins: 1, dist: 900 },
    };
    expect(sortStandings(st).map(([id]) => id)).toEqual(['b', 'c', 'a']);
  });

  it('keeps runners who left the series', () => {
    let st = addRace(undefined, race({ a: 1, b: 2, c: 3 }), roster);
    const { c: _gone, ...rest } = roster;
    st = addRace(st, race({ a: 1, b: 2 }), rest);
    expect(st.c).toMatchObject({ n: 'Cy', pts: pointsFor(3) });
  });
});
