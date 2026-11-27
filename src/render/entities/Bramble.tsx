import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { GameSimulation } from '../../game/GameSimulation';
import { createRng } from '../../game/math';
import { VoxelGrid, hash3, meshVoxels } from '../voxel/VoxelGrid';

/**
 * The Creeping Bramble: a towering wall of black, thorn-studded tendrils that writhe and lash
 * forward, dozens of glowing red eyes, and a pulsing red glow along its leading edge.
 * Its leading edge sits exactly at `sim.chase.x`.
 */

const TENDRIL = 0.2;
const TRUNK = 0.5;
/** Tendrils are split into horizontal bands that writhe independently. */
const BANDS = 8;
const TOP = 34;
const BOTTOM = -8;

interface Band {
  geo: THREE.BufferGeometry;
  /** Pivot (relative to the leading edge) the band swings around. */
  pivot: [number, number];
  phase: number;
}

let blocks: { bands: Band[]; trunk: THREE.BufferGeometry; eyes: [number, number, number, number][] } | null = null;

const BARK = [0x1a0d1c, 0x241226, 0x2e1530, 0x150a16];
const THORN = 0x8a7478;
const THORN_TIP = 0xc8203a;

function brambleBlocks() {
  if (blocks) return blocks;
  const rng = createRng(77);
  const grids = Array.from({ length: BANDS }, () => new VoxelGrid());
  const bandOf = (y: number) => Math.min(BANDS - 1, Math.max(0, Math.floor(((y - BOTTOM) / (TOP - BOTTOM)) * BANDS)));
  for (let i = 0; i < 90; i++) {
    // Thick curved tentacles lashing forward out of the wall, thinning towards a thorny tip.
    const y0 = rng.range(BOTTOM, TOP);
    const z0 = rng.range(-4, 2.6);
    const reach = rng.range(1, 4.5);
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-8, y0, z0),
      new THREE.Vector3(-4, y0 + rng.range(-2.5, 2.5), z0 + rng.range(-1, 1)),
      new THREE.Vector3(-1, y0 + rng.range(-2.5, 2.5), z0),
      new THREE.Vector3(reach - 1, y0 + rng.range(-2, 2), z0 + rng.range(-0.5, 0.5)),
    ]);
    const g = grids[bandOf(y0)];
    const r = rng.range(0.25, 0.65) / TENDRIL;
    const col = BARK[Math.floor(rng.next() * BARK.length)];
    const pts = curve.getPoints(48).map((p) => p.divideScalar(TENDRIL));
    for (let k = 0; k < pts.length; k++) {
      const p = pts[k];
      const t = k / pts.length;
      const rr = Math.max(0.5, r * (1 - t * 0.8));
      // Dark bark with faint purple veins
      g.ellipsoid(p.x, p.y, p.z, rr, rr, rr, (x, y, z) => (hash3(x, y, z, 3) > 0.93 ? 0x4a1d4e : col), t);
    }
    // Long pale thorns with blood-red tips
    for (let k = 0; k < 9; k++) {
      const t = rng.range(0.2, 1);
      const p = curve.getPoint(t).divideScalar(TENDRIL);
      const d = new THREE.Vector3(rng.range(-0.6, 1), rng.range(-1, 1), rng.range(-0.2, 1)).normalize();
      const base = Math.max(0.5, r * (1 - t * 0.8));
      const len = 3 + Math.floor(rng.next() * 3);
      for (let s = 1; s <= len; s++) g.set(p.x + d.x * (base + s), p.y + d.y * (base + s), p.z + d.z * (base + s), s === len ? THORN_TIP : THORN, 1);
    }
  }
  const bands: Band[] = grids.map((g, i) => {
    const pivotY = BOTTOM + ((i + 0.5) / BANDS) * (TOP - BOTTOM);
    const geo = meshVoxels(g, { size: TENDRIL, skipBack: true });
    geo.translate(8, -pivotY, 0);
    return { geo, pivot: [-8, pivotY], phase: i * 1.7 };
  });
  // A dark, jagged wall of trunk behind the tendrils
  const tg = new VoxelGrid();
  for (let i = 0; i < 30; i++) {
    const [x, y, z] = [rng.range(-22, -6), rng.range(BOTTOM, TOP), rng.range(-6, 2)].map((v) => v / TRUNK);
    tg.ellipsoid(x, y, z, rng.range(2.5, 5) / TRUNK, rng.range(2.5, 5) / TRUNK, rng.range(2, 3) / TRUNK, (xx, yy, zz) => (hash3(xx, yy, zz, 5) > 0.85 ? 0x2a1030 : 0x12081a), 0);
  }
  // Pairs of glowing eyes scattered through the wall (x, y, z, size)
  const eyes: [number, number, number, number][] = [];
  for (let i = 0; i < 12; i++) eyes.push([rng.range(-6.5, -2.8), -0.5 + i * 1.6 + rng.range(-0.4, 0.4), 3.6, rng.range(1.8, 2.8)]);
  blocks = { bands, trunk: meshVoxels(tg, { size: TRUNK, skipBack: true }), eyes };
  return blocks;
}

