import { useFrame } from '@react-three/fiber';
import { memo, useRef } from 'react';
import * as THREE from 'three';
import type { GameSimulation } from '../../game/GameSimulation';
import type { PlatformDef } from '../../game/level/types';
import type { PlatformRuntime } from '../../game/types';
import { BuildQueueRunner, useQueuedBuild } from '../voxel/buildQueue';
import { voxelSwayMat } from '../voxel/materials';
import * as vox from '../voxel/platforms';
import { Terrain } from './Terrain';
import { useWorldVersion } from './useWorldVersion';

/** Every platform is built from blocks into one vertex-coloured mesh; leaves and vines sway in the wind. */
const material = voxelSwayMat;

/**
 * Block meshes are built once per platform (and kind) and kept for the session: the level is
 * static, and the menu backdrop and every run share the same platform definitions.
 */
const built = new WeakMap<object, Map<unknown, THREE.BufferGeometry>>();
function useVoxels(owner: object, kind: unknown, build: () => THREE.BufferGeometry) {
  return useQueuedBuild(
    () => built.get(owner)?.get(kind),
    () => {
      let byKind = built.get(owner);
      if (!byKind) built.set(owner, (byKind = new Map()));
      byKind.set(kind, build());
    },
  );
}

function Baked({ geo, castShadow = true }: { geo: THREE.BufferGeometry | null; castShadow?: boolean }) {
  return geo ? <mesh geometry={geo} material={material} castShadow={castShadow} receiveShadow /> : null;
}

function Built({ def, build }: { def: PlatformDef; build: (def: PlatformDef) => THREE.BufferGeometry }) {
  const geo = useVoxels(def, build, () => build(def));
  return <Baked geo={geo} />;
}

/** Big red toadstool with white spots: the bounce pad. */
function Mushroom({ def, squashRef }: { def: PlatformDef; squashRef: React.RefObject<THREE.Group | null> }) {
  const geo = useVoxels(def, 'mushroom', () => vox.mushroom(def, def.stem ?? 1));
  // The dome peaks 0.25 above the collider top; lower it so feet rest on the cap.
  return (
    <group ref={squashRef} position={[0, -def.h / 2 - 0.22, 0]}>
      <Baked geo={geo} />
    </group>
  );
}

function Crate({ def }: { def: PlatformDef }) {
  const geo = useVoxels(def, 'crate', () => vox.crate(def.w, Math.abs(Math.floor(def.x * 3))));
  return <Baked geo={geo} />;
}

/** Swing plank hanging on two ropes; the ropes follow the swing angle up to the pivot. */
function Swing({ def, plat }: { def: PlatformDef; plat: PlatformRuntime }) {
  const sw = def.behavior.type === 'swing' ? def.behavior : null;
  const ropes = useRef<THREE.Group>(null!);
  const geo = useVoxels(def, 'swing', () => vox.beam(def, 0, false));
  const ropeGeo = useVoxels(def, 'ropes', () => vox.swingRopes(def.w, sw?.length ?? 6));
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

/** The seesaw's stone fulcrum stays put while the plank tilts. */
function SeesawBase() {
  const geo = useVoxels(vox, 'seesawBase', () => vox.seesawBase());
  return <Baked geo={geo} />;
}

const beam = (def: PlatformDef) => vox.beam(def);

function PlatformBody({ plat, squashRef }: { plat: PlatformRuntime; squashRef: React.RefObject<THREE.Group | null> }) {
  const def = plat.def;
  switch (def.look) {
    case 'grass':
      return <Terrain def={def} floating={false} />;
    case 'island':
      return <Terrain def={def} floating />;
    case 'stone':
      // Tall stone ground uses the track terrain (as brickwork); short stone slabs (movers) stay blocks.
      return def.h > 3 ? <Terrain def={def} floating={false} /> : <Built def={def} build={vox.stoneSlab} />;
    case 'ruin':
      return <Built def={def} build={vox.ruinStack} />;
    case 'wood':
      return <Built def={def} build={vox.lift} />;
    case 'plank':
      return <Built def={def} build={vox.planks} />;
    case 'mushroom':
      return <Mushroom def={def} squashRef={squashRef} />;
    case 'log':
    case 'branch':
      return <Built def={def} build={vox.log} />;
    case 'leaf':
      return <Built def={def} build={beam} />;
    case 'pot':
      return <Built def={def} build={vox.pot} />;
    case 'crate':
      return <Crate def={def} />;
    case 'swing':
      return <Swing def={def} plat={plat} />;
    case 'seesaw':
      return <Built def={def} build={vox.seesawPlank} />;
    case 'none':
      return null;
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
          <SeesawBase />
        </group>
      )}
    </>
  );
});

export function PlatformViews({ sim }: { sim: GameSimulation }) {
  useWorldVersion(sim);
  return (
    <group>
      <BuildQueueRunner />
      {sim.platforms.map((p) => (
        <PlatformView key={p.def.id} plat={p} />
      ))}
    </group>
  );
}
