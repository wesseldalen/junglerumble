import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { audio } from '../audio/AudioEngine';
import { PLAYER } from '../game/config';
import { characterById, isCharacterId } from '../game/characters';
import { inputManager } from '../game/input/InputManager';
import type { PlayerState } from '../game/types';
import type { MatchSession } from '../net/match/MatchSession';
import { CameraRig, type CameraTarget } from './camera/CameraRig';
import { CharacterModel } from './characters/CharacterModel';
import { NameTag } from './characters/NameTag';
import type { CharacterPose } from './characters/types';
import { fx } from './effects/Particles';
import { HudBridge, WorldViews, toPose, useEventFeedback } from './GameScene';

/** Drives the round from the render loop (before anything is drawn). */
function MatchRunner({ session }: { session: MatchSession }) {
  useFrame((_, dt) => session.tick(dt), -2);
  // A hidden tab gets no frames: the host keeps simulating (and publishing) from a timer, which
  // browsers still run about once a second in the background.
  useEffect(() => {
    if (!session.host) return;
    let last = performance.now();
    const timer = window.setInterval(() => {
      if (!document.hidden) return;
      const now = performance.now();
      session.tick((now - last) / 1000, 150);
      last = now;
    }, 250);
    return () => window.clearInterval(timer);
  }, [session]);
  return null;
}

/** One runner: their animal, posed from the simulation, with a name tag. */
function Runner({ session, id }: { session: MatchSession; id: string }) {
  const entry = session.match.roster[id];
  const character = isCharacterId(entry.c) ? entry.c : 'rat';
  const pose = useRef<CharacterPose>({ x: 0, y: 0, vx: 0, vy: 0, grounded: true, anim: 'idle', animTime: 0, facing: 1, sprinting: false, shadowY: null });
  const source = () => {
    const p = session.sim.getPlayer(id);
    return p ? toPose(session.sim, p, pose.current) : null;
  };
  const tag = () => {
    const p = session.sim.getPlayer(id);
    if (!p) return null;
    // Runners bunched together stack their tags instead of overlapping them.
    let lift = 0;
    for (const [other] of session.roster) {
      if (other === id) break;
      const o = session.sim.getPlayer(other);
      if (o && Math.abs(o.position.x - p.position.x) < 1.6 && Math.abs(o.position.y - p.position.y) < 1.2) lift += 0.48;
    }
    return { x: p.position.x, y: p.position.y - PLAYER.halfExtentY, alive: p.isAlive, lift };
  };
  return (
    <>
      <CharacterModel id={character} source={source} />
      <NameTag name={id === session.uid ? `${entry.n} (you)` : entry.n} color={characterById(character).color} source={tag} />
    </>
  );
}

/** You while you're running; once you're out, the leading runner still going. */
function followed(session: MatchSession): PlayerState | null {
  const me = session.sim.getPlayer(session.uid);
  if (me?.isAlive) return me;
  let best: PlayerState | null = null;
  for (const p of session.sim.players.values()) if (p.isAlive && (!best || p.position.x > best.position.x)) best = p;
  return best ?? me ?? null;
}

/** A multiplayer round: the shared world and every runner in it. */
export function MultiplayerScene({ session }: { session: MatchSession }) {
  const sim = session.sim;
  // Once you're out, effects are placed around the runner you're watching, not where you fell.
  const viewpoint = useCallback(() => followed(session), [session]);
  useEventFeedback(sim, { localId: session.uid, versus: true, viewpoint });
  useEffect(() => {
    fx.clear();
    inputManager.reset();
    audio.setMusic('game');
    if (import.meta.env.DEV) (window as unknown as { __match?: MatchSession }).__match = session;
    return () => audio.setDanger(0);
  }, [session]);

  const camTarget = useRef<CameraTarget>({ x: 0, y: 0, vx: 0, facing: 1, grounded: true, alive: true });
  const cameraSource = () => {
    const p = followed(session);
    if (!p) return null;
    const t = camTarget.current;
    t.x = p.position.x;
    t.y = p.position.y - PLAYER.halfExtentY;
    t.vx = p.velocity.x;
    t.facing = p.facing;
    t.grounded = p.isGrounded;
    t.alive = p.isAlive;
    return t;
  };
  const ids = useMemo(() => session.roster.map(([id]) => id), [session]);

  return (
    <>
      <MatchRunner session={session} />
      <HudBridge sim={sim} localId={session.uid} />
      <WorldViews sim={sim} />
      {ids.map((id) => (
        <Runner key={id} session={session} id={id} />
      ))}
      <CameraRig target={cameraSource} minX={sim.level.sections[0].startX + 6} />
    </>
  );
}
