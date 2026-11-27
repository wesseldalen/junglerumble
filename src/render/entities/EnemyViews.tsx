import { useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameSimulation } from '../../game/GameSimulation';
import { damp } from '../../game/math';
import type { EnemyRuntime } from '../../game/types';
import { prims } from '../geometry';
import { mats } from '../materials';
import { useWorldVersion } from './useWorldVersion';

/**
 * Smooth cartoon creatures after ideas/assets.png: ladybug, dark beetle, bee, bluebird, boar,
 * snail, caterpillar, purple spike-ball, the two piranha plants and the jumping fish.
 */

type V3 = [number, number, number];

/** Common "defeated" animation: squash flat, then sink and vanish. */
function applyDefeat(g: THREE.Group, e: EnemyRuntime) {
  if (e.alive) return false;
  const t = e.deathTimer;
  g.scale.set(1 + t * 0.6, Math.max(0.15, 1 - t * 6), 1 + t * 0.6);
  g.position.y -= Math.max(0, t - 0.4) * 2;
  g.visible = t < 1;
  return true;
}

const turnTo = (g: THREE.Object3D, facing: number, speed = 10) => {
  g.rotation.y = damp(g.rotation.y, facing > 0 ? 1.0 : -1.0, speed, 1 / 60);
};

/** Big glossy cartoon eye with an optional angry brow. */
function Eye({ at, size, angry = 0, look = 0 }: { at: V3; size: number; angry?: number; look?: number }) {
  return (
    <group position={at}>
      <mesh material={mats.shiny('#ffffff')} scale={[size, size * 1.1, size * 0.8]} geometry={prims.smoothSphere} />
      <mesh material={mats.shiny('#151210')} position={[look * size * 0.3, 0, size * 0.62]} scale={[size * 0.55, size * 0.65, size * 0.3]} geometry={prims.smoothSphere} />
      <mesh material={mats.glow('#ffffff', 1.4)} position={[look * size * 0.3 + size * 0.18, size * 0.25, size * 0.82]} scale={size * 0.16} geometry={prims.smoothSphere} />
      {angry !== 0 && (
        <mesh material={mats.flat('#2a1a12')} position={[0, size * 1.05, size * 0.4]} rotation={[0, 0, angry * 0.45]} scale={[size * 1.2, size * 0.25, size * 0.4]} geometry={prims.smoothSphere} />
      )}
    </group>
  );
}

function Legs({ refTo, color, n = 3, spread, y, len }: { refTo: React.RefObject<THREE.Group | null>; color: string; n?: number; spread: number; y: number; len: number }) {
  return (
    <group ref={refTo}>
      {[1, -1].flatMap((s) =>
        Array.from({ length: n }, (_, i) => {
          const z = (i - (n - 1) / 2) * 0.22;
          return (
            <mesh key={`${s}${i}`} material={mats.flat(color, 0.6)} position={[s * spread, y, z]} rotation={[0, 0, s * 0.7]} scale={[0.035, len, 0.035]} geometry={prims.cylinder} />
          );
        }),
      )}
    </group>
  );
}

