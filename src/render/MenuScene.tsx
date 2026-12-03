import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { audio } from '../audio/AudioEngine';
import { CHARACTERS, type CharacterId } from '../game/characters';
import { GameSimulation } from '../game/GameSimulation';
import { EndlessGenerator } from '../game/level/endless';
import { activeWorld } from '../game/level/worlds';
import { useGame } from '../game/state/gameStore';
import { useSettings } from '../game/state/settingsStore';
import { applyOrthoView, placeCamera } from './camera/CameraRig';
import { CharacterModel } from './characters/CharacterModel';
import type { CharacterPose } from './characters/types';
import { fx } from './effects/Particles';
import { PlatformViews } from './entities/PlatformViews';

/** Line-up spots for character select, left to right in the same order as the cards. */
const LINEUP_SPACING = 1.65;
const LINEUP_X = CHARACTERS.map((_, i) => 0.6 + i * LINEUP_SPACING);
const LINEUP_CENTER = (LINEUP_X[0] + LINEUP_X[LINEUP_X.length - 1]) / 2;

function makePose(x: number, facing: 1 | -1, front = false): CharacterPose {
  return { x, y: 0, vx: 0, vy: 0, grounded: true, anim: 'idle', animTime: 0, facing, sprinting: false, shadowY: null, front };
}

/** A runner in the lobby crowd: idles and now and then hops, each on its own rhythm. */
function CrowdRunner({ id, x }: { id: CharacterId; x: number }) {
  const pose = useRef(makePose(x, -1));
  // A stable, per-spot rhythm so the crowd doesn't hop in unison.
  const offset = (x * 2.37) % 7;
  useFrame(({ clock }) => {
    const p = pose.current;
    const cycle = (clock.elapsedTime + offset) % 7;
    p.anim = cycle > 5.6 ? 'victory' : 'idle';
    p.animTime = cycle > 5.6 ? cycle - 5.6 : cycle;
  });
  return <CharacterModel id={id} source={() => pose.current} />;
}

/** One character in the select line-up: hops while selected, clickable. */
function LineupCharacter({ id, x }: { id: CharacterId; x: number }) {
  const selected = useSettings((s) => s.character === id);
  const set = useSettings((s) => s.set);
  const pose = useRef(makePose(x, 1, true));
  const wasSelected = useRef(false);
  useFrame((_, dt) => {
    const p = pose.current;
    const anim = selected ? 'victory' : 'idle';
    if (anim !== p.anim) {
      p.anim = anim;
      p.animTime = 0;
    }
    p.animTime += dt;
    if (selected && !wasSelected.current) fx.emit('sparkle', x, 1.2, 0, 10, { speedMul: 0.6 });
    wasSelected.current = selected;
  });
  return (
    <group
      onPointerDown={(e) => {
        e.stopPropagation();
        if (!selected) {
          audio.unlock();
          audio.play('click');
          set({ character: id });
        }
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <CharacterModel id={id} source={() => pose.current} />
      <mesh position={[x, 0.75, 0]} visible={false}>
        <boxGeometry args={[1.4, 1.6, 1.2]} />
      </mesh>
    </group>
  );
}

/**
 * Living 2D backdrop for the menus: your runner idling at the start of the jungle (to the
 * right of the menu), or the whole line-up for character select. The camera glides and zooms
 * between the two framings and otherwise holds perfectly still.
 */
export function MenuScene({ crowd }: { crowd?: CharacterId[] } = {}) {
  const sim = useMemo(() => new GameSimulation(new EndlessGenerator(2024).level, { chase: false }), []);
  const { camera, size, gl } = useThree();
  const selecting = useGame((s) => s.phase === 'select');
  const character = useSettings((s) => s.character);
  const t = useRef(0);
  const view = useRef({ x: 3, y: 2.6, h: 9 });
  const pose = useRef(makePose(6.5, -1));

  useLayoutEffect(() => {
    activeWorld.id = 'jungle';
  }, []);
  useEffect(() => {
    audio.setMusic('menu');
    fx.clear();
    return () => {
      document.body.style.cursor = '';
    };
  }, []);

  useFrame((_, dt) => {
    t.current += dt;
    const time = t.current;
    const p = pose.current;
    // Every 7s the runner does a little celebratory hop.
    const cycle = time % 7;
    const celebrating = cycle > 5.6;
    p.anim = celebrating ? 'victory' : 'idle';
    p.animTime = celebrating ? cycle - 5.6 : cycle;

    // Menu: runner sits right of centre (the menu is on the left). Select: centred line-up, closer.
    const aspect = size.width / size.height;
    // Select: feet sit ~70% down the screen, above the cards. Menu: runner at ~65% across, low on screen.
    const target = selecting ? { x: LINEUP_CENTER, y: 1.9, h: Math.max(8, (LINEUP_X[LINEUP_X.length - 1] - LINEUP_X[0] + 3) / aspect) } : { x: 6.5 - 0.15 * 11 * aspect, y: 3.8, h: 11 };
    const v = view.current;
    const k = 1 - Math.exp(-dt * 4);
    v.x += (target.x - v.x) * k;
    v.y += (target.y - v.y) * k;
    v.h += (target.h - v.h) * k;
    const px = applyOrthoView(camera, size, gl.getPixelRatio(), v.h);
    placeCamera(camera, v.x, v.y, px);
  });

  return (
    <>
      <PlatformViews sim={sim} />
      {crowd ? null : selecting ? (
        CHARACTERS.map((c, i) => <LineupCharacter key={c.id} id={c.id} x={LINEUP_X[i]} />)
      ) : (
        <CharacterModel id={character} source={() => pose.current} />
      )}
      {crowd?.map((id, i) => <CrowdRunner key={`${i}-${id}`} id={id} x={8.2 + (i - (crowd.length - 1) / 2) * 1.3} />)}
    </>
  );
}
