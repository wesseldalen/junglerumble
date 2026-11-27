import { useSettings, type Settings } from '../game/state/settingsStore';
import { useStats } from '../game/state/statsStore';
import { Btn, formatDistance, formatTime } from './common';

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
        <div className="eyebrow">Settings</div>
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
            <small>Low draws fewer pixels (faster on older devices)</small>
          </span>
          <Toggle value={s.quality} options={[['high', 'High'], ['low', 'Low']]} onChange={(v) => set({ quality: v })} />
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
        <div className="btn-row">
          <Btn variant="primary" onClick={onClose}>
            Done
          </Btn>
        </div>
      </div>
    </div>
  );
}

export function HowToPlayPanel({ onClose }: { onClose: () => void }) {
  return (
    <div className="screen dim">
      <div className="panel" style={{ width: 'min(600px, 100%)' }}>
        <div className="eyebrow">How to play</div>
        <div className="howto-grid">
          <div className="keys">
            <kbd>A</kbd>
            <kbd>D</kbd>
            <kbd>←</kbd>
            <kbd>→</kbd>
          </div>
          <span>Run</span>
          <div className="keys">
            <kbd>Space</kbd>
            <kbd>W</kbd>
          </div>
          <span>Jump: hold for higher, tap for a short hop</span>
          <div className="keys">
            <kbd>Shift</kbd>
          </div>
          <span>Sprint for longer jumps</span>
          <div className="keys">
            <kbd>Esc</kbd>
          </div>
          <span>Pause</span>
        </div>
        <p>
          The jungle never ends: go as far as you can. Gaps, spikes and thorns end your run, and so does touching most creatures. Land on top of
          them to stomp them instead. Crumbling stones give way shortly after you step on them, and the <b>Bramble</b> keeps creeping in from behind.
        </p>
        <p className="muted">Gamepads and touch screens are supported.</p>
        <div className="btn-row">
          <Btn variant="primary" onClick={onClose}>
            Got it
          </Btn>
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
        <div className="eyebrow">Records</div>
        <div className="stats-grid">
          <div className="stat">
            <label>Best distance</label>
            <b>{formatDistance(stats.bestDistance)}</b>
          </div>
          <div className="stat">
            <label>Longest run</label>
            <b>{formatTime(stats.longestSurvival)}</b>
          </div>
          <div className="stat">
            <label>Runs</label>
            <b>{stats.totalRuns}</b>
          </div>
          <div className="stat">
            <label>Total distance</label>
            <b>{formatDistance(stats.totalDistance)}</b>
          </div>
        </div>
        <div className="btn-row">
          <Btn
            variant="ghost"
            onClick={() => {
              if (window.confirm('Reset all records?')) reset();
            }}
          >
            Reset
          </Btn>
          <Btn variant="primary" onClick={onClose}>
            Done
          </Btn>
        </div>
      </div>
    </div>
  );
}