// ───────── Ladybug (Snapbug patroller)
function Ladybug({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const legs = useRef<THREE.Group>(null);
  const spots = useMemo(() => [[0.22, 0.32, 0.1], [-0.22, 0.32, 0.1], [0.3, 0.12, -0.2], [-0.3, 0.12, -0.2], [0.14, 0.38, -0.3], [-0.14, 0.38, -0.3]] as V3[], []);
  useFrame(() => {
    g.current.position.set(e.x, e.y, 0);
    g.current.scale.set(1, 1, 1);
    if (applyDefeat(g.current, e)) return;
    turnTo(g.current, e.facing);
    legs.current?.children.forEach((l, i) => (l.rotation.x = Math.sin(e.phase * 14 + i * 2) * 0.5));
    g.current.position.y += Math.abs(Math.sin(e.phase * 14)) * 0.02;
  });
  return (
    <group ref={g}>
      <group position={[0, 0.32, 0]}>
        <mesh material={mats.shiny('#e2302b')} scale={[0.52, 0.42, 0.56]} geometry={prims.halfSphere} castShadow />
        <mesh material={mats.flat('#1a1414')} position={[0, 0.005, 0]} scale={[0.02, 0.43, 0.57]} geometry={prims.halfSphere} />
        {spots.map((p, i) => (
          <mesh key={i} material={mats.flat('#1a1414')} position={p} scale={[0.09, 0.05, 0.09]} geometry={prims.smoothSphere} />
        ))}
        <mesh material={mats.flat('#1a1414')} position={[0, 0.02, 0]} scale={[0.5, 0.08, 0.54]} geometry={prims.cylinder} />
        <mesh material={mats.shiny('#1d1a1a')} position={[0, 0.05, 0.5]} scale={[0.26, 0.22, 0.2]} geometry={prims.smoothSphere} castShadow />
        <Eye at={[0.1, 0.12, 0.62]} size={0.075} />
        <Eye at={[-0.1, 0.12, 0.62]} size={0.075} />
      </group>
      <Legs refTo={legs} color="#1d1a1a" spread={0.42} y={0.22} len={0.24} />
    </group>
  );
}

// ───────── Dark beetle (hops between perches)
function DarkBeetle({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const legs = useRef<THREE.Group>(null);
  useFrame(() => {
    g.current.position.set(e.x, e.y, 0);
    g.current.scale.set(1, 1, 1);
    if (applyDefeat(g.current, e)) return;
    turnTo(g.current, e.facing);
    const hop = e.state === 'hop';
    g.current.rotation.z = hop ? -0.25 * e.facing : 0;
    legs.current?.children.forEach((l, i) => (l.rotation.x = hop ? -0.6 : Math.sin(e.phase * 6 + i) * 0.15));
  });
  return (
    <group ref={g}>
      <group position={[0, 0.34, 0]}>
        <mesh material={mats.shiny('#4a3328')} scale={[0.48, 0.36, 0.55]} geometry={prims.smoothSphere} castShadow />
        <mesh material={mats.flat('#2e1f18')} position={[0, 0.2, -0.05]} scale={[0.02, 0.2, 0.5]} geometry={prims.box} />
        <mesh material={mats.shiny('#3a2820')} position={[0, 0.02, 0.48]} scale={[0.3, 0.25, 0.22]} geometry={prims.smoothSphere} castShadow />
        <Eye at={[0.12, 0.1, 0.64]} size={0.08} angry={-1} />
        <Eye at={[-0.12, 0.1, 0.64]} size={0.08} angry={1} />
        {[1, -1].map((s) => (
          <mesh key={s} material={mats.flat('#2e1f18')} position={[s * 0.1, 0.28, 0.6]} rotation={[0.5, 0, s * -0.4]} scale={[0.02, 0.22, 0.02]} geometry={prims.cylinder} />
        ))}
      </group>
      <Legs refTo={legs} color="#2e1f18" spread={0.4} y={0.22} len={0.26} />
    </group>
  );
}

// ───────── Bee (Buzzwing)
function Bee({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const wings = useRef<THREE.Group>(null!);
  const wingMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#eaf8ff', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, roughness: 0.1 }), []);
  useFrame(() => {
    g.current.position.set(e.x, e.y, 0);
    g.current.scale.set(1, 1, 1);
    if (!e.alive) {
      const t = e.deathTimer;
      g.current.position.y -= t * t * 12;
      g.current.rotation.z = t * 10;
      g.current.visible = t < 1.2;
      return;
    }
    turnTo(g.current, e.facing, 6);
    g.current.position.y += Math.sin(e.phase * 9) * 0.06;
    const flap = Math.sin(e.phase * 70) * 0.7;
    wings.current.children[0].rotation.z = 0.4 + flap;
    wings.current.children[1].rotation.z = -0.4 - flap;
  });
  const yellow = mats.shiny('#ffc21a');
  const black = mats.flat('#241a0c', 0.5);
  return (
    <group ref={g}>
      <mesh material={yellow} scale={[0.36, 0.34, 0.42]} geometry={prims.smoothSphere} castShadow />
      {[-0.1, 0.12].map((z) => (
        <mesh key={z} material={black} position={[0, 0, z - 0.05]} scale={[0.37, 0.35, 0.07]} geometry={prims.smoothSphere} />
      ))}
      <mesh material={black} position={[0, -0.05, -0.45]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.06, 0.16, 0.06]} geometry={prims.cone} />
      <Eye at={[0.13, 0.08, 0.34]} size={0.09} />
      <Eye at={[-0.13, 0.08, 0.34]} size={0.09} />
      {[1, -1].map((s) => (
        <mesh key={s} material={black} position={[s * 0.08, 0.38, 0.22]} rotation={[0.3, 0, s * -0.3]} scale={[0.02, 0.16, 0.02]} geometry={prims.cylinder} />
      ))}
      <group ref={wings} position={[0, 0.3, -0.05]}>
        {[1, -1].map((s) => (
          <mesh key={s} material={wingMat} position={[s * 0.24, 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.26, 0.16, 1]}>
            <circleGeometry args={[1, 16]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// ───────── Bluebird (dive-bomber)
function Bird({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const wings = useRef<THREE.Group>(null!);
  useFrame(() => {
    g.current.position.set(e.x, e.y, 0);
    g.current.scale.set(1, 1, 1);
    if (!e.alive) {
      const t = e.deathTimer;
      g.current.position.y -= t * t * 12;
      g.current.rotation.z = t * 9;
      g.current.visible = t < 1.2;
      return;
    }
    turnTo(g.current, e.facing, 8);
    const diving = e.state === 'dive';
    g.current.rotation.x = diving ? 0.7 : 0;
    const flap = diving ? 0.2 : Math.sin(e.phase * 18) * 0.8;
    wings.current.children[0].rotation.z = 0.2 + flap;
    wings.current.children[1].rotation.z = -0.2 - flap;
  });
  const blue = mats.shiny('#3b7be0');
  return (
    <group ref={g}>
      <mesh material={blue} scale={[0.34, 0.32, 0.42]} geometry={prims.smoothSphere} castShadow />
      <mesh material={mats.flat('#f4f0e6')} position={[0, -0.08, 0.18]} scale={[0.24, 0.22, 0.22]} geometry={prims.smoothSphere} />
      <mesh material={blue} position={[0, 0.22, 0.22]} scale={0.24} geometry={prims.smoothSphere} castShadow />
      <mesh material={mats.shiny('#ffb020')} position={[0, 0.2, 0.47]} rotation={[Math.PI / 2, 0, 0]} scale={[0.07, 0.14, 0.06]} geometry={prims.cone} />
      <Eye at={[0.1, 0.28, 0.38]} size={0.07} angry={-1} />
      <Eye at={[-0.1, 0.28, 0.38]} size={0.07} angry={1} />
      <mesh material={mats.shiny('#2b5fb8')} position={[0, 0.06, -0.42]} rotation={[-0.4, 0, 0]} scale={[0.18, 0.05, 0.22]} geometry={prims.smoothSphere} />
      <group ref={wings} position={[0, 0.08, 0]}>
        {[1, -1].map((s) => (
          <group key={s} position={[s * 0.28, 0, 0]}>
            <mesh material={mats.shiny('#2f6cd0')} position={[s * 0.18, 0, -0.04]} scale={[0.24, 0.05, 0.18]} geometry={prims.smoothSphere} castShadow />
          </group>
        ))}
      </group>
      {[1, -1].map((s) => (
        <mesh key={s} material={mats.flat('#ffb020')} position={[s * 0.1, -0.3, 0.05]} scale={[0.02, 0.12, 0.02]} geometry={prims.cylinder} />
      ))}
    </group>
  );
}

// ───────── Purple piranha plant (Sporecap: puffs toxic spores)
function PurplePiranha({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const head = useRef<THREE.Group>(null!);
  const jaw = useRef<THREE.Group>(null!);
  const cloud = useRef<THREE.Mesh>(null!);
  const cloudMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#b6ff6a', emissive: '#6aff3a', emissiveIntensity: 0.6, transparent: true, opacity: 0.35, depthWrite: false }), []);
  useFrame(() => {
    g.current.position.set(e.x, e.y, 0);
    g.current.scale.set(1, 1, 1);
    cloud.current.visible = false;
    if (applyDefeat(g.current, e)) return;
    let s = 1;
    let open = 0.15 + Math.sin(e.phase * 2) * 0.05;
    if (e.state === 'charge') {
      s = 1 + Math.min(1, e.timer / 0.7) * 0.2;
      head.current.position.x = Math.sin(e.phase * 60) * 0.03;
      open = 0.05;
    } else if (e.state === 'puff') {
      open = 0.7;
    }
    head.current.scale.setScalar(s);
    jaw.current.rotation.x = open;
    head.current.rotation.z = Math.sin(e.phase * 2.5) * 0.12;
    if (e.state === 'puff' || (e.state === 'cooldown' && e.t > 0)) {
      cloud.current.visible = true;
      cloud.current.scale.setScalar(0.8 + 1.1 * e.t);
      cloudMat.opacity = 0.35 * (e.state === 'puff' ? 1 : e.t);
    }
  });
  const purple = mats.shiny('#9b4ad8');
  return (
    <group ref={g}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} material={mats.leaf('#4fae3a')} position={[0, 0.05, 0]} rotation={[-0.5, (i / 5) * Math.PI * 2, 0]} scale={0.55} geometry={prims.leaf} castShadow />
      ))}
      <mesh material={mats.flat('#4f9a2e')} position={[0, 0.4, 0]} scale={[0.07, 0.8, 0.07]} geometry={prims.cylinder} />
      <group ref={head} position={[0, 0.85, 0.05]}>
        <mesh material={purple} position={[0, 0.12, 0]} scale={[0.42, 0.34, 0.42]} geometry={prims.halfSphere} castShadow />
        {[0, 1, 2, 3, 4, 5].map((i) => {
          const a = (i / 6) * Math.PI * 2;
          return <mesh key={i} material={mats.flat('#d8a0ff')} position={[Math.cos(a) * 0.36, 0.3, Math.sin(a) * 0.36 - 0.05]} rotation={[Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8]} scale={[0.06, 0.16, 0.06]} geometry={prims.cone} />;
        })}
        {[-0.24, -0.08, 0.08, 0.24].map((x) => (
          <mesh key={x} material={mats.flat('#fffaf0', 0.4)} position={[x, 0.1, 0.33 - Math.abs(x) * 0.3]} rotation={[Math.PI, 0, 0]} scale={[0.04, 0.1, 0.04]} geometry={prims.cone} />
        ))}
        <Eye at={[0.13, 0.3, 0.3]} size={0.07} angry={-1} />
        <Eye at={[-0.13, 0.3, 0.3]} size={0.07} angry={1} />
        <group ref={jaw} position={[0, 0.1, -0.1]}>
          <mesh material={mats.shiny('#7f35b8')} position={[0, 0, 0.1]} rotation={[Math.PI, 0, 0]} scale={[0.4, 0.24, 0.4]} geometry={prims.halfSphere} castShadow />
          <mesh material={mats.flat('#ff7a9a')} position={[0, 0.02, 0.1]} scale={[0.3, 0.02, 0.3]} geometry={prims.cylinder} />
        </group>
      </group>
      <mesh ref={cloud} material={cloudMat} position={[0, 1.4, 0]} visible={false}>
        <icosahedronGeometry args={[1, 2]} />
      </mesh>
    </group>
  );
}

// ───────── Purple spike-ball (Rollypod)
function SpikeBall({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const ball = useRef<THREE.Group>(null!);
  const spikes = useMemo(() => {
    const out: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 26; i++) {
      const y = 1 - (i / 25) * 2;
      const r = Math.sqrt(1 - y * y);
      const a = i * 2.39996;
      const n = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      out.push({ p: n.clone().multiplyScalar(0.5), q: new THREE.Quaternion().setFromUnitVectors(up, n) });
    }
    return out;
  }, []);
  useFrame(() => {
    g.current.position.set(e.x, e.y + 0.6, 0);
    if (applyDefeat(g.current, e)) return;
    ball.current.rotation.z = -e.x / 0.55;
  });
  return (
    <group ref={g}>
      <group ref={ball}>
        <mesh material={mats.shiny('#8a44c8')} scale={0.52} geometry={prims.smoothSphere} castShadow />
        {spikes.map((s, i) => (
          <mesh key={i} material={mats.shiny('#b27ae8')} position={s.p} quaternion={s.q} scale={[0.1, 0.26, 0.1]} geometry={prims.cone} />
        ))}
      </group>
      <Eye at={[0.15, 0.1, 0.44]} size={0.11} angry={-1} />
      <Eye at={[-0.15, 0.1, 0.44]} size={0.11} angry={1} />
      <mesh material={mats.flat('#3a1050')} position={[0, -0.15, 0.48]} scale={[0.2, 0.08, 0.05]} geometry={prims.smoothSphere} />
      {[-0.1, 0, 0.1].map((x) => (
        <mesh key={x} material={mats.flat('#ffffff', 0.4)} position={[x, -0.1, 0.52]} rotation={[Math.PI, 0, 0]} scale={[0.03, 0.06, 0.03]} geometry={prims.cone} />
      ))}
    </group>
  );
}

// ───────── Red-spotted piranha in its pot (Snapjaw)
function RedPiranha({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const stem = useRef<THREE.Mesh>(null!);
  const head = useRef<THREE.Group>(null!);
  const upper = useRef<THREE.Group>(null!);
  const lower = useRef<THREE.Group>(null!);
  useFrame(() => {
    g.current.position.set(e.x, e.y, 0);
    const t = e.t;
    head.current.visible = stem.current.visible = t > 0.02;
    stem.current.scale.set(0.09, 0.4 + 1.6 * t, 0.09);
    stem.current.position.y = (0.4 + 1.6 * t) / 2 - 0.3;
    head.current.position.y = 0.4 + 1.6 * t;
    head.current.scale.setScalar(0.4 + 0.6 * t);
    const open = e.state === 'snap' ? 0.35 + Math.abs(Math.sin(e.timer * 9)) * 0.6 : 0.3;
    upper.current.rotation.x = -open;
    lower.current.rotation.x = open * 0.6;
    head.current.rotation.z = Math.sin(e.phase * 3) * 0.15;
  });
  const red = mats.shiny('#e0312f');
  const teeth = mats.flat('#fff8e8', 0.4);
  return (
    <group ref={g}>
      <mesh ref={stem} material={mats.flat('#4f9a2e')} geometry={prims.cylinder} />
      <group ref={head}>
        <group ref={upper}>
          <mesh material={red} scale={[0.6, 0.42, 0.6]} geometry={prims.halfSphere} castShadow />
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <mesh key={i} material={mats.flat('#fffaf0')} position={[Math.cos(i * 1.1) * 0.34, 0.3, Math.sin(i * 1.1) * 0.3]} scale={[0.09, 0.03, 0.09]} geometry={prims.smoothSphere} />
          ))}
          {[-0.36, -0.18, 0, 0.18, 0.36].map((x) => (
            <mesh key={x} material={teeth} position={[x, -0.04, 0.44 - Math.abs(x) * 0.35]} rotation={[Math.PI, 0, 0]} scale={[0.05, 0.13, 0.05]} geometry={prims.cone} />
          ))}
          <Eye at={[0.16, 0.34, 0.3]} size={0.08} angry={-1} />
          <Eye at={[-0.16, 0.34, 0.3]} size={0.08} angry={1} />
        </group>
        <group ref={lower}>
          <mesh material={red} scale={[0.58, 0.3, 0.58]} rotation={[Math.PI, 0, 0]} geometry={prims.halfSphere} castShadow />
          <mesh material={mats.flat('#ff8aa0')} position={[0, 0.01, 0]} scale={[0.48, 0.02, 0.48]} geometry={prims.cylinder} />
        </group>
      </group>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} material={mats.leaf('#4fae3a')} position={[0, 0.02, 0]} rotation={[-0.3, (i / 4) * Math.PI * 2, 0]} scale={0.7} geometry={prims.leaf} />
      ))}
    </group>
  );
}

