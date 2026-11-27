import type * as THREE from 'three';
import { VoxelGrid, jitter, meshVoxels } from '../../voxel/VoxelGrid';
import { voxelMat } from '../../voxel/materials';
import type { ModelProps } from '../types';

/**
 * Block-character kit. Characters are sculpted in voxel units (1 unit = U metres) as separate
 * parts (legs, body, arms, head, eyes, ears, tail segments), each meshed around its own pivot so
 * the shared animator can swing them.
 */
export const U = 0.05;

export type V3 = [number, number, number];
type Build = (g: VoxelGrid) => void;

/** Meshes a part; voxel (0, 0, 0) is centred on the part's pivot. */
export function part(build: Build, offset: V3 = [0, 0, 0]): THREE.BufferGeometry {
  const g = new VoxelGrid();
  build(g);
  return meshVoxels(g, { size: U, origin: [offset[0] * U, offset[1] * U, offset[2] * U], ao: 0.9 });
}

/** Fur / scale texture: base colour with a stable per-voxel brightness jitter. */
export const fur = (c: number, amt = 0.07, seed = 0) => (x: number, y: number, z: number) => jitter(c, x, y, z, amt, seed);

export interface TailSeg {
  geo: THREE.BufferGeometry;
  /** Where the next segment attaches, relative to this segment's pivot (voxel units). */
  next: V3;
}

export interface Side<T> {
  /** Index 0 = the character's left (+x), 1 = right (-x). */
  0: T;
  1: T;
}

export interface CharacterVoxels {
  leg: [THREE.BufferGeometry, THREE.BufferGeometry];
  /** Left hip pivot; the right one is mirrored. */
  hip: V3;
  body: THREE.BufferGeometry;
  /** Body pivot (above the hips). */
  bodyAt: V3;
  arm: [THREE.BufferGeometry, THREE.BufferGeometry];
  /** Left shoulder, relative to the body pivot. */
  shoulder: V3;
  head: THREE.BufferGeometry;
  /** Neck pivot, relative to the body pivot. */
  neck: V3;
  eye: [THREE.BufferGeometry, THREE.BufferGeometry];
  /** Left eye centre, relative to the head pivot. */
  eyeAt: V3;
  ear?: [THREE.BufferGeometry, THREE.BufferGeometry];
  earAt?: V3;
  /** Tail root, relative to the body pivot. */
  tailAt: V3;
  tail: TailSeg[];
}

const m = (v: V3, s = 1): V3 => [v[0] * U * s, v[1] * U, v[2] * U];

/** Turns a voxel character into a rigged object tree for the shared animator. */
export function VoxelCharacter({ def, rig, castShadow }: ModelProps & { def: CharacterVoxels }) {
  const sides = [1, -1] as const;
  const tail = (i: number): React.ReactNode => {
    if (i >= def.tail.length) return null;
    const seg = def.tail[i];
    return (
      <group ref={(o) => void (rig.tail[i] = o)}>
        <mesh geometry={seg.geo} material={voxelMat} castShadow={castShadow} />
        <group position={m(seg.next)}>{tail(i + 1)}</group>
      </group>
    );
  };
  return (
    <group>
      {sides.map((s, i) => (
        <group key={s} ref={(o) => void (rig.legs[i] = o)} position={m(def.hip, s)}>
          <mesh geometry={def.leg[i]} material={voxelMat} castShadow={castShadow} />
        </group>
      ))}
      <group ref={(o) => void (rig.body = o)} position={m(def.bodyAt)}>
        <mesh geometry={def.body} material={voxelMat} castShadow={castShadow} />
        {sides.map((s, i) => (
          <group key={s} ref={(o) => void (rig.arms[i] = o)} position={m(def.shoulder, s)}>
            <mesh geometry={def.arm[i]} material={voxelMat} castShadow={castShadow} />
          </group>
        ))}
        <group position={m(def.tailAt)}>{tail(0)}</group>
        <group ref={(o) => void (rig.head = o)} position={m(def.neck)}>
          <mesh geometry={def.head} material={voxelMat} castShadow={castShadow} />
          {sides.map((s, i) => (
            <group key={s} ref={(o) => void (rig.eyes[i] = o)} position={m(def.eyeAt, s)}>
              <mesh geometry={def.eye[i]} material={voxelMat} />
            </group>
          ))}
          {def.ear &&
            def.earAt &&
            sides.map((s, i) => (
              <group key={s} ref={(o) => void (rig.ears[i] = o)} position={m(def.earAt!, s)}>
                <mesh geometry={def.ear![i]} material={voxelMat} castShadow={castShadow} />
              </group>
            ))}
        </group>
      </group>
    </group>
  );
}

/** Memoises a character's voxel build (built on first use, shared by every instance). */
export function lazyDef(build: () => CharacterVoxels) {
  let def: CharacterVoxels | null = null;
  return () => (def ??= build());
}

/** Draws a 1-voxel line from a to b (whiskers, claws, stripes). */
export function strand(g: VoxelGrid, a: V3, b: V3, c: number) {
  const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), Math.abs(b[2] - a[2]));
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    g.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, c);
  }
}

/** Cartoon eye, one block deep: a 2×2 dark pupil with a glint, or a 3×3 coloured iris with a round or slit pupil. */
export function eyeGeo(side: 1 | -1, pupil: number, iris?: number, slit = false) {
  if (iris !== undefined)
    return part((g) => {
      g.box(-1, -1, 0, 1, 1, 0, iris);
      if (slit) g.box(0, -1, 0, 0, 1, 0, pupil);
      else g.set(0, 0, 0, pupil);
      g.set(-side, 1, 0, 0xffffff);
    });
  return part(
    (g) => {
      g.box(0, 0, 0, 1, 1, 0, pupil);
      g.set(side > 0 ? 0 : 1, 1, 0, 0xffffff);
      g.set(side > 0 ? 1 : 0, 0, 0, 0x2c2a40);
    },
    [-0.5, -0.5, 0],
  );
}
