import { useFrame } from '@react-three/fiber';
import { memo, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameSimulation } from '../../game/GameSimulation';
import type { PlatformDef } from '../../game/level/types';
import { createRng, type Rng } from '../../game/math';
import type { PlatformRuntime } from '../../game/types';
import { PAL, beam, crate, glyphBlock, log, mossTop, pick, rope, roundBox, stoneBlocks } from '../assets/kit';
import { GeoBatch, prims, trs } from '../geometry';
import { createSwayMaterial } from '../materials';
import { Terrain } from './Terrain';

/** Every platform is baked into one vertex-coloured mesh; leaves and vines sway in the wind. */
const material = createSwayMaterial({ side: THREE.DoubleSide });
const SMOOTH = 0.02;
/** Nothing below this world height is visible (it is under the swamp). */
const HIDDEN_BELOW = -4.4;

function useBaked(def: PlatformDef, build: (b: GeoBatch, rng: Rng) => void) {
  return useMemo(() => {
    const b = new GeoBatch();
    build(b, createRng(Math.floor(def.x * 131 + def.y * 17)));
    return b.build();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [def]);
}

function Baked({ geo, castShadow = true }: { geo: THREE.BufferGeometry | null; castShadow?: boolean }) {
  return geo ? <mesh geometry={geo} material={material} castShadow={castShadow} receiveShadow /> : null;
}

const visibleBottom = (def: PlatformDef) => Math.max(-def.h / 2, HIDDEN_BELOW - def.y);

/** Ruin pillars and blocks: carved glyph stones with moss on top. */
function GlyphStack({ def }: { def: PlatformDef }) {
  const geo = useBaked(def, (b, rng) => {
    const top = def.h / 2;
    const cols = Math.max(1, Math.round(def.w / 1.1));
    const cw = def.w / cols;
    const bottom = visibleBottom(def);
    for (let y = top - cw / 2; y > bottom - cw / 2; y -= cw)
      for (let c = 0; c < cols; c++) glyphBlock(b, rng, -def.w / 2 + cw * (c + 0.5), y, cw, def.d, rng.chance(0.55));
    mossTop(b, rng, def.w, def.d, top, { vines: 1, flowers: 0.2 });
  });
  return <Baked geo={geo} />;
}

/** Stone wall slab: big rounded stones with mossy patches (the sheet's long slab). */
function StoneSlab({ def }: { def: PlatformDef }) {
  const geo = useBaked(def, (b, rng) => {
    const top = def.h / 2;
    const bottom = visibleBottom(def);
    stoneBlocks(b, rng, def.w, top - bottom, def.d, { rowH: [0.6, 0.9], cy: (top + bottom) / 2 });
    for (let i = 0; i < def.w * 1.5; i++) {
      const x = -def.w / 2 + rng.next() * def.w;
      b.add(prims.blob, trs(x, top + 0.02, rng.range(-def.d / 2, def.d / 2), 0, rng.next() * 3, 0, rng.range(0.2, 0.45), 0.07, rng.range(0.2, 0.4)), pick(rng, PAL.moss), 0, SMOOTH);
    }
  });
  return <Baked geo={geo} />;
}

/** Rope-bridge planks (falling bridges are one plank each). */
function Planks({ def }: { def: PlatformDef }) {
  const geo = useBaked(def, (b, rng) => {
    const n = Math.max(1, Math.round(def.w / 0.55));
    const pw = def.w / n;
    for (let i = 0; i < n; i++)
      b.add(roundBox, trs(-def.w / 2 + pw * (i + 0.5), rng.range(-0.02, 0.02), 0, 0, rng.range(-0.04, 0.04), 0, pw - 0.06, def.h, def.d), pick(rng, PAL.wood), 0, SMOOTH);
  });
  return <Baked geo={geo} />;
}

/** Lift: wooden beam with rope lashings and ropes climbing into the canopy. */
function Lift({ def }: { def: PlatformDef }) {
  const geo = useBaked(def, (b, rng) => {
    beam(b, rng, def.w, def.h, def.d * 0.7);
    for (const s of [-1, 1]) rope(b, new THREE.Vector3(s * (def.w / 2 - 0.25), def.h / 2, 0), new THREE.Vector3(s * (def.w / 2 - 0.25), def.h / 2 + 14, 0));
  });
  return <Baked geo={geo} />;
}

/** Moving platform: a rope-lashed wooden beam. */
function Beam({ def }: { def: PlatformDef }) {
  const geo = useBaked(def, (b, rng) => beam(b, rng, def.w + 0.3, Math.max(0.35, def.h), Math.min(1.2, def.d)));
  return <Baked geo={geo} />;
}

/** Big red toadstool with white spots: the bounce pad. */
function Mushroom({ def, squashRef }: { def: PlatformDef; squashRef: React.RefObject<THREE.Group | null> }) {
  const stem = def.stem ?? 1;
  const geo = useBaked(def, (b, rng) => {
    const hw = def.w / 2;
    const sr = Math.max(0.3, hw * 0.28);
    b.add(prims.taper, trs(0, -stem / 2, 0, 0, 0, 0, sr, stem, sr), '#f3ead8', 0, SMOOTH);
    b.add(prims.cylinder, trs(0, 0.04, 0, 0, 0, 0, hw * 0.92, 0.08, hw * 0.92), '#f6e9cf', 0, SMOOTH);
    b.add(prims.halfSphere, trs(0, 0.04, 0, 0, 0, 0, hw, def.h + 0.25, hw), PAL.red, 0, SMOOTH);
    for (let i = 0; i < 9; i++) {
      const a = rng.next() * Math.PI * 2;
      const r = rng.range(0.25, 0.85);
      const y = Math.sqrt(Math.max(0, 1 - r * r)) * (def.h + 0.25) + 0.05;
      const s = rng.range(0.12, 0.2) * hw;
      b.add(prims.smoothSphere, trs(Math.cos(a) * r * hw, y, Math.sin(a) * r * hw, 0, 0, 0, s, s * 0.35, s), '#fffaf0', 0, SMOOTH);
    }
    for (let i = 0; i < 5; i++) b.add(prims.leaf, trs(rng.range(-0.3, 0.3), -stem, rng.range(-0.3, 0.3), -0.5, rng.next() * 6, 0, 0.35), pick(rng, PAL.leaf), 0.5, SMOOTH);
  });
  // The dome peaks 0.25 above the collider top; lower it so feet rest on the cap.
  return (
    <group ref={squashRef} position={[0, -def.h / 2 - 0.22, 0]}>
      <Baked geo={geo} />
    </group>
  );
}

function Log({ def }: { def: PlatformDef }) {
  const geo = useBaked(def, (b, rng) => {
    log(b, rng, def.w, def.h / 2 + 0.05);
    mossTop(b, rng, def.w * 0.7, Math.min(def.d, def.h) * 0.6, def.h / 2 - 0.08, { vines: 0.8, flowers: 0.2 });
    if (def.look === 'branch') {
      for (const end of [-1, 1])
        for (let i = 0; i < 7; i++)
          b.add(prims.leaf, trs(end * (def.w / 2 + rng.range(-0.2, 0.4)), rng.range(-0.3, 0.4), rng.range(-0.6, 0.6), rng.range(-0.6, 0.6), rng.next() * 6, rng.range(-0.6, 0.6), rng.range(0.5, 0.9)), pick(rng, PAL.leaf), 0.7, SMOOTH);
    }
  });
  return <Baked geo={geo} />;
}

/** The Snapjaw's carved stone pot. */
function Pot({ def }: { def: PlatformDef }) {
  const geo = useBaked(def, (b, rng) => {
    glyphBlock(b, rng, 0, 0, def.w, def.w * 0.9);
    b.add(roundBox, trs(0, def.h / 2, 0, 0, 0, 0, def.w + 0.15, 0.18, def.w * 0.9 + 0.1), pick(rng, PAL.stone), 0, SMOOTH);
    b.add(prims.box, trs(0, def.h / 2 + 0.06, 0, 0, 0, 0, def.w * 0.75, 0.02, def.w * 0.65), '#2a3018');
  });
  return <Baked geo={geo} />;
}

function Crate({ def }: { def: PlatformDef }) {
  const geo = useBaked(def, (b, rng) => crate(b, rng, def.w));
  return <Baked geo={geo} />;
}

/** Swing plank hanging on two ropes; the ropes follow the swing angle up to the pivot. */
function Swing({ def, plat }: { def: PlatformDef; plat: PlatformRuntime }) {
  const sw = def.behavior.type === 'swing' ? def.behavior : null;
  const ropes = useRef<THREE.Group>(null!);
  const geo = useBaked(def, (b, rng) => beam(b, rng, def.w, def.h, def.d));
  const ropeGeo = useMemo(() => {
    const b = new GeoBatch();
    const L = sw?.length ?? 6;
    for (const s of [-1, 1]) rope(b, new THREE.Vector3(s * (def.w / 2 - 0.2), 0, 0), new THREE.Vector3(s * 0.3, L, 0));
    return b.build();
  }, [def, sw]);
  useFrame(() => {
    if (!sw) return;
    const px = def.x - plat.x;
    const py = def.y + sw.length - plat.y;
    ropes.current.rotation.z = Math.atan2(-px, py);
  });
  return (
    <>
      <Baked geo={geo} />
      <group ref={ropes} position={[0, def.h / 2, 0]}>
        <Baked geo={ropeGeo} castShadow={false} />
      </group>
    </>
  );
}

function SeesawPlank({ def }: { def: PlatformDef }) {
  const geo = useBaked(def, (b, rng) => {
    b.add(roundBox, trs(0, 0, 0, 0, 0, 0, def.w, def.h, def.d), pick(rng, PAL.wood), 0, SMOOTH);
    mossTop(b, rng, def.w - 0.1, def.d * 0.8, def.h / 2 - 0.1, { vines: 0.8, flowers: 0.3 });
  });
  return <Baked geo={geo} />;
}

/** The seesaw's stone fulcrum stays put while the plank tilts. */
function SeesawBase({ def }: { def: PlatformDef }) {
  const geo = useBaked(def, (b, rng) => {
    b.add(prims.cone, trs(0, -0.6, 0, 0, 0, 0, 0.55, 0.9, 0.55), pick(rng, PAL.stone), 0, SMOOTH);
    b.add(prims.cylinder, trs(0, -0.2, 0, Math.PI / 2, 0, 0, 0.14, 0.7, 0.14), PAL.metal, 0, SMOOTH);
    b.add(prims.cylinder, trs(0, -3, 0, 0, 0, 0, 0.25, 4.6, 0.25), pick(rng, PAL.stone), 0, SMOOTH);
  });
  return <Baked geo={geo} />;
}

function PlatformBody({ plat, squashRef }: { plat: PlatformRuntime; squashRef: React.RefObject<THREE.Group | null> }) {
  const def = plat.def;
  switch (def.look) {
    case 'grass':
      return <Terrain def={def} floating={false} />;
    case 'island':
      return <Terrain def={def} floating />;
    case 'stone':
      // Tall stone ground uses the same track terrain; short stone slabs (movers) stay blocks.
      return def.h > 3 ? <Terrain def={def} floating={false} /> : <StoneSlab def={def} />;
    case 'ruin':
      return <GlyphStack def={def} />;
    case 'wood':
      return <Lift def={def} />;
    case 'plank':
      return <Planks def={def} />;
    case 'mushroom':
      return <Mushroom def={def} squashRef={squashRef} />;
    case 'log':
    case 'branch':
      return <Log def={def} />;
    case 'leaf':
      return <Beam def={def} />;
    case 'pot':
      return <Pot def={def} />;
    case 'crate':
      return <Crate def={def} />;
    case 'swing':
      return <Swing def={def} plat={plat} />;
    case 'seesaw':
      return <SeesawPlank def={def} />;
  }
}

const PlatformView = memo(function PlatformView({ plat }: { plat: PlatformRuntime }) {
  const group = useRef<THREE.Group>(null!);
  const squash = useRef<THREE.Group>(null);
  const dynamic = plat.def.behavior.type !== 'static';

  useFrame(({ clock }) => {
    if (!dynamic) return;
    const g = group.current;
    const t = clock.elapsedTime;
    const shake = plat.shake * 0.06;
    g.position.set(plat.x + Math.sin(t * 70) * shake, plat.y + Math.cos(t * 83) * shake * 0.5, 0);
    g.rotation.z = plat.rot;
    g.visible = plat.opacity > 0.01;
    const s = plat.phase === 'respawning' ? 0.6 + 0.4 * plat.opacity : 1;
    g.scale.setScalar(s);
    if (squash.current) {
      const q = plat.squash;
      squash.current.scale.set(1 + q * 0.18, 1 - q * 0.35, 1 + q * 0.18);
    }
  });

  return (
    <>
      <group ref={group} position={[plat.def.x, plat.def.y, 0]}>
        <PlatformBody plat={plat} squashRef={squash} />
      </group>
      {plat.def.look === 'seesaw' && (
        <group position={[plat.def.x, plat.def.y, 0]}>
          <SeesawBase def={plat.def} />
        </group>
      )}
    </>
  );
});

/** Rope rails and posts across bridge groups (they stay when planks fall). */
function BridgeRopes({ defs }: { defs: PlatformDef[] }) {
  const geo = useMemo(() => {
    const groups = new Map<string, PlatformDef[]>();
    for (const d of defs) if (d.group) groups.set(d.group, [...(groups.get(d.group) ?? []), d]);
    const b = new GeoBatch();
    const rng = createRng(3);
    for (const list of groups.values()) {
      const x0 = Math.min(...list.map((d) => d.x - d.w / 2)) - 0.3;
      const x1 = Math.max(...list.map((d) => d.x + d.w / 2)) + 0.3;
      const top = list[0].y + list[0].h / 2;
      for (const z of [-1.15, 1.15]) {
        for (const yOff of [0.9, 0.1]) {
          const pts: THREE.Vector3[] = [];
          for (let i = 0; i <= 16; i++) {
            const t = i / 16;
            pts.push(new THREE.Vector3(x0 + (x1 - x0) * t, top + yOff - Math.sin(t * Math.PI) * 0.35, z));
          }
          b.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.045, 5), new THREE.Matrix4(), PAL.rope, 0, SMOOTH);
        }
        for (const x of [x0, x1]) {
          b.add(prims.cylinder, trs(x, top + 0.2, z, 0, 0, 0, 0.12, 1.6, 0.12), pick(rng, PAL.wood), 0, SMOOTH);
          b.add(prims.torus, trs(x, top + 0.75, z, Math.PI / 2, 0, 0, 0.13, 0.13, 0.4), PAL.rope, 0, SMOOTH);
        }
      }
    }
    return b.build();
  }, [defs]);
  if (!geo) return null;
  return <mesh geometry={geo} material={material} castShadow />;
}

export function PlatformViews({ sim }: { sim: GameSimulation }) {
  return (
    <group>
      {sim.platforms.map((p) => (
        <PlatformView key={p.def.id} plat={p} />
      ))}
      <BridgeRopes defs={sim.level.platforms} />
    </group>
  );
}
