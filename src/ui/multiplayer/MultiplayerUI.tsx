import { useEffect } from 'react';
import { normalizeRoomCode } from '../../net/roomCode';
import { openRoom, roomFromUrl } from '../../net/session';
import { useMp } from '../../net/store';
import { useMatchLifecycle } from '../../net/useMatchLifecycle';
import { TouchControls } from '../Hud';
import { Connecting, Home } from './Home';
import { Lobby } from './Lobby';
import { MatchHud } from './MatchHud';
import { Notice } from './parts';
import { Results } from './Results';

/** Root of the online mode's interface (loaded on demand, with Firebase). */
export default function MultiplayerUI({ touch }: { touch: boolean }) {
  useMatchLifecycle();
  const view = useMp((s) => s.view);
  const status = useMp((s) => s.status);
  const inRound = useMp((s) => !!s.session);

  // Opened from an invite link: join straight away.
  useEffect(() => {
    const code = normalizeRoomCode(roomFromUrl() ?? '');
    if (code && useMp.getState().view === 'home') void openRoom('join', code);
  }, []);

  return (
    <>
      {view === 'home' && <Home />}
      {view === 'connecting' && <Connecting />}
      {view === 'room' && !status && <Connecting />}
      {view === 'room' && status === 'lobby' && <Lobby />}
      {view === 'room' && inRound && status !== 'lobby' && <MatchHud />}
      {view === 'room' && inRound && status !== 'lobby' && status !== 'results' && touch && <TouchControls />}
      {view === 'room' && status === 'results' && <Results />}
      {view === 'room' && !inRound && (status === 'countdown' || status === 'playing') && <Spectator />}
      <Notice />
    </>
  );
}

/** In the room while a round you're not part of is running (e.g. you joined it late). */
function Spectator() {
  return (
    <div className="screen mp dim">
      <div className="panel narrow mp-connecting">
        <div className="spinner" />
        <p>A round is in progress. You'll be in the next one.</p>
      </div>
    </div>
  );
}
