import { useState } from 'react';
import { characterById, isCharacterId } from '../../game/characters';
import { inviteLink } from '../../net/roomCode';
import { everyoneReady, leave, setReady, start, updateProfile } from '../../net/session';
import { isHost, useMp } from '../../net/store';
import { SERIES_RACES } from '../../net/series';
import { MAX_PLAYERS } from '../../net/types';
import { Btn } from '../common';
import { AnimalBadge, CharacterPicker, ConnectionBadge, ErrorLine } from './parts';

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** The lobby: room code and invite, the eight seats, your animal and the ready / start controls. */
export function Lobby() {
  const s = useMp();
  const host = isHost(s);
  const me = s.uid ? s.players[s.uid] : undefined;
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const [starting, setStarting] = useState(false);
  const flash = (what: 'code' | 'link') => {
    setCopied(what);
    window.setTimeout(() => setCopied(null), 1600);
  };
  const share = async () => {
    const url = inviteLink(s.code!);
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Jungle Rumble', text: `Join my Jungle Rumble lobby (${s.code})`, url });
        return;
      } catch {
        // Cancelled or unavailable: fall back to copying.
      }
    }
    if (await copy(url)) flash('link');
  };

  const seats = Array.from({ length: MAX_PLAYERS }, (_, slot) => Object.entries(s.players).find(([, p]) => p.slot === slot));
  const others = Object.entries(s.players).filter(([id, p]) => id !== s.hostId && p.connected);
  const allReady = everyoneReady();
  const waitingFor = others.filter(([, p]) => !p.ready).length;

  return (
    <div className="screen mp lobby">
      <div className="panel mp-lobby">
        <header className="mp-lobby-head">
          <div>
            <div className="eyebrow">Lobby</div>
            <div className="mp-code" aria-label={`Room code ${s.code}`}>
              {s.code}
            </div>
          </div>
          <ConnectionBadge />
        </header>
        <div className="mp-invite">
          <Btn variant="ghost" onClick={async () => (await copy(s.code!)) && flash('code')}>
            {copied === 'code' ? 'Copied!' : 'Copy code'}
          </Btn>
          <Btn variant="ghost" onClick={share}>
            {copied === 'link' ? 'Link copied!' : 'Share invite'}
          </Btn>
        </div>

        <ul className="mp-seats">
          {seats.map((seat, slot) => {
            if (!seat) return <li key={slot} className="mp-seat empty">Waiting for a runner…</li>;
            const [id, p] = seat;
            const c = characterById(isCharacterId(p.character) ? p.character : 'rat');
            return (
              <li key={id} className={`mp-seat ${p.connected ? '' : 'away'} ${id === s.uid ? 'me' : ''}`} style={{ ['--accent' as string]: c.color }}>
                <span className="mp-seat-name">
                  {p.name}
                  {id === s.uid && <em> (you)</em>}
                </span>
                <AnimalBadge id={p.character} />
                <span className="mp-seat-tags">
                  {id === s.hostId && <span className="tag host">Host</span>}
                  {!p.connected ? <span className="tag away">Disconnected</span> : id === s.hostId ? null : p.ready ? <span className="tag ready">Ready</span> : <span className="tag">Not ready</span>}
                </span>
              </li>
            );
          })}
        </ul>

        {me && (
          <div className="mp-field">
            <span>Your animal</span>
            <CharacterPicker value={me.character} onChange={(character) => updateProfile({ character })} disabled={!host && me.ready} />
          </div>
        )}
        <ErrorLine />

        <div className="mp-lobby-actions">
          <Btn variant="link" onClick={() => void leave()}>
            Leave lobby
          </Btn>
          {host ? (
            <Btn
              variant="primary"
              disabled={!allReady || starting || s.connection !== 'online'}
              onClick={async () => {
                setStarting(true);
                await start();
                setStarting(false);
              }}
            >
              {allReady ? `Start ${SERIES_RACES}-race series` : `Waiting for ${waitingFor} to ready up`}
            </Btn>
          ) : (
            <Btn variant={me?.ready ? 'ghost' : 'primary'} onClick={() => setReady(!me?.ready)} disabled={!me}>
              {me?.ready ? 'Not ready' : 'Ready'}
            </Btn>
          )}
        </div>
        <p className="muted mp-hint">{host ? (others.length ? 'Start when everyone is ready. You can also play on your own.' : 'Share the code or invite link. You can also start on your own.') : 'The host starts the game when everyone is ready.'}</p>
      </div>
    </div>
  );
}
