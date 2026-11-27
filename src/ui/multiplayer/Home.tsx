import { useState } from 'react';
import { useGame } from '../../game/state/gameStore';
import { multiplayerAvailable, usingEmulators } from '../../net/firebase';
import { normalizeRoomCode } from '../../net/roomCode';
import { clearError, openRoom, updateProfile } from '../../net/session';
import { useMp } from '../../net/store';
import { Btn } from '../common';
import { CharacterPicker, ErrorLine } from './parts';

/** Online home: your name and animal, then create a lobby or join one by code or link. */
export function Home() {
  const profile = useMp((s) => s.profile);
  const toMenu = useGame((s) => s.toMenu);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const join = () => {
    const c = normalizeRoomCode(code);
    if (!c) {
      setCodeError('Room codes are 5 letters and numbers, like K7QPX.');
      return;
    }
    setCodeError(null);
    void openRoom('join', c);
  };

  return (
    <div className="screen mp">
      <div className="panel mp-home">
        <div className="eyebrow">Play online</div>
        <h2 className="mp-title">Race your friends</h2>
        <p>Up to 8 runners in the same jungle. Last one standing wins.</p>

        <label className="mp-field">
          <span>Your name</span>
          <input
            value={profile.name}
            maxLength={16}
            onChange={(e) => updateProfile({ name: e.target.value })}
            onBlur={(e) => !e.target.value.trim() && updateProfile({ name: 'Runner' })}
            spellCheck={false}
          />
        </label>
        <div className="mp-field">
          <span>Your animal</span>
          <CharacterPicker value={profile.character} onChange={(character) => updateProfile({ character })} />
        </div>

        {!multiplayerAvailable && <p className="mp-error">Online play isn't configured in this build (see README: Multiplayer).</p>}
        <ErrorLine />

        <div className="mp-actions">
          <Btn
            variant="primary"
            disabled={!multiplayerAvailable || !profile.name.trim()}
            onClick={() => {
              clearError();
              void openRoom('create');
            }}
          >
            Create lobby
          </Btn>
          <div className="mp-join">
            <input
              aria-label="Room code"
              placeholder="ROOM CODE"
              value={code}
              maxLength={64}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => e.key === 'Enter' && join()}
              spellCheck={false}
              autoCapitalize="characters"
            />
            <Btn variant="ghost" disabled={!multiplayerAvailable || !profile.name.trim() || !code.trim()} onClick={join}>
              Join
            </Btn>
          </div>
          {codeError && <p className="mp-error">{codeError}</p>}
        </div>

        <div className="btn-row mp-back">
          <Btn variant="link" onClick={toMenu}>
            Back to menu
          </Btn>
          {usingEmulators && <span className="muted">Local test servers</span>}
        </div>
      </div>
    </div>
  );
}

export function Connecting() {
  const text = useMp((s) => s.busyText);
  return (
    <div className="screen mp dim">
      <div className="panel narrow mp-connecting">
        <div className="spinner" />
        <p>{text || 'Connecting…'}</p>
      </div>
    </div>
  );
}
