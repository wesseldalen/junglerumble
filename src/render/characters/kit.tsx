import * as THREE from 'three';
import { applySoftShading, soften } from '../softShading';
import type { Rig } from './types';

/**
 * Character modelling kit: high-resolution shapes with colour patterns painted smoothly into the
 * surface (instead of stacking spheres), a soft fur material, and glossy cartoon eyes.
 */

const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export { smooth };

/** Colour pattern: given a unit-sphere point (also its normal), return [colour, weight] layers. */
export type Pattern = (p: THREE.Vector3) => THREE.Color;

/** Mix colour layers: `layers` are [colour, amount 0..1] applied in order over `base`. */
export function layer(base: string, ...layers: [string, number][]) {
  const c = new THREE.Color(base);
  const tmp = new THREE.Color();
  for (const [col, amt] of layers) if (amt > 0) c.lerp(tmp.set(col), Math.min(1, amt));
  return c;
}

/**
 * Unit sphere (optionally pear-shaped: wider at the bottom) whose vertex colours come from
 * `pattern`, evaluated on the undeformed unit-sphere position.
 */
export function paintedSphere(pattern: Pattern, opts: { pear?: number; segments?: number } = {}) {
  const segs = opts.segments ?? 48;
  const g = new THREE.SphereGeometry(1, segs, Math.round(segs * 0.7));
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    const c = pattern(p);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    if (opts.pear) {
      // Widen the lower half, narrow the top: a soft pear / bean body.
      const k = 1 + opts.pear * -p.y;
      pos.setXYZ(i, p.x * k, p.y, p.z * k);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}

export const solid = (color: string): Pattern => {
  const c = new THREE.Color(color);
  return () => c.clone();
};

/**
 * Soft fur: sheen for the velvety rim light, high roughness, and a fine strand-like relief
 * from object-space noise stretched along the body (subtle, not individual hairs).
 */
function reliefMaterial(m: THREE.MeshPhysicalMaterial, freq: string, strength: number) {
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vObj;
        float fh(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
        float fn(vec3 p) {
          vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(fh(i), fh(i + vec3(1,0,0)), f.x), mix(fh(i + vec3(0,1,0)), fh(i + vec3(1,1,0)), f.x), f.y),
                     mix(mix(fh(i + vec3(0,0,1)), fh(i + vec3(1,0,1)), f.x), mix(fh(i + vec3(0,1,1)), fh(i + vec3(1,1,1)), f.x), f.y), f.z);
        }`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          // Strands: noise stretched along y gives soft streaks in the fur.
          float hgt = ${freq};
          vec3 dpdx = dFdx(-vViewPosition);
          vec3 dpdy = dFdy(-vViewPosition);
          vec3 r1 = cross(dpdy, normal);
          vec3 r2 = cross(normal, dpdx);
          float det = dot(dpdx, r1);
          vec3 grad = sign(det) * (dFdx(hgt) * r1 + dFdy(hgt) * r2);
          normal = normalize(abs(det) * normal - grad * ${strength});
        }`,
      );
    applySoftShading(shader, 0.3);
  };
  m.customProgramCacheKey = () => freq;
  return m;
}

export const furMaterial = reliefMaterial(
  new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.8, sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color('#c8a888') }),
  'fn(vObj * vec3(70.0, 14.0, 70.0)) * 0.7 + fn(vObj * vec3(150.0, 30.0, 150.0)) * 0.3',
  0.0015,
);

/** Reptile skin: satin finish with a pebbly scale relief (squared noise gives rounded bumps). */
export const scaleMaterial = reliefMaterial(
  new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.4 }),
  'pow(fn(vObj * 34.0), 2.0) * 0.8 + fn(vObj * 90.0) * 0.2',
  0.0025,
);

/** Smooth non-fur parts (bills, noses, claws): same painted colours, glossier. */
export const glossMaterial = soften(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.35 }));

const eyeMat = new THREE.MeshPhysicalMaterial({ color: '#120c08', roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
const highlightMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff').multiplyScalar(1.4), toneMapped: false });
const hiSphere = new THREE.SphereGeometry(1, 32, 24);
export { hiSphere };

/** Big glossy dark oval eye with two catch-lights; registered on the rig so it can blink. */
export function GlossyEye({ rig, index, position, size, rotation = [0, 0, 0] }: { rig: Rig; index: number; position: [number, number, number]; size: number; rotation?: [number, number, number] }) {
  return (
    <group ref={(o) => void (rig.eyes[index] = o)} position={position} rotation={rotation}>
      <mesh geometry={hiSphere} material={eyeMat} scale={[size * 0.85, size * 1.1, size * 0.55]} />
      <mesh geometry={hiSphere} material={highlightMat} position={[size * 0.28, size * 0.42, size * 0.42]} scale={size * 0.22} />
      <mesh geometry={hiSphere} material={highlightMat} position={[-size * 0.25, -size * 0.38, size * 0.45]} scale={size * 0.09} />
    </group>
  );
}

/** A painted, scaled shape. */
export function Part({ geo, at = [0, 0, 0], scale, rotation = [0, 0, 0], gloss = false, material, castShadow = true }: { geo: THREE.BufferGeometry; at?: [number, number, number]; scale: [number, number, number] | number; rotation?: [number, number, number]; gloss?: boolean; material?: THREE.Material; castShadow?: boolean }) {
  return <mesh geometry={geo} material={material ?? (gloss ? glossMaterial : furMaterial)} position={at} rotation={rotation} scale={scale} castShadow={castShadow} receiveShadow />;
}

/** Short chunky limb: a capsule hanging down from the pivot, with a rounded paw/foot. */
export function capsule(radius: number, length: number, pattern: Pattern) {
  const g = new THREE.CapsuleGeometry(radius, Math.max(0.001, length - radius * 2), 8, 20);
  g.translate(0, -length / 2, 0);
  const pos = g.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    // Pattern gets a normalised coordinate: y from 0 (pivot) to -1 (tip)
    const c = pattern(new THREE.Vector3(p.x / radius, p.y / length, p.z / radius));
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return g;
}
