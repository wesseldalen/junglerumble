import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { LOCAL_PLAYER_ID, type GameSimulation } from '../../game/GameSimulation';
import type { LevelDef } from '../../game/level/types';
import { createRng } from '../../game/math';
import { PAL, pawPrint, pick, rope, roundBox } from '../assets/kit';
import { GeoBatch, prims, trs } from '../geometry';
import { createSwayMaterial, mats } from '../materials';
import { fx } from '../effects/Particles';

/** Level props from ideas/assets.png: paw signpost, rope fences, paw banners and the treasure chest. */
const material = createSwayMaterial({ side: THREE.DoubleSide });

function bake(build: (b: GeoBatch) => void) {
  const b = new GeoBatch();
  build(b);
  return b.build()!;
}

/** Top of the solid ground at x, so props can stand on it. */
function topAt(level: LevelDef, x: number) {
  let best = -Infinity;
  for (const p of level.platforms) {
    if (p.behavior.type !== 'static' || p.h < 1 || Math.abs(x - p.x) > p.w / 2) continue;
    best = Math.max(best, p.y + p.h / 2);
  }
  return Number.isFinite(best) ? best : null;
}

const pawMat = new THREE.MeshBasicMaterial({ color: '#5a3416', side: THREE.DoubleSide });

function Paw({ at, s, color }: { at: [number, number, number]; s: number; color?: string }) {
  const m = useMemo(() => (color ? new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }) : pawMat), [color]);
  return (
    <group position={at} scale={s}>
      {pawPrint.map((g, i) => (
        <mesh key={i} geometry={g} material={m} />
      ))}
    </group>
  );
}

/** Wooden signpost with a paw print, greeting runners at the start. */
function Signpost({ x, y }: { x: number; y: number }) {
  const geo = useMemo(
    () =>
      bake((b) => {
        const rng = createRng(21);
        b.add(roundBox, trs(0, 0.75, 0, 0, 0, 0, 0.18, 1.5, 0.18), pick(rng, PAL.wood), 0, 0.02);
        b.add(roundBox, trs(0, 1.4, 0.1, 0, 0, 0.04, 1.3, 0.75, 0.12), PAL.wood[2], 0, 0.02);
        for (let i = 0; i < 4; i++) b.add(prims.leaf, trs(rng.range(-0.2, 0.2), 0.02, rng.range(-0.2, 0.2), -0.5, rng.next() * 6, 0, 0.35), pick(rng, PAL.leaf), 0.4, 0.02);
      }),
    [],
  );
  return (
    <group position={[x, y, -1.2]} rotation={[0, 0.25, 0]}>
      <mesh geometry={geo} material={material} castShadow receiveShadow />
      <Paw at={[0, 1.4, 0.17]} s={0.26} />
    </group>
  );
}

/** Rope fence between wooden posts. */
function Fence({ x, y, len }: { x: number; y: number; len: number }) {
  const geo = useMemo(
    () =>
      bake((b) => {
        const rng = createRng(Math.floor(x * 7));
        const posts = Math.max(2, Math.round(len / 1.4) + 1);
        for (let i = 0; i < posts; i++) {
          const px = -len / 2 + (i / (posts - 1)) * len;
          b.add(prims.cylinder, trs(px, 0.5, 0, 0, 0, rng.range(-0.05, 0.05), 0.09, 1, 0.09), pick(rng, PAL.wood), 0, 0.02);
          b.add(prims.torus, trs(px, 0.75, 0, Math.PI / 2, 0, 0, 0.1, 0.1, 0.4), PAL.rope, 0, 0.02);
          if (i < posts - 1) {
            const nx = -len / 2 + ((i + 1) / (posts - 1)) * len;
            for (const yy of [0.75, 0.4]) rope(b, new THREE.Vector3(px, yy, 0), new THREE.Vector3(nx, yy - 0.04, 0), 0.025);
          }
        }
      }),
    [x, len],
  );
  return <mesh geometry={geo} material={material} position={[x, y, -1.4]} castShadow />;
}

