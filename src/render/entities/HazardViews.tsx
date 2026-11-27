import { useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameSimulation } from '../../game/GameSimulation';
import { createRng } from '../../game/math';
import { BARREL_RADIUS, CRUSHER_HEIGHT, ROCK_RADIUS, TNT_FUSE } from '../../game/systems/hazardSystem';
import type { HazardRuntime } from '../../game/types';
import { PAL, barrel, boulder, crate, glyphBlock, log, lumpy, pick, roundBox, starburst, stoneBlocks } from '../assets/kit';
import { GeoBatch, prims, trs } from '../geometry';
import { createSwayMaterial, mats } from '../materials';
import { getShadowTexture } from '../textures';
import { useWorldVersion } from './useWorldVersion';

const material = createSwayMaterial({ side: THREE.DoubleSide });
const SMOOTH = 0.02;

function bake(build: (b: GeoBatch) => void) {
  const b = new GeoBatch();
  build(b);
  return b.build()!;
}

/**
 * Geometry shared by every hazard with the same look, so it is baked (and voxelized, which is
 * cached per geometry) once per variant instead of once per hazard. Building a fresh model for
 * every hazard used to stall the frame whenever a new one streamed in.
 */
const sharedGeo = new Map<string, THREE.BufferGeometry>();
function shared(key: string, build: (b: GeoBatch) => void) {
  let g = sharedGeo.get(key);
  if (!g) sharedGeo.set(key, (g = bake(build)));
  return g;
}
/** A few looks per hazard type, picked by position. */
const variant = (x: number) => Math.abs(Math.floor(x * 7.31)) % 3;

function Baked({ geo, castShadow = true }: { geo: THREE.BufferGeometry; castShadow?: boolean }) {
  return <mesh geometry={geo} material={material} castShadow={castShadow} receiveShadow />;
}

/** Metal spikes on a mossy stone strip. */
function Spikes({ h }: { h: HazardRuntime }) {
  const w = h.def.w ?? 2;
  const v = variant(h.def.x);
  const geo = useMemo(
    () =>
      shared(`spikes|${w.toFixed(2)}|${v}`, (b) => {
        const rng = createRng(v * 41 + 1);
        stoneBlocks(b, rng, w, 0.22, 1.6, { rowH: [0.22, 0.22], cy: 0.11 });
        for (let i = 0; i < w * 2; i++) b.add(lumpy, trs(-w / 2 + rng.next() * w, 0.22, rng.range(-0.7, 0.8), 0, 0, 0, rng.range(0.1, 0.18), 0.06, 0.1), pick(rng, PAL.moss), 0, SMOOTH);
        const n = Math.max(2, Math.round(w / 0.36));
        for (const z of [-0.45, 0.35]) {
          for (let i = 0; i < n; i++) {
            const x = -w / 2 + (i + 0.5) * (w / n) + (z > 0 ? 0 : 0.12);
            const ht = rng.range(0.55, 0.7);
            // Chunky toy spikes: cream tips on candy-red collars, readable as "ouch" at a glance.
            b.add(prims.smoothSphere, trs(x, 0.27, z, 0, 0, 0, 0.14, 0.08, 0.14), PAL.red, 0, SMOOTH);
            b.add(prims.cone, trs(x, 0.27 + ht / 2, z, 0, rng.next(), 0, 0.12, ht, 0.12), i % 2 ? '#fbf4e6' : '#efe6d4', 0, SMOOTH);
          }
        }
      }),
    [w, v],
  );
  return (
    <group position={[h.def.x, h.def.y - 0.05, 0]}>
      <Baked geo={geo} />
    </group>
  );
}

