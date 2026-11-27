import type { CharacterId } from '../game/characters';
import { useMp } from '../net/store';
import { MenuScene } from './MenuScene';
import { MultiplayerScene } from './MultiplayerScene';

/** What the canvas shows in the online mode: the round being played, or the lobby crowd. */
export default function MultiplayerCanvas() {
  const session = useMp((s) => s.session);
  const crowd = useMp((s) =>
    Object.values(s.players)
      .sort((a, b) => a.slot - b.slot)
      .map((p) => p.character)
      .join(','),
  );
  const profile = useMp((s) => s.profile.character);
  if (session) return <MultiplayerScene key={session.match.round} session={session} />;
  const list = (crowd ? crowd.split(',') : [profile]) as CharacterId[];
  return <MenuScene crowd={list} />;
}
