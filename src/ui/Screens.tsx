import { CHARACTERS } from '../game/characters';
import { useGame } from '../game/state/gameStore';
import { useSettings } from '../game/state/settingsStore';
import { useStats } from '../game/state/statsStore';
import { Btn, formatTime } from './common';

function Leafs() {
  return (
    <div className="leafs">
      {[-28, 0, 28].map((r, i) => (
        <svg key={i} viewBox="0 0 40 40" style={{ transform: `rotate(${r}deg)`, animationDelay: `${i * 0.4}s` }}>
          <path d="M20 38C8 28 6 14 20 2c14 12 12 26 0 36z" fill={i === 1 ? '#a6ec72' : '#6fd04a'} stroke="#2f7d33" strokeWidth="2.5" />
          <path d="M20 8v28" stroke="#2f7a22" strokeWidth="2" />
        </svg>
      ))}
    </div>
  );
}

function Title() {
  return (
    <div className="title">
      <Leafs />
      <h1>JungleRumble</h1>
      <div className="drips">
        {[6, 19, 34, 48, 63, 77, 90].map((left, i) => (
          <span key={left} style={{ left: `${left}%`, height: `${12 + ((i * 7) % 16)}px`, animationDelay: `${i * 0.37}s` }} />
        ))}
      </div>
      <div className="subtitle">SURVIVE THE JUNGLE</div>
    </div>
  );
}

export function MainMenu() {
  const { openSelect, setOverlay } = useGame();
  const stats = useStats((s) => s.stats);
  return (
    <div className="screen">
      <Title />
      <div className="btn-col">
        <Btn variant="primary" onClick={openSelect} delay={0.15} autoFocus>
          PLAY
        </Btn>
        <Btn onClick={() => setOverlay('howto')} delay={0.25}>
          HOW TO PLAY
        </Btn>
        <Btn onClick={() => setOverlay('settings')} delay={0.35}>
          SETTINGS
        </Btn>
        <Btn variant="small" onClick={() => setOverlay('stats')} delay={0.45}>
          RECORDS
        </Btn>
      </div>
      {stats.totalRuns > 0 && (
        <div className="menu-footer">
          <span>
            Longest survival <b>{formatTime(stats.longestSurvival)}</b>
          </span>
          {stats.wins > 0 && stats.fastestFinish !== null && (
            <span>
              Fastest finish <b>{formatTime(stats.fastestFinish)}</b>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** Character select: the 3D line-up stands behind these cards (same left-to-right order). */
export function CharacterSelect() {
  const { startRun, toMenu } = useGame();
  const character = useSettings((s) => s.character);
  const set = useSettings((s) => s.set);
  return (
    <div className="screen select">
      <h2 className="select-title">CHOOSE YOUR RUNNER</h2>
      <div className="select-spacer" />
      <div className="char-cards">
        {CHARACTERS.map((c, i) => (
          <button
            key={c.id}
            className={`char-card ${c.id === character ? 'on' : ''}`}
            style={{ ['--accent' as string]: c.color, animationDelay: `${0.05 * i}s` }}
            onClick={() => set({ character: c.id })}
            aria-pressed={c.id === character}
          >
            <b>{c.name}</b>
            <span className="species">{c.species}</span>
            <span className="tag">{c.tagline}</span>
          </button>
        ))}
      </div>
      <div className="btn-row">
        <Btn onClick={toMenu}>BACK</Btn>
        <Btn variant="primary" onClick={startRun} autoFocus>
          START
        </Btn>
      </div>
    </div>
  );
}

export function PauseMenu() {
  const { resume, restart, toMenu, setOverlay } = useGame();
  return (
    <div className="screen dim">
      <div className="panel" style={{ width: 'min(420px, 100%)' }}>
        <h2>Paused</h2>
        <div className="btn-col">
          <Btn variant="primary" onClick={resume} autoFocus>
            RESUME
          </Btn>
          <Btn onClick={restart}>RESTART</Btn>
          <Btn onClick={() => setOverlay('settings')}>SETTINGS</Btn>
          <Btn onClick={toMenu}>MAIN MENU</Btn>
        </div>
      </div>
    </div>
  );
}

export function ResultScreen({ won }: { won: boolean }) {
  const { result, restart, toMenu } = useGame();
  if (!result) return null;
  const { summary, flags } = result;
  const record = won ? flags.finish : flags.survival;
  return (
    <div className="screen dim">
      <div className="panel result">
        <h2 className={won ? 'gold' : 'danger'}>{won ? 'YOU SURVIVED!' : 'GAME OVER'}</h2>
        <div className="result-time">
          <label>{won ? 'Finished in' : 'You survived'}</label>
          <b>{formatTime(summary.time)}</b>
          {record && <span className="record">NEW RECORD</span>}
        </div>
        <div className="btn-row">
          <Btn variant="primary" onClick={restart} autoFocus>
            {won ? 'PLAY AGAIN' : 'RESTART'}
          </Btn>
          <Btn onClick={toMenu}>MAIN MENU</Btn>
        </div>
      </div>
    </div>
  );
}