// ───────── Boar (charger)
function Boar({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const legs = useRef<THREE.Group>(null!);
  useFrame(() => {
    g.current.position.set(e.x, e.y, 0);
    g.current.scale.set(1, 1, 1);
    if (applyDefeat(g.current, e)) return;
    turnTo(g.current, e.facing, e.state === 'charge' ? 20 : 8);
    const speed = e.state === 'charge' ? 26 : e.state === 'move' ? 8 : 0;
    legs.current.children.forEach((l, i) => (l.rotation.x = Math.sin(e.phase * speed + (i % 2) * Math.PI) * (speed ? 0.6 : 0)));
    // Paws the ground before charging, wobbles when stunned
    g.current.rotation.z = e.state === 'windup' ? Math.sin(e.phase * 30) * 0.06 : e.state === 'stun' ? Math.sin(e.phase * 12) * 0.1 : 0;
    g.current.rotation.x = e.state === 'charge' ? 0.12 : 0;
  });
  const fur = mats.flat('#b8583a', 0.8);
  return (
    <group ref={g}>
      <mesh material={fur} position={[0, 0.55, -0.05]} scale={[0.48, 0.42, 0.62]} geometry={prims.smoothSphere} castShadow />
      <mesh material={mats.flat('#7a3a22')} position={[0, 0.88, -0.1]} scale={[0.12, 0.12, 0.5]} geometry={prims.smoothSphere} />
      <group position={[0, 0.6, 0.55]}>
        <mesh material={fur} scale={[0.36, 0.34, 0.34]} geometry={prims.smoothSphere} castShadow />
        <mesh material={mats.flat('#e08a70')} position={[0, -0.06, 0.3]} scale={[0.18, 0.14, 0.12]} geometry={prims.smoothSphere} />
        {[1, -1].map((s) => (
          <group key={s}>
            <mesh material={mats.flat('#5a1a10')} position={[s * 0.06, -0.05, 0.42]} scale={0.025} geometry={prims.smoothSphere} />
            <mesh material={mats.flat('#fff4dc', 0.4)} position={[s * 0.16, -0.12, 0.3]} rotation={[0.5, 0, s * -0.5]} scale={[0.04, 0.14, 0.04]} geometry={prims.cone} />
            <mesh material={fur} position={[s * 0.26, 0.28, -0.05]} rotation={[0, 0, s * -0.4]} scale={[0.08, 0.15, 0.05]} geometry={prims.cone} />
          </group>
        ))}
        <mesh material={mats.flat('#fff4dc', 0.4)} position={[0, 0.2, 0.28]} rotation={[0.6, 0, 0]} scale={[0.05, 0.16, 0.05]} geometry={prims.cone} />
        <Eye at={[0.13, 0.12, 0.26]} size={0.06} angry={-1} />
        <Eye at={[-0.13, 0.12, 0.26]} size={0.06} angry={1} />
      </group>
      <group ref={legs}>
        {([[0.24, 0.3], [-0.24, 0.3], [0.24, -0.38], [-0.24, -0.38]] as const).map(([x, z], i) => (
          <group key={i} position={[x, 0.4, z]}>
            <mesh material={mats.flat('#8a3f26')} position={[0, -0.2, 0]} scale={[0.09, 0.4, 0.09]} geometry={prims.cylinder} />
            <mesh material={mats.flat('#3a2418')} position={[0, -0.4, 0.02]} scale={[0.1, 0.05, 0.12]} geometry={prims.smoothSphere} />
          </group>
        ))}
      </group>
    </group>
  );
}

// ───────── Snail (springy shell)
function Snail({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  useFrame(() => {
    g.current.position.set(e.x, e.y, 0);
    g.current.scale.set(1, 1, 1);
    if (applyDefeat(g.current, e)) return;
    turnTo(g.current, e.facing, 4);
    const hide = e.state === 'hide';
    body.current.scale.setScalar(damp(body.current.scale.x, hide ? 0.25 : 1, 12, 1 / 60));
    body.current.position.x = 0;
  });
  return (
    <group ref={g}>
      <group ref={body}>
        <mesh material={mats.flat('#f0d0a0', 0.6)} position={[0, 0.12, 0.15]} scale={[0.22, 0.14, 0.55]} geometry={prims.smoothSphere} castShadow />
        <group position={[0, 0.3, 0.52]}>
          <mesh material={mats.flat('#f0d0a0', 0.6)} scale={[0.17, 0.2, 0.16]} geometry={prims.smoothSphere} />
          {[1, -1].map((s) => (
            <group key={s} position={[s * 0.07, 0.25, 0.02]} rotation={[0.2, 0, s * -0.25]}>
              <mesh material={mats.flat('#e8c290')} position={[0, 0.06, 0]} scale={[0.02, 0.14, 0.02]} geometry={prims.cylinder} />
              <Eye at={[0, 0.16, 0]} size={0.05} />
            </group>
          ))}
        </group>
      </group>
      <group position={[0, 0.42, -0.08]}>
        <mesh material={mats.shiny('#c88a4a')} rotation={[0, Math.PI / 2, 0]} scale={[0.38, 0.38, 0.2]} geometry={prims.smoothSphere} castShadow />
        {[0.28, 0.18, 0.09].map((r, i) => (
          <mesh key={i} material={mats.shiny(i % 2 ? '#e0a865' : '#a86a32')} position={[0, 0, i * 0.01]} rotation={[0, Math.PI / 2, 0]} scale={[r, r, 0.205 + i * 0.002]} geometry={prims.torus} />
        ))}
      </group>
    </group>
  );
}

// ───────── Caterpillar (inchworm crawler)
function Caterpillar({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const segs = useRef<THREE.Group>(null!);
  useFrame(() => {
    g.current.position.set(e.x, e.y, 0);
    g.current.scale.set(1, 1, 1);
    if (applyDefeat(g.current, e)) return;
    turnTo(g.current, e.facing, 6);
    segs.current.children.forEach((s, i) => (s.position.y = 0.22 + Math.max(0, Math.sin(e.phase * 8 - i * 0.8)) * 0.08));
  });
  return (
    <group ref={g}>
      <group ref={segs}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} material={mats.shiny(i % 2 ? '#8ed84a' : '#7ccb3a')} position={[0, 0.22, -0.24 * i + 0.3]} scale={0.22 - i * 0.012} geometry={prims.smoothSphere} castShadow />
        ))}
      </group>
      <group position={[0, 0.3, 0.48]}>
        <mesh material={mats.shiny('#9ae05a')} scale={0.26} geometry={prims.smoothSphere} castShadow />
        <Eye at={[0, 0.06, 0.2]} size={0.12} />
        {[1, -1].map((s) => (
          <mesh key={s} material={mats.flat('#ff8a3a')} position={[s * 0.08, 0.28, 0]} rotation={[0.2, 0, s * -0.3]} scale={[0.02, 0.12, 0.02]} geometry={prims.cylinder} />
        ))}
      </group>
    </group>
  );
}

