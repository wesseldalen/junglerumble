import { useEffect } from 'react';
import { MatchSession } from './match/MatchSession';
import { useMp } from './store';

/**
 * Creates this device's MatchSession when a round starts (countdown) and disposes it when the
 * room goes back to the lobby, the round changes or you leave. Results keep the finished round
 * on screen behind the results panel. Mount once.
 */
export function useMatchLifecycle() {
  const code = useMp((s) => s.code);
  const uid = useMp((s) => s.uid);
  const status = useMp((s) => s.status);
  const match = useMp((s) => s.match);
  const inRound = status === 'countdown' || status === 'playing' || status === 'results';
  const round = inRound && match && uid && match.roster[uid] ? match.round : null;

  useEffect(() => {
    const { match: m, code: c, uid: u, hostId: h } = useMp.getState();
    if (round === null || !m || !c || !u) return;
    // The role is fixed for the round: if the host changes mid-round, the round ends anyway.
    const session = new MatchSession(c, u, m, h === u);
    useMp.setState({ session });
    return () => {
      session.dispose();
      if (useMp.getState().session === session) useMp.setState({ session: null });
    };
    // Recreated only per round (and room), not on every lobby update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, code, uid]);
}
