import { useSettings, type Settings } from '../game/state/settingsStore';
import { useStats } from '../game/state/statsStore';
import { Btn, formatTime } from './common';

function Slider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <input
      type="range"
      min={0}
      max={1}
      step={0.05}
      value={value}
      style={{ ['--val' as string]: `${value * 100}%` }}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

function Toggle<T extends string | boolean>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="toggle">
      {options.map(([v, label]) => (
        <button key={String(v)} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function SettingsPanel({ onClose, inGame }: { onClose: () => void; inGame: boolean }) {
  const s = useSettings();
  const set = (patch: Partial<Settings>) => s.set(patch);
  return (
    <div className="screen dim">
      <div className="panel">
        <h2>Settings</h2>
        <div className="setting">
          <span>Music volume</span>
          <Slider value={s.musicVolume} onChange={(v) => set({ musicVolume: v })} />
        </div>
        <div className="setting">
          <span>Sound effects</span>
          <Slider value={s.sfxVolume} onChange={(v) => set({ sfxVolume: v })} />
        </div>
        <div className="setting">
          <span>Mute all audio</span>
          <Toggle value={s.muted} options={[[false, 'Sound on'], [true, 'Muted']]} onChange={(v) => set({ muted: v })} />
        </div>
        <div className="setting">
          <span>
            Graphics
            <small>Low turns off shadows, bloom and thins out scenery</small>
          </span>
          <Toggle value={s.quality} options={[['high', 'High'], ['low', 'Low']]} onChange={(v) => set({ quality: v })} />
        </div>
        <div className="setting">
          <span>
            Retro pixels
            <small>Chunky pixel-art rendering (also faster)</small>
          </span>
          <Toggle value={s.retroPixels} options={[[true, 'On'], [false, 'Off']]} onChange={(v) => set({ retroPixels: v })} />
        </div>
        <div className="setting">
          <span>
            Creeping Bramble
            <small>{inGame ? 'Applies from the next run' : 'A thorny wall that chases you'}</small>
          </span>
          <Toggle value={s.bramble} options={[[true, 'On'], [false, 'Off']]} onChange={(v) => set({ bramble: v })} />
        </div>
        <div className="setting">
          <span>Screen shake</span>
          <Toggle value={s.screenShake} options={[[true, 'On'], [false, 'Off']]} onChange={(v) => set({ screenShake: v })} />
        </div>
        <div className="setting">
          <span>Touch controls</span>
          <Toggle value={s.showTouchControls} options={[['auto', 'Auto'], ['on', 'On'], ['off', 'Off']]} onChange={(v) => set({ showTouchControls: v })} />
        </div>
        <div className="btn-row" style={{ marginTop: 22 }}>
          <Btn onClick={onClose}>Back</Btn>
        </div>
      </div>
    </div>
  );
}

export function HowToPlayPanel({ onClose }: { onClose: () => void }) {
  return (
    <div className="screen dim">
      <div className="panel" style={{ width: 'min(640px, 100%)' }}>
        <h2>How to Play</h2>
        <div className="howto-grid">
          <div className="keys">
            <kbd>A</kbd>
            <kbd>D</kbd>
            <kbd>←</kbd>
            <kbd>→</kbd>
          </div>
          <span>Run left and right</span>
          <div className="keys">
            <kbd>Space</kbd>
            <kbd>W</kbd>
          </div>
          <span>Jump. Hold for higher jumps, tap for short hops</span>
          <div className="keys">
            <kbd>Shift</kbd>
          </div>
          <span>Sprint: longer jumps across wide gaps</span>
          <div className="keys">
            <kbd>Esc</kbd>
            <kbd>P</kbd>
          </div>
          <span>Pause</span>
        </div>
        <p style={{ marginTop: 14 }}>
          Pick a runner and guide them through five jungle sections to the <b>Canopy Shrine</b> and survive as long as you can. You have one life:
          the swamp, thorns, traps and most creatures are deadly, and the <b>Creeping Bramble</b> keeps closing in from behind.
        </p>
        <p>
          Stomp <b>Snapbugs</b>, <b>Buzzwings</b>, <b>Hoppers</b> and resting <b>Sporecaps</b> from above. <b>Rollypods</b> and <b>Snapjaws</b> can’t be stomped,
          so avoid them. Bounce on mushrooms; hold jump while landing to bounce extra high.
        </p>
        <p style={{ opacity: 0.8, fontSize: 14 }}>Touch screens: on-screen buttons. Gamepads are supported too.</p>
        <p style={{ opacity: 0.8, fontSize: 14 }}>
          Anything glowing <b style={{ color: '#a24de0' }}>purple</b> is poisonous.
        </p>
        <div className="btn-row" style={{ marginTop: 22 }}>
          <Btn onClick={onClose}>Got it!</Btn>
        </div>
      </div>
    </div>
  );
}

export function StatsPanel({ onClose }: { onClose: () => void }) {
  const { stats, reset } = useStats();
  return (
    <div className="screen dim">
      <div className="panel">
        <h2 className="gold">Personal Records</h2>
        <div className="stats-grid">
          <div className="stat">
            <label>Longest survival</label>
            <b>{formatTime(stats.longestSurvival)}</b>
          </div>
          <div className="stat">
            <label>Fastest finish</label>
            <b>{stats.fastestFinish === null ? '—' : formatTime(stats.fastestFinish)}</b>
          </div>
          <div className="stat">
            <label>Runs</label>
            <b>{stats.totalRuns}</b>
          </div>
          <div className="stat">
            <label>Wins</label>
            <b>{stats.wins}</b>
          </div>
        </div>
        <div className="btn-row">
          <Btn onClick={onClose}>Back</Btn>
          <Btn
            variant="small"
            onClick={() => {
              if (window.confirm('Reset all personal records?')) reset();
            }}
          >
            Reset
          </Btn>
        </div>
      </div>
    </div>
  );
}
