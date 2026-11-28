import { CHARACTERS } from '../game/characters';
import { useGame } from '../game/state/gameStore';
import { useSettings } from '../game/state/settingsStore';
import { useStats } from '../game/state/statsStore';
import { Btn, formatDistance, formatTime } from './common';

export function MainMenu() {
  const { openSelect, openMultiplayer, setOverlay } = useGame();
  const stats = useStats((s) => s.stats);
  return (
    <div className="screen menu">
      <div className="menu-side">
        <div className="eyebrow">An endless run</div>
        <h1 className="logo">
          Jungle<span>Rumble</span>
        </h1>
        <p className="lede">Run, jump and keep moving through a jungle that never ends.</p>
        <nav className="menu-list">
          <Btn variant="primary" onClick={openSelect} autoFocus>
            Play
          </Btn>
          <Btn variant="ghost" onClick={openMultiplayer}>
            Play online
          </Btn>
          <Btn variant="link" onClick={() => setOverlay('howto')}>
            How to play
          </Btn>
          <Btn variant="link" onClick={() => setOverlay('settings')}>
            Settings
          </Btn>
          <Btn variant="link" onClick={() => setOverlay('stats')}>
            Records
          </Btn>
        </nav>
        {stats.totalRuns > 0 && (
          <div className="menu-stats">
            <div>
              <label>Best</label>
              <b>{formatDistance(stats.bestDistance)}</b>
            </div>
            <div>
              <label>Runs</label>
              <b>{stats.totalRuns}</b>
            </div>
          </div>
        )}
      </div>
      <footer className="menu-copyright">© {new Date().getFullYear()} BullShitStudios</footer>
    </div>
  );
}

/** Character select: the line-up stands behind these cards (same left-to-right order). */
export function CharacterSelect() {
  const { startRun, toMenu } = useGame();
  const character = useSettings((s) => s.character);
  const set = useSettings((s) => s.set);
  const chosen = CHARACTERS.find((c) => c.id === character) ?? CHARACTERS[0];
  return (
    <div className="screen select">
      <header className="select-head">
        <div className="eyebrow">Choose your runner</div>
        <h2>
          {chosen.name} <span>the {chosen.species.toLowerCase()}</span>
        </h2>
        <p>{chosen.tagline}. All runners move the same.</p>
      </header>
      <div className="select-spacer" />
      <div className="select-bar">
        <div className="char-cards">
          {CHARACTERS.map((c) => (
            <button
              key={c.id}
              className={`char-card ${c.id === character ? 'on' : ''}`}
              style={{ ['--accent' as string]: c.color }}
              onClick={() => set({ character: c.id })}
              aria-pressed={c.id === character}
            >
              <span className="species">{c.species}</span>
              <b>{c.name}</b>
            </button>
          ))}
        </div>
        <div className="btn-row">
          <Btn variant="ghost" onClick={toMenu}>
            Back
          </Btn>
          <Btn variant="primary" onClick={startRun} autoFocus>
            Start run
          </Btn>
        </div>
      </div>
    </div>
  );
}

export function PauseMenu() {
  const { resume, restart, toMenu, setOverlay } = useGame();
  return (
    <div className="screen dim">
      <div className="panel narrow">
        <div className="eyebrow">Paused</div>
        <div className="btn-col">
          <Btn variant="primary" onClick={resume} autoFocus>
            Resume
          </Btn>
          <Btn variant="ghost" onClick={restart}>
            Restart
          </Btn>
          <Btn variant="ghost" onClick={() => setOverlay('settings')}>
            Settings
          </Btn>
          <Btn variant="ghost" onClick={toMenu}>
            Main menu
          </Btn>
        </div>
      </div>
    </div>
  );
}

export function ResultScreen() {
  const { result, restart, toMenu } = useGame();
  const best = useStats((s) => s.stats.bestDistance);
  if (!result) return null;
  const { summary, flags } = result;
  return (
    <div className="screen dim">
      <div className="panel result">
        <div className="eyebrow">{flags.distance ? 'New personal best' : 'Run over'}</div>
        <div className="result-distance">{formatDistance(summary.distance)}</div>
        <div className="result-meta">
          <span>
            Time <b>{formatTime(summary.time)}</b>
          </span>
          <span>
            Best <b>{formatDistance(best)}</b>
          </span>
        </div>
        <div className="btn-row">
          <Btn variant="ghost" onClick={toMenu}>
            Main menu
          </Btn>
          <Btn variant="primary" onClick={restart} autoFocus>
            Run again
          </Btn>
        </div>
      </div>
    </div>
  );
}