/** Paw banner on a pole at each section start; it raises and waves once you pass it. */
function SectionFlag({ sim, x, y, index }: { sim: GameSimulation | null; x: number; y: number; index: number }) {
  const cloth = useRef<THREE.Group>(null!);
  const raised = useRef(0);
  const pole = useMemo(
    () =>
      bake((b) => {
        const rng = createRng(31 + index);
        b.add(prims.cylinder, trs(0, 1.4, 0, 0, 0, 0, 0.07, 2.8, 0.07), pick(rng, PAL.wood), 0, 0.02);
        b.add(prims.smoothSphere, trs(0, 2.85, 0, 0, 0, 0, 0.1), PAL.wood[2], 0, 0.02);
        b.add(prims.cylinder, trs(0.35, 2.7, 0, 0, 0, Math.PI / 2, 0.035, 0.75, 0.035), pick(rng, PAL.wood), 0, 0.02);
        b.add(prims.torus, trs(0, 2.4, 0, Math.PI / 2, 0, 0, 0.09, 0.09, 0.4), PAL.rope, 0, 0.02);
      }),
    [index],
  );
  const flagGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(0.7, 0.9, 6, 6);
    g.translate(0.35, -0.45, 0);
    // Swallow-tail notch
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.85 && Math.abs(p.getX(i) - 0.35) < 0.15) p.setY(i, -0.7);
    return g;
  }, []);
  const flagMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#d9362e', side: THREE.DoubleSide, roughness: 0.8 }), []);
  useFrame(({ clock }, dt) => {
    const p = sim?.getPlayer(LOCAL_PLAYER_ID);
    const passed = p ? p.stats.maxX > x : index === 0;
    raised.current = Math.min(1, Math.max(0, raised.current + (passed ? dt * 1.5 : -dt)));
    const t = clock.elapsedTime;
    cloth.current.position.y = 1.5 + raised.current * 1.15;
    cloth.current.rotation.y = Math.sin(t * 3 + index) * 0.25 * (0.4 + raised.current);
    const pos = flagGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const fx0 = pos.getX(i);
      pos.setZ(i, Math.sin(t * 6 - fx0 * 6 + index) * 0.06 * fx0 * (0.3 + raised.current));
    }
    pos.needsUpdate = true;
  });
  return (
    <group position={[x, y, -1.1]}>
      <mesh geometry={pole} material={material} castShadow />
      <group ref={cloth}>
        <mesh geometry={flagGeo} material={flagMat} castShadow />
        <Paw at={[0.35, -0.38, 0.01]} s={0.17} color="#ffb6a0" />
      </group>
    </group>
  );
}

/** Treasure chest at the end of the run: the lid flies open with a shower of sparkles on victory. */
function GoalChest({ sim, x, y }: { sim: GameSimulation | null; x: number; y: number }) {
  const lid = useRef<THREE.Group>(null!);
  const opened = useRef(false);
  const base = useMemo(
    () =>
      bake((b) => {
        const rng = createRng(41);
        b.add(roundBox, trs(0, 0.42, 0, 0, 0, 0, 1.5, 0.84, 1), pick(rng, PAL.wood), 0, 0.02);
        for (const xx of [-0.6, 0, 0.6]) b.add(roundBox, trs(xx, 0.42, 0, 0, 0, 0, 0.12, 0.88, 1.04), '#d9a640', 0, 0.02);
        b.add(roundBox, trs(0, 0.55, 0.52, 0, 0, 0, 0.24, 0.3, 0.08), '#e8c050', 0, 0.02);
        // Gold heaped inside
        for (let i = 0; i < 14; i++) b.add(prims.cylinder, trs(rng.range(-0.55, 0.55), 0.85 + rng.range(0, 0.1), rng.range(-0.3, 0.3), rng.range(-0.4, 0.4), 0, rng.range(-0.4, 0.4), 0.09, 0.02, 0.09), '#ffd23f', 0, 0.02);
      }),
    [],
  );
  const lidGeo = useMemo(
    () =>
      bake((b) => {
        b.add(prims.halfSphere, trs(0, 0, 0.5, Math.PI / 2, 0, Math.PI / 2, 0.5, 0.75, 0.5), PAL.wood[1], 0, 0.02);
        for (const xx of [-0.6, 0, 0.6]) b.add(prims.torus, trs(xx, 0, 0.5, 0, Math.PI / 2, 0, 0.5, 0.5, 0.25), '#d9a640', 0, 0.02);
      }),
    [],
  );
  useFrame((_, dt) => {
    const won = sim?.status === 'victory';
    if (won && !opened.current) {
      opened.current = true;
      for (let i = 0; i < 3; i++) fx.emit('sparkle', x, y + 1, 0, 30, { speedMul: 1.6 });
    }
    lid.current.rotation.x = THREE.MathUtils.damp(lid.current.rotation.x, won ? -1.9 : 0, 6, dt);
  });
  return (
    <group position={[x + 1.2, y, -0.4]} rotation={[0, -0.35, 0]}>
      <mesh geometry={base} material={material} castShadow receiveShadow />
      <group ref={lid} position={[0, 0.84, -0.5]}>
        <mesh geometry={lidGeo} material={material} castShadow />
      </group>
      <mesh material={mats.glow('#ffe680', 1.6)} position={[0, 0.95, 0]} scale={[0.55, 0.08, 0.3]} geometry={prims.smoothSphere} />
    </group>
  );
}

/** All decorative and goal props for a level. `sim` is null in the menu backdrop. */
export function LevelProps({ level, sim }: { level: LevelDef; sim: GameSimulation | null }) {
  const flags = useMemo(
    () =>
      level.sections.map((s, i) => {
        const x = s.startX + (i === 0 ? 5 : 1.2);
        return { x, y: topAt(level, x) ?? topAt(level, x + 2) ?? 0, i };
      }),
    [level],
  );
  const startY = topAt(level, 3) ?? 0;
  return (
    <group>
      <Signpost x={3} y={startY} />
      <Fence x={-6} y={startY} len={6} />
      {flags.map((f) => (
        <SectionFlag key={f.i} sim={sim} x={f.x} y={f.y} index={f.i} />
      ))}
      <GoalChest sim={sim} x={level.goal.x} y={level.goal.y} />
    </group>
  );
}
