import { useEffect, useState } from 'react';
import { characterById, isCharacterId } from '../../game/characters';
import { useGame } from '../../game/state/gameStore';
import { leave } from '../../net/session';
import { WORLDS, worldForRace } from '../../game/level/worlds';
import { SERIES_RACES } from '../../net/series';
import { useMp } from '../../net/store';
import { formatDistance, formatTime } from '../common';
import { ConnectionBadge } from './parts';

interface RunnerRow {
  id: string;
  name: string;
  color: string;
  alive: boolean;
  distance: number;
}

/** Polls the running session (it lives outside React) a few times a second for the HUD. */
function useRoundView() {
  const session = useMp((s) => s.session);
  const [view, setView] = useState<{ countdown: number; rows: RunnerRow[]; spectating: string | null }>({ countdown: 0, rows: [], spectating: null });
  useEffect(() => {
    if (!session) return;
    const update = () => {
      const rows = session.roster.map(([id, e]) => {
        const p = session.sim.getPlayer(id);
        const c = characterById(isCharacterId(e.c) ? e.c : 'rat');
        return { id, name: e.n, color: c.color, alive: !!p?.isAlive, distance: p ? Math.max(0, Math.floor(p.stats.maxX - p.stats.startX)) : 0 };
      });
      const me = session.sim.getPlayer(session.uid);
      let spectating: string | null = null;
      if (me && !me.isAlive) {
        const lead = rows.filter((r) => r.alive).sort((a, b) => b.distance - a.distance)[0];
        spectating = lead?.name ?? null;
      }
      setView({ countdown: session.countdown, rows, spectating });
    };
    update();
    const t = window.setInterval(update, 100);
    return () => window.clearInterval(t);
  }, [session]);
  return view;
}

/** In-round HUD: your distance and time, who's still running, the countdown and spectating. */
export function MatchHud() {
  const hud = useGame((s) => s.hud);
  const { countdown, rows, spectating } = useRoundView();
  const race = useMp((s) => s.match?.race ?? 1);
  const alive = rows.filter((r) => r.alive).length;
  const danger = hud.chaseGap === null ? 0 : Math.max(0, Math.min(1, 1 - (hud.chaseGap - 3) / 10));
  const count = Math.ceil(countdown);
  const showGo = countdown <= 0 && countdown > -0.9;

  return (
    <div className="hud mp-hud">
      <div className="danger-edge" style={{ opacity: spectating === null ? danger : 0 }} />
      <div className="hud-top">
        <div className="hud-score">
          <b>{formatDistance(hud.distance)}</b>
          <span>{formatTime(hud.time)}</span>
          <span className="mp-race">
            Race {race}/{SERIES_RACES} · {WORLDS[worldForRace(race)].name}
          </span>
        </div>
        <div className="mp-hud-side">
          <ConnectionBadge />
          <div className="mp-runners">
            <div className="mp-runners-head">
              {alive}/{rows.length} running
            </div>
            {rows.map((r) => (
              <div key={r.id} className={`mp-runner ${r.alive ? '' : 'out'}`} style={{ ['--accent' as string]: r.color }}>
                <i className="swatch" />
                <span>{r.name}</span>
                <b>{formatDistance(r.distance)}</b>
              </div>
            ))}
          </div>
          <button className="btn small mp-quit" onClick={() => void leave()}>
            Leave
          </button>
        </div>
      </div>
      {count > 0 && (
        <div className="mp-countdown" key={count}>
          {count}
        </div>
      )}
      {showGo && <div className="mp-countdown go">GO!</div>}
      {spectating && <div className="mp-spectate">You're out · watching {spectating}</div>}
    </div>
  );
}
