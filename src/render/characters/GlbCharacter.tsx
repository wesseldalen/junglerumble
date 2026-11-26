import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { soften } from '../softShading';
import type { ModelProps, Rig } from './types';

/**
 * Rigged .glb characters (public/models). The models ship without animation clips, so they are
 * driven by the same procedural animator as the built-in characters: the animator writes plain
 * rotations to proxy objects in the Rig, and every frame those rotations are applied to the
 * mapped bones *in model space* (pitch = swing forwards/back, roll = raise sideways), on top of
 * each bone's rest pose. That way one animator works for any skeleton, whatever its bone axes.
 */
export interface GlbConfig {
  url: string;
  /** Height the model is scaled to (metres; the collider is 1.4 m tall). */
  height: number;
  /** Extra yaw so the model faces +Z (the animator's forward). */
  yaw?: number;
  body?: string;
  head?: string;
  /** A left/right pair of leg bones (sides are detected from the rest pose). */
  legs?: [string, string];
  /** Arm bones, or the front legs of a four-legged character. */
  arms?: [string, string];
  /** Further leg pairs that copy the main legs' gait, alternating phase (crab-style). */
  extraLegs?: [string, string][];
  tail?: string[];
  /** How strongly each limb group follows the animator (bones are not cartoon pivots). */
  legScale?: number;
  armSwing?: number;
  armRaise?: number;
  /** Rest-pose correction for T-posed arms, in model space (radians): pitch (+ = back), roll (+ = up/out). */
  armRest?: [number, number];
  /** Swings T-posed arms forwards around the vertical axis (radians), e.g. a crab's claws. */
  armYaw?: number;
  headScale?: number;
  bodyScale?: number;
}

const softened = new WeakSet<THREE.Material>();

interface Driven {
  bone: THREE.Object3D;
  rest: THREE.Quaternion;
  /** Bone's rest orientation in model space. */
  world: THREE.Quaternion;
  worldInv: THREE.Quaternion;
}

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();

/** Applies a model-space rotation (from a proxy's Euler, scaled) to a bone on top of its rest pose. */
function drive(d: Driven, rot: THREE.Euler, kx: number, ky: number, kz: number, sign = 1, ox = 0, oz = 0, oy = 0) {
  _e.set(rot.x * kx * sign + ox, rot.y * ky + oy, rot.z * kz + oz, 'YXZ');
  _q.setFromEuler(_e);
  // Rotation R in model space → bone-local delta W⁻¹·R·W.
  _q.premultiply(d.worldInv).multiply(d.world);
  d.bone.quaternion.copy(d.rest).multiply(_q);
}

export function GlbCharacter({ rig, castShadow, config }: ModelProps & { config: GlbConfig }) {
  const { scene } = useGLTF(config.url);

  const model = useMemo(() => {
    const root = cloneSkinned(scene);
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = castShadow;
      mesh.receiveShadow = true;
      // Skinned bounds are computed from the bind pose; animation can move parts outside them.
      mesh.frustumCulled = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (softened.has(m)) continue;
        softened.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if ('roughness' in std) std.roughness = Math.max(std.roughness, 0.75);
        soften(m, 0.25);
        m.needsUpdate = true;
      }
    });

    // Normalise: feet on y = 0, centred, scaled to the target height.
    const box = new THREE.Box3().setFromObject(root, true);
    const size = box.getSize(new THREE.Vector3());
    const scale = config.height / Math.max(0.001, size.y);
    const centre = box.getCenter(new THREE.Vector3());
    root.position.set(-centre.x * scale, -box.min.y * scale, -centre.z * scale);
    root.scale.setScalar(scale);

    const rootInv = new THREE.Matrix4().copy(root.matrixWorld).invert();
    const find = (name?: string): Driven | null => {
      if (!name) return null;
      // GLTFLoader sanitises node names ("Spine.001" → "Spine001", "rig:Neck" → "rigNeck").
      const bone = root.getObjectByName(name) ?? root.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(name));
      if (!bone) {
        console.warn(`[GlbCharacter] bone "${name}" not found in ${config.url}`);
        return null;
      }
      const m = new THREE.Matrix4().multiplyMatrices(rootInv, bone.matrixWorld);
      const world = new THREE.Quaternion();
      m.decompose(new THREE.Vector3(), world, new THREE.Vector3());
      return { bone, rest: bone.quaternion.clone(), world, worldInv: world.clone().invert() };
    };
    /** Orders a pair as [left (+x), right (−x)] using the rest pose. */
    const pair = (names?: [string, string]) => {
      const a = find(names?.[0]);
      const b = find(names?.[1]);
      if (!a || !b) return [a, b] as const;
      const xa = new THREE.Vector3().setFromMatrixPosition(a.bone.matrixWorld).applyMatrix4(rootInv).x;
      const xb = new THREE.Vector3().setFromMatrixPosition(b.bone.matrixWorld).applyMatrix4(rootInv).x;
      return xa >= xb ? ([a, b] as const) : ([b, a] as const);
    };
    return {
      root,
      body: find(config.body),
      head: find(config.head),
      legs: pair(config.legs),
      arms: pair(config.arms),
      extra: (config.extraLegs ?? []).map((p) => pair(p)),
      tail: (config.tail ?? []).map((n) => find(n)),
    };
  }, [scene, config, castShadow]);

  // Proxies the animator writes to (they are never added to the scene).
  const proxies = useMemo(() => {
    const o = () => new THREE.Object3D();
    return { body: o(), head: o(), legs: [o(), o()], arms: [o(), o()], tail: (config.tail ?? []).map(o) };
  }, [config]);

  useLayoutEffect(() => {
    const r: Rig = rig;
    r.body = proxies.body;
    r.head = proxies.head;
    r.legs = proxies.legs;
    r.arms = proxies.arms;
    r.tail = proxies.tail;
    r.eyes = [];
    r.ears = [];
  }, [rig, proxies]);

  useFrame(() => {
    const ls = config.legScale ?? 0.8;
    const as = config.armSwing ?? 0.7;
    const ar = config.armRaise ?? 0.35;
    const hs = config.headScale ?? 1;
    const bs = config.bodyScale ?? 0.6;
    if (model.body) drive(model.body, proxies.body.rotation, bs, bs, bs);
    if (model.head) drive(model.head, proxies.head.rotation, hs, hs, hs);
    model.legs.forEach((d, i) => d && drive(d, proxies.legs[i].rotation, ls, 0, 0));
    const [rp, rr] = config.armRest ?? [0, 0];
    // Index 0 is the left (+x) side: rolling it "up/out" is +z, the right side mirrors.
    const side = (i: number) => (i === 0 ? 1 : -1);
    model.arms.forEach((d, i) => d && drive(d, proxies.arms[i].rotation, as, 0, ar, 1, rp, side(i) * rr, -side(i) * (config.armYaw ?? 0)));
    // Extra leg pairs alternate phase pair by pair for a scuttling gait.
    model.extra.forEach((p, k) => p.forEach((d, i) => d && drive(d, proxies.legs[i].rotation, ls * 0.8, 0, 0, k % 2 ? 1 : -1)));
    model.tail.forEach((d, i) => d && drive(d, proxies.tail[i].rotation, 1, 1, 0));
    // Body bob from the animator moves the whole model.
    model.root.parent?.position.set(0, proxies.body.position.y, 0);
  });

  return (
    <group rotation-y={config.yaw ?? 0}>
      <group>
        <primitive object={model.root} />
      </group>
    </group>
  );
}