/** Floor spikes hidden in a slotted stone strip: the tips peek out, then they stab up. */
function PopSpikes({ h }: { h: HazardRuntime }) {
  const spikes = useRef<THREE.Group>(null!);
  const w = h.def.w ?? 1.2;
  const n = Math.max(2, Math.round(w / 0.36));
  const base = useMemo(
    () =>
      shared(`popbase|${w.toFixed(2)}`, (b) => {
        const rng = createRng(7);
        stoneBlocks(b, rng, w + 0.3, 0.16, 1.6, { rowH: [0.16, 0.16], cy: 0.08 });
        // Dark slots the spikes come out of
        for (let i = 0; i < n; i++) b.add(prims.box, trs(-w / 2 + (i + 0.5) * (w / n), 0.165, 0, 0, 0, 0, 0.16, 0.02, 1.2), '#6a1c18');
      }),
    [w, n],
  );
  const geo = useMemo(
    () =>
      shared(`popspikes|${w.toFixed(2)}`, (b) => {
        for (const z of [-0.4, 0.35])
          for (let i = 0; i < n; i++) {
            const x = -w / 2 + (i + 0.5) * (w / n) + (z > 0 ? 0 : 0.08);
            b.add(prims.cone, trs(x, 0.32, z, 0, 0, 0, 0.12, 0.64, 0.12), '#d8dce4', 0, SMOOTH);
            b.add(prims.cylinder, trs(x, -0.05, z, 0, 0, 0, 0.07, 0.3, 0.07), PAL.metalDark, 0, SMOOTH);
          }
      }),
    [w, n],
  );
  useFrame(({ clock }) => {
    const g = spikes.current;
    // Hidden below the strip; rattles while warning, then stabs up.
    const shake = h.state === 'warn' ? Math.sin(clock.elapsedTime * 60) * 0.025 : 0;
    g.position.set(shake, -0.62 + h.angle * 0.62, 0);
    g.visible = h.angle > 0.01;
  });
  return (
    <group position={[h.def.x, h.def.y - 0.02, 0]}>
      <Baked geo={base} />
      <group ref={spikes}>
        <Baked geo={geo} />
      </group>
    </group>
  );
}

/** Poisonous thorny vine curling out of the ground (the sheet's green spiral). */
function ThornVine({ h }: { h: HazardRuntime }) {
  const pulse = useRef<THREE.Group>(null!);
  const v = variant(h.def.x);
  const geo = useMemo(
    () =>
      shared(`thorn|${v}`, (b) => {
        const rng = createRng(v * 43 + 1);
        for (const [ox, scale, turn] of [[0, 1, 1], [-0.35, 0.7, -1], [0.38, 0.6, 1]] as const) {
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i <= 24; i++) {
            const t = i / 24;
            const a = t * Math.PI * 2.4 * turn;
            const r = 0.35 * (1 - t * 0.7) * scale;
            pts.push(new THREE.Vector3(ox + Math.sin(a) * r * t, t * 1.4 * scale, Math.cos(a) * r * t * 0.6));
          }
          const curve = new THREE.CatmullRomCurve3(pts);
          b.add(new THREE.TubeGeometry(curve, 30, 0.07 * scale, 7), new THREE.Matrix4(), '#4e9a32', 0.3, SMOOTH);
          for (let k = 0; k < 9; k++) {
            const t = 0.1 + (k / 9) * 0.85;
            const p = curve.getPoint(t);
            const tan = curve.getTangent(t);
            const dir = new THREE.Vector3(-tan.y, tan.x, (k % 2 ? 1 : -1) * 0.6).normalize();
            const m = new THREE.Matrix4().compose(p.add(dir.clone().multiplyScalar(0.06)), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(0.035, 0.14, 0.035));
            b.add(prims.cone, m, '#e8dcb0', 0.3, SMOOTH);
          }
        }
        for (let i = 0; i < 5; i++) b.add(prims.leaf, trs(rng.range(-0.3, 0.3), 0.02, rng.range(-0.3, 0.3), -0.4, rng.next() * 6, 0, 0.4), pick(rng, PAL.leaf), 0.4, SMOOTH);
      }),
    [v],
  );
  useFrame(({ clock }) => {
    const s = 1 + Math.sin(clock.elapsedTime * 4 + h.def.x) * 0.25;
    pulse.current.children.forEach((c, i) => c.scale.setScalar(0.09 * (i % 2 ? s : 2 - s)));
  });
  return (
    <group position={[h.def.x, h.def.y, 0]}>
      <Baked geo={geo} />
      <group ref={pulse}>
        {[[-0.1, 1.2, 0.2], [0.3, 0.7, 0.3], [-0.3, 0.85, 0.25]].map((p, i) => (
          <mesh key={i} material={mats.glow('#d94dff', 2.6)} position={p as [number, number, number]} geometry={prims.smoothSphere} />
        ))}
      </group>
    </group>
  );
}

