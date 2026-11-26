import { Canvas, useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { isCharacterId } from '../../game/characters';
import type { AnimationState } from '../../game/types';
import { CharacterModel } from './CharacterModel';
import type { CharacterPose } from './types';

/**
 * Character model sheet for art iteration:
 * `?preview=fox&angle=35&anim=run` (angle in degrees, anim = idle|run|jump|fall|victory).
 */
export default function CharacterPreview({ id }: { id: string | null }) {
  const q = new URLSearchParams(window.location.search);
  const character = isCharacterId(id) ? id : 'xenguin';
  const angle = Number(q.get('angle') ?? 0);
  const anim = (q.get('anim') ?? 'idle') as AnimationState;
  return (
    <Canvas
      shadows
      camera={{ fov: 30, position: [0, 0.9, 4] }}
      style={{ position: 'fixed', inset: 0, background: '#0b0b0b' }}
      onCreated={({ gl, camera }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        camera.lookAt(0, 0.68, 0);
      }}
    >
      <hemisphereLight args={['#f2f6ff', '#3a3226', 1.4]} />
      <directionalLight position={[2.5, 4, 4]} intensity={2.4} castShadow />
      <directionalLight position={[-3, 2, -2]} intensity={0.8} color="#bcd8ff" />
      <Turntable id={character} angle={angle} anim={anim} />
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <circleGeometry args={[1.4, 48]} />
        <meshStandardMaterial color="#1c1c1c" />
      </mesh>
    </Canvas>
  );
}

function Turntable({ id, angle, anim }: { id: Parameters<typeof CharacterModel>[0]['id']; angle: number; anim: AnimationState }) {
  const g = useRef<THREE.Group>(null!);
  const pose = useRef<CharacterPose>({
    x: 0, y: 0, vx: anim === 'run' ? 7.5 : 0, vy: anim === 'jump' ? 8 : anim === 'fall' ? -8 : 0,
    grounded: anim !== 'jump' && anim !== 'fall', anim, animTime: 0, facing: 1, sprinting: false, shadowY: 0, front: true,
  });
  useFrame((_, dt) => {
    pose.current.animTime += dt;
    g.current.rotation.y = (angle * Math.PI) / 180 - 0.2;
  });
  return (
    <group ref={g}>
      <CharacterModel id={id} source={() => pose.current} />
    </group>
  );
}