// ───────── Jumping fish (leaps out of the water in the gaps)
function Fish({ e }: { e: EnemyRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const body = useRef<THREE.Group>(null!);
  const tail = useRef<THREE.Mesh>(null!);
  useFrame(() => {
    g.current.position.set(e.x, e.y, 0.4);
    g.current.scale.set(1, 1, 1);
    if (!e.alive) {
      const t = e.deathTimer;
      g.current.position.y -= t * t * 14;
      g.current.rotation.z = t * 8;
      g.current.visible = t < 1.2;
      return;
    }
    g.current.visible = e.state === 'leap';
    // Nose up on the way out, arcing over to nose down on the way back in.
    body.current.rotation.x = -(1 - 2 * e.t) * 1.25;
    tail.current.rotation.y = Math.sin(e.phase * 22) * 0.5;
  });
  const scale = mats.shiny('#ff7a2e');
  const belly = mats.flat('#ffd9a0');
  const fin = mats.shiny('#e04a2a');
  return (
    <group ref={g} rotation={[0, 1.15, 0]}>
      <group ref={body}>
        <mesh material={scale} scale={[0.26, 0.36, 0.48]} geometry={prims.smoothSphere} castShadow />
        <mesh material={belly} position={[0, -0.12, 0.06]} scale={[0.2, 0.22, 0.38]} geometry={prims.smoothSphere} />
        {/* Dorsal fin */}
        <mesh material={fin} position={[0, 0.36, -0.04]} rotation={[-0.5, 0, 0]} scale={[0.04, 0.22, 0.2]} geometry={prims.cone} />
        {/* Side fins */}
        {[1, -1].map((s) => (
          <mesh key={s} material={fin} position={[s * 0.24, -0.08, 0.06]} rotation={[0.6, 0, s * 0.9]} scale={[0.1, 0.03, 0.14]} geometry={prims.smoothSphere} />
        ))}
        {/* Tail */}
        <mesh ref={tail} material={fin} position={[0, 0, -0.5]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.05, 0.26, 0.24]} geometry={prims.cone} />
        <Eye at={[0.15, 0.1, 0.3]} size={0.08} angry={-1} />
        <Eye at={[-0.15, 0.1, 0.3]} size={0.08} angry={1} />
        {/* Toothy grin */}
        {[-0.07, 0, 0.07].map((x) => (
          <mesh key={x} material={mats.flat('#fffaf0')} position={[x, -0.1, 0.45]} rotation={[Math.PI, 0, 0]} scale={[0.025, 0.06, 0.025]} geometry={prims.cone} />
        ))}
      </group>
    </group>
  );
}

const EnemyView = memo(function EnemyView({ e }: { e: EnemyRuntime }) {
  switch (e.def.type) {
    case 'beetle':
      return <Ladybug e={e} />;
    case 'frog':
      return <DarkBeetle e={e} />;
    case 'wasp':
      return <Bee e={e} />;
    case 'bird':
      return <Bird e={e} />;
    case 'sporecap':
      return <PurplePiranha e={e} />;
    case 'roller':
      return <SpikeBall e={e} />;
    case 'snapjaw':
      return <RedPiranha e={e} />;
    case 'boar':
      return <Boar e={e} />;
    case 'snail':
      return <Snail e={e} />;
    case 'caterpillar':
      return <Caterpillar e={e} />;
    case 'fish':
      return <Fish e={e} />;
  }
});

export function EnemyViews({ sim }: { sim: GameSimulation }) {
  useWorldVersion(sim);
  return (
    <group>
      {sim.enemies.map((e) => (
        <EnemyView key={e.def.id} e={e} />
      ))}
    </group>
  );
}