/** Soft red glow texture (horizontal falloff) for the leading edge. */
function glowTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 1;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 64, 0);
  g.addColorStop(0, 'rgba(255,40,60,0.0)');
  g.addColorStop(0.55, 'rgba(255,40,60,0.55)');
  g.addColorStop(1, 'rgba(255,40,60,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 1);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function Bramble({ sim }: { sim: GameSimulation }) {
  const g = useRef<THREE.Group>(null!);
  const bandRefs = useRef<(THREE.Mesh | null)[]>([]);
  const eyeRefs = useRef<(THREE.Group | null)[]>([]);
  const { data, mat, eyeMat, socketMat, fogMat, glowMat } = useMemo(() => {
    const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: new THREE.Color('#2a0410'), emissiveIntensity: 0.3 });
    return {
      data: brambleBlocks(),
      mat: material,
      eyeMat: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ff1020').multiplyScalar(1.5), toneMapped: false }),
      socketMat: new THREE.MeshBasicMaterial({ color: '#05020a' }),
      fogMat: new THREE.MeshBasicMaterial({ color: '#0c0410', transparent: true, opacity: 0.96, depthWrite: false }),
      glowMat: new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    };
  }, []);

  useFrame(({ clock }) => {
    const c = sim.chase;
    g.current.visible = c.enabled;
    if (!c.enabled) return;
    const t = clock.elapsedTime;
    // The whole wall surges forward and back a little, as if breathing.
    g.current.position.x = c.x + Math.sin(t * 1.6) * 0.35;
    // Tendril bands writhe out of phase.
    data.bands.forEach((b, i) => {
      const m = bandRefs.current[i];
      if (m) m.rotation.z = Math.sin(t * 1.3 + b.phase) * 0.05 + Math.sin(t * 3.1 + b.phase * 2) * 0.015;
    });
    // Eyes blink now and then.
    eyeRefs.current.forEach((e, i) => {
      if (e) e.scale.y = (Math.sin(t * 0.8 + i * 2.3) > 0.985 ? 0.1 : 1) * data.eyes[i][3];
    });
    // Pulsing menace
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
    mat.emissiveIntensity = 0.15 + pulse * 0.3;
    glowMat.opacity = 0.3 + pulse * 0.3;
  });

  return (
    <group ref={g}>
      {data.bands.map((b, i) => (
        <mesh key={i} ref={(m) => void (bandRefs.current[i] = m)} geometry={b.geo} material={mat} position={[b.pivot[0], b.pivot[1], 0]} userData={{ voxel: true }} />
      ))}
      <mesh geometry={data.trunk} material={mat} userData={{ voxel: true }} />
      {/* Dark mass filling everything behind the wall */}
      <mesh material={fogMat} position={[-22, 12, 0.5]}>
        <boxGeometry args={[34, 60, 8]} />
      </mesh>
      {/* Red glow behind the leading edge (the tendrils stand out against it) */}
      <mesh material={glowMat} position={[-1.5, 12, -4.5]}>
        <planeGeometry args={[8, 60]} />
      </mesh>
      {data.eyes.map(([x, y, z, s], i) => (
        <group key={i} ref={(e) => void (eyeRefs.current[i] = e)} position={[x, y, z]} scale={s}>
          {[-0.28, 0.28].map((dx) => (
            <group key={dx} position={[dx, 0, 0]} rotation={[0, 0, dx > 0 ? 0.35 : -0.35]}>
              <mesh material={socketMat} scale={[0.36, 0.22, 0.1]} position={[0, 0, -0.05]} userData={{ voxel: true }}>
                <boxGeometry />
              </mesh>
              <mesh material={eyeMat} scale={[0.26, 0.1, 0.1]} userData={{ voxel: true }}>
                <boxGeometry />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}
