import { CHARACTERS, characterById, isCharacterId, type CharacterId } from '../../game/characters';
import { dismissNotice } from '../../net/session';
import { useMp } from '../../net/store';

/** Compact animal picker used on the online home screen and in the lobby. */
export function CharacterPicker({ value, onChange, disabled = false }: { value: CharacterId; onChange: (id: CharacterId) => void; disabled?: boolean }) {
  return (
    <div className="mp-chars" role="radiogroup" aria-label="Choose your animal">
      {CHARACTERS.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={c.id === value}
          disabled={disabled}
          className={`mp-char ${c.id === value ? 'on' : ''}`}
          style={{ ['--accent' as string]: c.color }}
          onClick={() => onChange(c.id)}
        >
          <i className="swatch" />
          {c.species}
        </button>
      ))}
    </div>
  );
}

export function AnimalBadge({ id }: { id: string }) {
  const c = characterById(isCharacterId(id) ? id : 'rat');
  return (
    <span className="mp-animal" style={{ ['--accent' as string]: c.color }}>
      <i className="swatch" />
      {c.species}
    </span>
  );
}

/** Online / reconnecting indicator. */
export function ConnectionBadge() {
  const connection = useMp((s) => s.connection);
  const label = connection === 'online' ? 'Connected' : connection === 'offline' ? 'Reconnecting…' : 'Connecting…';
  return (
    <span className={`mp-conn ${connection}`} role="status">
      <i />
      {label}
    </span>
  );
}

/** A passing message (the host left, etc.). */
export function Notice() {
  const notice = useMp((s) => s.notice);
  if (!notice) return null;
  return (
    <div className="mp-notice" role="alert">
      <span>{notice}</span>
      <button className="btn small" onClick={dismissNotice}>
        OK
      </button>
    </div>
  );
}

export function ErrorLine() {
  const error = useMp((s) => s.error);
  if (!error) return null;
  return (
    <p className="mp-error" role="alert">
      {error}
    </p>
  );
}
