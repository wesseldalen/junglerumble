import { characterById, isCharacterId } from '../../game/characters';
import { WORLDS, worldForRace } from '../../game/level/worlds';
import { SERIES_RACES, pointsFor, sortStandings } from '../../net/series';
import { backToLobby, leave, start } from '../../net/session';
import { isHost, useMp } from '../../net/store';
import type { Standing } from '../../net/types';
import { Btn, formatDistance, formatTime } from '../common';

const CAUSES: Record<string, string> = {
  water: 'fell in',
  bramble: 'caught by the bramble',
  disconnect: 'disconnected',
};

const colorOf = (c: string | undefined) => characterById(c && isCharacterId(c) ? c : 'rat').color;

/** The host's verdict, shown to everyone: the race, the series so far, and the podium at the end. */
export function Results() {
  const s = useMp();
  const result = s.result;
  const roster = s.match?.roster ?? {};
  if (!result || result.round !== s.match?.round) return null;
  const host = isHost(s);
  const race = result.race ?? 1;
  const final = race >= SERIES_RACES;
  const rows = Object.entries(result.ranking).sort((a, b) => a[1].place - b[1].place);
  const standings = sortStandings(result.standings);
  const winner = result.winner ? roster[result.winner] : null;
  const title = !result.winner ? 'Run over' : result.winner === s.uid ? 'You win!' : `${winner?.n ?? 'Someone'} wins!`;
  const champion = standings[0];

  return (
    <div className="screen dim mp">
      <div className="panel mp-results">
        {final ? (
          <>
            <div className="eyebrow">Series final standings</div>
            <h2 className="mp-title">{champion ? (champion[0] === s.uid ? 'You are the champion!' : `${champion[1].n} is the champion!`) : 'Series over'}</h2>
            <Podium top={standings.slice(0, 3)} uid={s.uid} />
          </>
        ) : (
          <>
            <div className="eyebrow">
              Race {race} of {SERIES_RACES} · {WORLDS[worldForRace(race)].name}
            </div>
            <h2 className="mp-title">{title}</h2>
            <ol className="mp-ranking">
              {rows.map(([id, r]) => {
                const e = roster[id];
                return (
                  <li key={id} className={`${id === result.winner ? 'winner' : ''} ${id === s.uid ? 'me' : ''}`} style={{ ['--accent' as string]: colorOf(e?.c) }}>
                    <span className="place">{r.place}</span>
                    <i className="swatch" />
                    <span className="name">
                      {e?.n ?? 'Runner'}
                      {id === s.uid && <em> (you)</em>}
                    </span>
                    <span className="pts">+{pointsFor(r.place)}</span>
                    <span className="detail">
                      {formatDistance(r.distance)} · {id === result.winner ? 'last one standing' : r.cause ? (CAUSES[r.cause] ?? `hit by ${r.cause}`) : formatTime(r.time)}
                    </span>
                  </li>
                );
              })}
            </ol>
          </>
        )}

        <div className="mp-standings">
          <div className="mp-standings-head">{final ? 'Overall' : `Series after ${race} of ${SERIES_RACES}`}</div>
          {standings.map(([id, st], i) => (
            <div key={id} className={`mp-standing ${id === s.uid ? 'me' : ''}`} style={{ ['--accent' as string]: colorOf(st.c) }}>
              <span className="place">{i + 1}</span>
              <i className="swatch" />
              <span className="name">
                {st.n}
                {id === s.uid && <em> (you)</em>}
              </span>
              <span className="wins">{st.wins ? `${st.wins} win${st.wins > 1 ? 's' : ''}` : ''}</span>
              <b>{st.pts} pts</b>
            </div>
          ))}
        </div>

        <div className="btn-row">
          <Btn variant="link" onClick={() => void leave()}>
            Leave
          </Btn>
          {host ? (
            <>
              <Btn variant="ghost" onClick={() => void backToLobby()}>
                Back to lobby
              </Btn>
              <Btn variant="primary" onClick={() => void start()} autoFocus>
                {final ? 'New series' : `Next: ${WORLDS[worldForRace(race + 1)].name} (${race + 1}/${SERIES_RACES})`}
              </Btn>
            </>
          ) : (
            <span className="muted">Waiting for the host…</span>
          )}
        </div>
      </div>
    </div>
  );
}

const STEPS = [
  { place: 2, medal: 'silver' },
  { place: 1, medal: 'gold' },
  { place: 3, medal: 'bronze' },
] as const;

/** The top three on a 2-1-3 podium. */
function Podium({ top, uid }: { top: [string, Standing][]; uid: string | null }) {
  return (
    <div className="mp-podium" role="list" aria-label="Podium">
      {STEPS.map(({ place, medal }) => {
        const entry = top[place - 1];
        if (!entry) return <div key={place} className={`mp-step p${place} empty`} aria-hidden />;
        const [id, st] = entry;
        return (
          <div key={place} role="listitem" className={`mp-step p${place} ${medal} ${id === uid ? 'me' : ''}`} style={{ ['--accent' as string]: colorOf(st.c), animationDelay: `${(3 - place) * 0.35}s` }}>
            <div className="mp-step-who">
              <i className="mp-step-animal" />
              <span className="name">{st.n}</span>
              <span className="pts">{st.pts} pts</span>
            </div>
            <div className="mp-step-block">
              <span className="medal">{place}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