/** Ground shadow that grows as a falling hazard approaches. */
function FallShadow({ h, width }: { h: HazardRuntime; width: number }) {
  const ref = useRef<THREE.Mesh>(null!);
  const mat = useMemo(() => new THREE.MeshBasicMaterial({ map: getShadowTexture(), transparent: true, depthWrite: false, color: '#300000' }), []);
  useFrame(() => {
    const g = h.def.groundY ?? -10;
    const active = h.state === 'warning' || h.state === 'falling';
    ref.current.visible = active && g > -5;
    if (!ref.current.visible) return;
    const k = h.state === 'warning' ? h.warn * 0.5 : 0.5 + 0.5 * (1 - (h.y - g) / Math.max(1, h.def.y - g));
    ref.current.scale.set(width * (0.6 + k), 1.4 * (0.6 + k), 1);
    mat.opacity = 0.4 + k * 0.6;
  });
  return (
    <mesh ref={ref} material={mat} position={[h.def.x, (h.def.groundY ?? 0) + 0.03, 0]} rotation-x={-Math.PI / 2} renderOrder={1}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
}

function Rock({ h }: { h: HazardRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const v = variant(h.def.x);
  const geo = useMemo(() => shared(`rock|${v}`, (b) => boulder(b, createRng(v + 1), 0, -ROCK_RADIUS * 0.45, 0, ROCK_RADIUS * 1.05, false)), [v]);
  useFrame(({ clock }) => {
    const shake = h.state === 'warning' ? h.warn * 0.12 : 0;
    g.current.position.set(h.x + Math.sin(clock.elapsedTime * 60) * shake, h.y, 0);
    g.current.visible = h.state !== 'gone';
    if (h.state === 'falling') g.current.rotation.z -= 0.08;
    else if (h.state === 'waiting') g.current.rotation.z = 0;
  });
  return (
    <>
      <group ref={g}>
        <Baked geo={geo} />
      </group>
      <FallShadow h={h} width={1.6} />
    </>
  );
}

function FallingBranch({ h }: { h: HazardRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const v = variant(h.def.x);
  const geo = useMemo(
    () =>
      shared(`branch|${v}`, (b) => {
        const rng = createRng(v * 47 + 1);
        log(b, rng, 3.2, 0.26);
        for (let i = 0; i < 12; i++) b.add(prims.leaf, trs(rng.range(-1.6, 1.6), rng.range(0, 0.3), rng.range(-0.5, 0.5), rng.range(-0.5, 0.5), rng.next() * 6, 0, rng.range(0.5, 0.8)), pick(rng, PAL.leaf), 0.6, SMOOTH);
      }),
    [v],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const shake = h.state === 'warning' ? h.warn * 0.15 : 0;
    g.current.position.set(h.x, h.y, 0);
    g.current.rotation.z = h.state === 'falling' ? Math.sin(t * 8) * 0.15 : Math.sin(t * 50) * shake * 0.4;
    g.current.visible = h.state !== 'gone';
  });
  return (
    <>
      <group ref={g}>
        <Baked geo={geo} />
      </group>
      <FallShadow h={h} width={3.2} />
    </>
  );
}

/** Spiked iron ball swinging on a chain from a wooden beam (replaces the swinging log). */
function SpikedBall({ h }: { h: HazardRuntime }) {
  const arm = useRef<THREE.Group>(null!);
  const L = h.def.length ?? 5;
  const geo = useMemo(
    () =>
      shared(`ball|${L.toFixed(2)}`, (b) => {
        // Chain links
        for (let y = 0.2; y < L - 0.5; y += 0.22) b.add(prims.torus, trs(0, -y, 0, 0, (y * 7) % 2 > 1 ? Math.PI / 2 : 0, 0, 0.09, 0.12, 0.1), PAL.metalDark, 0, SMOOTH);
        // Ball with studs
        b.add(prims.smoothSphere, trs(0, -L, 0, 0, 0, 0, 0.62), '#7a6a9a', 0, SMOOTH);
        const up = new THREE.Vector3(0, 1, 0);
        for (let i = 0; i < 18; i++) {
          const y = 1 - (i / 17) * 2;
          const r = Math.sqrt(1 - y * y);
          const a = i * 2.39996;
          const n = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
          const m = new THREE.Matrix4().compose(n.clone().multiplyScalar(0.62).add(new THREE.Vector3(0, -L, 0)), new THREE.Quaternion().setFromUnitVectors(up, n), new THREE.Vector3(0.11, 0.32, 0.11));
          b.add(prims.cone, m, '#c8a46a', 0, SMOOTH);
        }
      }),
    [L],
  );
  const beamGeo = useMemo(
    () =>
      shared('ballbeam', (b) => {
        const rng = createRng(4);
        b.add(roundBox, trs(0, 0.1, 0, 0, 0, 0, 0.5, 0.4, 2.4), pick(rng, PAL.wood), 0, SMOOTH);
        for (const z of [-0.9, 0.9]) b.add(prims.cylinder, trs(0, 4, z, 0, 0, 0, 0.18, 8, 0.18), pick(rng, PAL.wood), 0, SMOOTH);
      }),
    [],
  );
  useFrame(() => {
    arm.current.rotation.z = h.angle;
  });
  return (
    <group position={[h.def.x, h.def.y, -0.3]}>
      <Baked geo={beamGeo} />
      <group ref={arm}>
        <Baked geo={geo} />
      </group>
    </group>
  );
}

/** Ancient stone crusher: carved block with glowing eyes and iron teeth. */
function Crusher({ h }: { h: HazardRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const eyeMat = useMemo(() => new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff3020'), toneMapped: false }), []);
  const w = h.def.w ?? 2.6;
  const v = variant(h.def.x);
  const geo = useMemo(
    () =>
      shared(`crusher|${w.toFixed(2)}|${v}`, (b) => {
        const rng = createRng(v + 1);
        const cols = 2;
        for (let r = 0; r < 2; r++) for (let c = 0; c < cols; c++) glyphBlock(b, rng, -w / 2 + (c + 0.5) * (w / cols), CRUSHER_HEIGHT * (0.25 + r * 0.5), w / cols, 2.2, r === 1 && c === 0);
        b.add(prims.box, trs(0, CRUSHER_HEIGHT * 0.32, 1.12, 0, 0, 0, w * 0.6, 0.18, 0.04), '#8a7458');
        const n = Math.round(w / 0.4);
        for (let i = 0; i < n; i++) b.add(prims.cone, trs(-w / 2 + 0.2 + i * 0.4, -0.12, 0, Math.PI, 0, 0, 0.15, 0.3, 0.15), '#fbf4e6', 0, SMOOTH);
        for (const x of [-0.7, 0.7]) for (let y = CRUSHER_HEIGHT + 0.2; y < CRUSHER_HEIGHT + 14; y += 0.22) b.add(prims.torus, trs(x * w * 0.4, y, 0, 0, (y * 7) % 2 > 1 ? Math.PI / 2 : 0, 0, 0.08, 0.11, 0.09), PAL.metalDark, 0, SMOOTH);
        b.add(lumpy, trs(0, CRUSHER_HEIGHT + 0.05, 0, 0, 0, 0, w * 0.4, 0.12, 0.9), pick(rng, PAL.moss), 0, SMOOTH);
      }),
    [w, v],
  );
  useFrame(({ clock }) => {
    g.current.position.set(h.x + Math.sin(clock.elapsedTime * 70) * h.warn * 0.07, h.y, 0);
    eyeMat.color.setRGB(0.4 + h.warn * 3 + (h.state === 'slam' ? 3 : 0), 0.08 + h.warn * 0.4, 0.04);
  });
  return (
    <group ref={g}>
      <Baked geo={geo} />
      {[-1, 1].map((s) => (
        <mesh key={s} material={eyeMat} position={[s * w * 0.22, CRUSHER_HEIGHT * 0.62, 1.12]} scale={[0.26, 0.14, 0.04]} geometry={prims.box} />
      ))}
    </group>
  );
}

/** Carved serpent-face stone that spits darts. */
function DartTrap({ h }: { h: HazardRuntime }) {
  const eyeMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#40ffd0', toneMapped: false }), []);
  const darts = useRef<THREE.Group>(null!);
  const geo = useMemo(() => shared('dart', (b) => glyphBlock(b, createRng(5), 0.05, 0.3, 1.4, 1.6)), []);
  useFrame(() => {
    const k = 0.3 + h.warn * 3;
    eyeMat.color.setRGB(0.25 * k, k, 0.8 * k);
    darts.current.children.forEach((c, i) => {
      const d = h.darts[i];
      c.visible = !!d;
      if (d) c.position.set(d.x, d.y, 0);
    });
  });
  return (
    <>
      <group position={[h.def.x, h.def.y, 0]}>
        <group rotation={[0, -Math.PI / 2, 0]}>
          <Baked geo={geo} />
        </group>
        {[-0.4, 0.4].map((z) => (
          <mesh key={z} material={eyeMat} position={[-0.68, 0.7, z]} scale={[0.04, 0.14, 0.2]} geometry={prims.box} />
        ))}
        <mesh material={mats.flat('#1a1610')} position={[-0.66, 0, 0]} rotation-z={Math.PI / 2} scale={[0.14, 0.04, 0.14]} geometry={prims.cylinder} />
        {/* Face towards the camera: glowing eyes that brighten before it fires, a dark mouth at dart height. */}
        {[-1, 1].map((sx) => (
          <mesh key={sx} material={eyeMat} position={[sx * 0.32, 0.62, 0.74]} scale={[0.28, 0.14, 0.1]} geometry={prims.box} />
        ))}
        <mesh material={mats.flat('#1a1610')} position={[-0.25, 0.02, 0.74]} scale={[0.95, 0.18, 0.1]} geometry={prims.box} />
      </group>
      <group ref={darts}>
        {[0, 1, 2, 3].map((i) => (
          <group key={i} visible={false}>
            <mesh material={mats.flat('#7a4f2a')} rotation-z={Math.PI / 2} scale={[0.04, 0.7, 0.04]} geometry={prims.cylinder} />
            <mesh material={mats.metal('#cfd8d0')} position={[-0.42, 0, 0]} rotation-z={Math.PI / 2} scale={[0.06, 0.16, 0.06]} geometry={prims.cone} />
            <mesh material={mats.flat('#e84a3a')} position={[0.32, 0, 0]} scale={[0.14, 0.12, 0.02]} geometry={prims.box} />
          </group>
        ))}
      </group>
    </>
  );
}

const barrelGeo = bake((b) => barrel(b, createRng(8), BARREL_RADIUS * 2.05, PAL.wood[0], 'z'));

/** Barrel stack that keeps releasing rolling barrels. */
function Barrels({ h }: { h: HazardRuntime }) {
  const pool = useRef<THREE.Group>(null!);
  const stack = useMemo(
    () =>
      shared('barrelstack', (b) => {
        const rng = createRng(9);
        for (const [x, y] of [[0, 0.5], [0.9, 0.5], [0.45, 1.45]] as const) {
          const g = new GeoBatch();
          barrel(g, rng, 0.95);
          const geo = g.build()!;
          b.add(geo, trs(x, y, -0.8), null, 0, 0);
        }
      }),
    [],
  );
  useFrame(() => {
    pool.current.children.forEach((c, i) => {
      const br = h.barrels[i];
      c.visible = !!br;
      if (br) {
        c.position.set(br.x, br.y, 0);
        c.rotation.z = br.rot;
      }
    });
  });
  const dir = h.def.dir ?? -1;
  return (
    <>
      <group position={[h.def.x - dir * 0.9, h.def.y, 0]}>
        <Baked geo={stack} />
      </group>
      <group ref={pool}>
        {Array.from({ length: 8 }, (_, i) => (
          <group key={i} visible={false}>
            <Baked geo={barrelGeo} />
          </group>
        ))}
      </group>
    </>
  );
}

/** TNT crate or barrel: flashes faster and faster once its fuse is lit, then vanishes in the blast. */
function Tnt({ h }: { h: HazardRuntime }) {
  const g = useRef<THREE.Group>(null!);
  const flash = useRef<THREE.Mesh>(null!);
  const spark = useRef<THREE.Mesh>(null!);
  const isBarrel = h.def.variant === 'barrel';
  const geo = useMemo(
    () =>
      shared(`tnt|${isBarrel}`, (b) => {
        const rng = createRng(12);
        if (isBarrel) {
          const bb = new GeoBatch();
          barrel(bb, rng, 0.95, PAL.red);
          b.add(bb.build()!, trs(0, 0.48, 0), null, 0, 0);
          b.add(prims.cylinder, trs(0, 1.05, 0, 0.3, 0, 0.2, 0.025, 0.25, 0.025), '#3a3020');
        } else {
          crate(b, rng, 0.95);
          b.add(prims.cylinder, trs(0.2, 1.05, 0, 0.3, 0, 0.2, 0.025, 0.25, 0.025), '#3a3020');
        }
        const star = new THREE.Matrix4().compose(new THREE.Vector3(0, isBarrel ? 0.5 : 0, isBarrel ? 0.47 : 0.5), new THREE.Quaternion(), new THREE.Vector3(0.3, 0.3, 1));
        b.add(starburst, star, '#ffd23f', 0, 0);
        b.add(starburst, star.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.005)).multiply(new THREE.Matrix4().makeScale(0.55, 0.55, 1)), '#ff5a1a', 0, 0);
      }),
    [isBarrel],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    g.current.position.set(h.def.x, h.def.y + (isBarrel ? 0 : 0.5), 0);
    g.current.visible = h.state === 'idle' || h.state === 'lit';
    const lit = h.state === 'lit';
    const rate = 4 + (h.timer / TNT_FUSE) * 20;
    flash.current.visible = lit && Math.sin(t * rate) > 0;
    spark.current.visible = lit;
    spark.current.scale.setScalar(0.06 + Math.random() * 0.05);
    const s = lit ? 1 + (h.timer / TNT_FUSE) * 0.12 : 1;
    g.current.scale.set(s, s, s);
  });
  return (
    <group ref={g}>
      <Baked geo={geo} />
      <mesh ref={flash} material={mats.glow('#ffffff', 1.2)} position={[0, isBarrel ? 0.48 : 0, 0]} scale={isBarrel ? [0.52, 0.52, 0.52] : [0.52, 0.52, 0.52]} visible={false}>
        <icosahedronGeometry args={[1, 1]} />
      </mesh>
      <mesh ref={spark} material={mats.glow('#ffd040', 3)} position={[isBarrel ? 0 : 0.2, isBarrel ? 1.2 : 0.68, 0]} geometry={prims.smoothSphere} visible={false} />
    </group>
  );
}

const HazardView = memo(function HazardView({ h }: { h: HazardRuntime }) {
  switch (h.def.type) {
    case 'spikes':
      return <Spikes h={h} />;
    case 'thornbush':
      return <ThornVine h={h} />;
    case 'rock':
      return <Rock h={h} />;
    case 'branch':
      return <FallingBranch h={h} />;
    case 'swinglog':
      return <SpikedBall h={h} />;
    case 'crusher':
      return <Crusher h={h} />;
    case 'darttrap':
      return <DartTrap h={h} />;
    case 'barrels':
      return <Barrels h={h} />;
    case 'tnt':
      return <Tnt h={h} />;
    case 'popspikes':
      return <PopSpikes h={h} />;
  }
});

export function HazardViews({ sim }: { sim: GameSimulation }) {
  useWorldVersion(sim);
  return (
    <group>
      {sim.hazards.map((h) => (
        <HazardView key={h.def.id} h={h} />
      ))}
    </group>
  );
}
