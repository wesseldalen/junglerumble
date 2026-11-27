import { characterById, isCharacterId } from '../../game/characters';
import { backToLobby, leave, start } from '../../net/session';
import { isHost, useMp } from '../../net/store';
import { Btn, formatDistance, formatTime } from '../common';

const CAUSES: Record<string, string> = {
  water: 'fell in',
  bramble: 'caught by the bramble',
  disconnect: 'disconnected',
};

/** The host's verdict, shown to everyone. */
export function Results() {
  const s = useMp();
  const result = s.result;
  const roster = s.match?.roster ?? {};
  if (!result || result.round !== s.match?.round) return null;
  const host = isHost(s);
  const rows = Object.entries(result.ranking).sort((a, b) => a[1].place - b[1].place);
  const winner = result.winner ? roster[result.winner] : null;
  const title = !result.winner ? 'Run over' : result.winner === s.uid ? 'You win!' : `${winner?.n ?? 'Someone'} wins!`;

  return (
    <div className="screen dim mp">
      <div className="panel mp-results">
        <div className="eyebrow">Round {result.round} results</div>
        <h2 className="mp-title">{title}</h2>
        <ol className="mp-ranking">
          {rows.map(([id, r]) => {
            const e = roster[id];
            const c = characterById(e && isCharacterId(e.c) ? e.c : 'rat');
            return (
              <li key={id} className={`${id === result.winner ? 'winner' : ''} ${id === s.uid ? 'me' : ''}`} style={{ ['--accent' as string]: c.color }}>
                <span className="place">{r.place}</span>
                <i className="swatch" />
                <span className="name">
                  {e?.n ?? 'Runner'}
                  {id === s.uid && <em> (you)</em>}
                </span>
                <span className="detail">
                  {formatDistance(r.distance)} · {id === result.winner ? 'last one standing' : r.cause ? (CAUSES[r.cause] ?? `hit by ${r.cause}`) : formatTime(r.time)}
                </span>
              </li>
            );
          })}
        </ol>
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
                Play again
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
