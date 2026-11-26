import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { audio } from '../audio/AudioEngine';
import { CHARACTERS, type CharacterId } from '../game/characters';
import { GameSimulation } from '../game/GameSimulation';
import type { LevelDef } from '../game/level/types';
import { useGame } from '../game/state/gameStore';
import { useSettings } from '../game/state/settingsStore';
import { CharacterModel } from './characters/CharacterModel';
import type { CharacterPose } from './characters/types';
import { fx } from './effects/Particles';
import { PlatformViews } from './entities/PlatformViews';
import { LevelProps } from './entities/Props';

const LINEUP_X = [2.3, 4.5, 6.7, 8.9];
const LINEUP_CENTER = 5.6;

function makePose(x: number, facing: 1 | -1, front = false): CharacterPose {
  return { x, y: 0, vx: 0, vy: 0, grounded: true, anim: 'idle', animTime: 0, facing, sprinting: false, shadowY: 0, front };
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
    if (selected && !wasSelected.current) fx.emit('sparkle', x, 1.2, 0, 16, { speedMul: 0.8 });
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
      {/* Generous invisible hit area */}
      <mesh position={[x, 0.75, 0]} visible={false}>
        <boxGeometry args={[1.4, 1.6, 1.2]} />
      </mesh>
    </group>
  );
}

/** Living backdrop for the menus: your runner at the jungle entrance, or the whole line-up. */
export function MenuScene({ level }: { level: LevelDef }) {
  const sim = useMemo(() => new GameSimulation(level, { chase: false }), [level]);
  const { camera, size } = useThree();
  const selecting = useGame((s) => s.phase === 'select');
  const character = useSettings((s) => s.character);
  const t = useRef(0);
  const look = useRef(new THREE.Vector3(3.6, 1.8, 0));
  const pos = useRef(new THREE.Vector3(3.2, 2.2, 27));
  const pose = useRef(makePose(7.5, -1));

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
    // Every 7s the runner does a little celebratory hop routine.
    const cycle = time % 7;
    const celebrating = cycle > 5;
    p.anim = celebrating ? 'victory' : 'idle';
    p.animTime = celebrating ? cycle - 5 : cycle;
    p.facing = Math.floor(time / 7) % 2 ? 1 : -1;

    // Glide the camera between the menu framing and the line-up framing.
    const aspect = size.width / size.height;
    const lineupDist = Math.max(17, 6.4 / (Math.tan(THREE.MathUtils.degToRad(10)) * aspect));
    const targetPos = selecting
      ? new THREE.Vector3(LINEUP_CENTER, 1.6, lineupDist)
      : new THREE.Vector3(3.2 + Math.sin(time * 0.15) * 1.2, 2.2 + Math.sin(time * 0.21) * 0.2, 27);
    const targetLook = selecting ? new THREE.Vector3(LINEUP_CENTER, 1.3, 0) : new THREE.Vector3(3.6 + Math.sin(time * 0.15) * 0.8, 1.8, 0);
    const k = 1 - Math.exp(-dt * 3);
    pos.current.lerp(targetPos, k);
    look.current.lerp(targetLook, k);
    camera.position.copy(pos.current);
    camera.lookAt(look.current);
  });

  return (
    <>
      <PlatformViews sim={sim} />
      <LevelProps level={level} sim={null} />
      {selecting ? (
        CHARACTERS.map((c, i) => <LineupCharacter key={c.id} id={c.id} x={LINEUP_X[i]} />)
      ) : (
        <CharacterModel id={character} source={() => pose.current} />
      )}
    </>
  );
}
