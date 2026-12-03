import * as THREE from 'three';
import type { SectionTheme } from '../game/level/types';
import { getTexture } from './textures';
import { applySoftShading, soften } from './softShading';

/**
 * Shared material library. Materials are created once and reused by every mesh, which keeps
 * shader programs and GPU state changes to a minimum.
 */
const cache = new Map<string, THREE.Material>();

function cached<T extends THREE.Material>(key: string, make: () => T): T {
  let m = cache.get(key) as T | undefined;
  if (!m) {
    m = make();
    if (!(m instanceof THREE.MeshBasicMaterial)) soften(m);
    cache.set(key, m);
  }
  return m;
}

export const GRASS_COLORS: Record<SectionTheme, string> = {
  entrance: '#6fcf3f',
  mushroom: '#47b98c',
  ruins: '#86b24a',
  deep: '#3f9a4c',
  canopy: '#86d84a',
  blossom: '#8cc97a',
  autumn: '#d9903e',
  swamp: '#6e8a4a',
  savanna: '#d6c060',
  desert: '#e8cf94',
  crystal: '#7fb8a8',
  frost: '#eef3f8',
  volcano: '#5e524c',
  night: '#4e8a7a',
  lunar: '#c4c4cc',
  glacier: '#f2f8ff',
  magma: '#3c3030',
  candy: '#ff9ccf',
};

export const mats = {
  dirt: () => cached('dirt', () => new THREE.MeshStandardMaterial({ map: getTexture('dirt'), roughness: 1 })),
  grass: (theme: SectionTheme) =>
    cached(`grass-${theme}`, () => new THREE.MeshStandardMaterial({ map: getTexture('moss'), color: GRASS_COLORS[theme], roughness: 0.9 })),
  stone: () => cached('stone', () => new THREE.MeshStandardMaterial({ map: getTexture('stone'), roughness: 0.85 })),
  ruin: () => cached('ruin', () => new THREE.MeshStandardMaterial({ map: getTexture('ruin'), roughness: 0.9 })),
  planks: () => cached('planks', () => new THREE.MeshStandardMaterial({ map: getTexture('planks'), roughness: 0.8 })),
  bark: () => cached('bark', () => new THREE.MeshStandardMaterial({ map: getTexture('bark'), roughness: 0.95 })),
  vertex: (roughness = 0.85) =>
    cached(`vertex-${roughness}`, () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness })),
  rope: () => cached('rope', () => new THREE.MeshStandardMaterial({ color: '#c9a66b', roughness: 1 })),
  leaf: (color = '#4caf3a') =>
    cached(`leaf-${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.65, side: THREE.DoubleSide })),
  flat: (color: string, roughness = 0.75) =>
    cached(`flat-${color}-${roughness}`, () => new THREE.MeshStandardMaterial({ color, roughness })),
  // Satin, not glassy: controlled highlights for eyes, shells and painted toys.
  shiny: (color: string) =>
    cached(`shiny-${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.42 })),
  // Toy "metal": a soft painted finish, no mirror reflections.
  metal: (color: string) =>
    cached(`metal-${color}`, () => new THREE.MeshStandardMaterial({ color, roughness: 0.5, metalness: 0.25 })),
  /** Unlit, bloom-friendly glow. Colours above 1.0 bloom when post-processing is on. */
  glow: (color: string, intensity = 2) =>
    cached(`glow-${color}-${intensity}`, () => {
      const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false });
      return m;
    }),
  emissive: (color: string, emissive: string, intensity = 1.5) =>
    cached(`emissive-${color}-${emissive}-${intensity}`, () => new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: 0.5 })),
};

/** Shared time uniform for all wind-swayed materials. */
export const windUniform = { value: 0 };

/**
 * Vertex-coloured standard material whose vertices sway with a per-vertex `sway` weight.
 * Decor geometry is baked in world space, so `position` is already the world position.
 */
export function createSwayMaterial(opts: { flat?: boolean; side?: THREE.Side } = {}) {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.82,
    flatShading: opts.flat ?? false,
    side: opts.side ?? THREE.FrontSide,
  });
  m.onBeforeCompile = (shader) => {
    applySoftShading(shader);
    shader.uniforms.uWind = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float sway;\nuniform float uWind;',
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float wPhase = uWind * 1.3 + position.x * 0.35 + position.z * 0.21;
        transformed.x += sin(wPhase) * sway * 0.05;
        transformed.z += cos(wPhase * 0.8) * sway * 0.03;
        transformed.y += sin(wPhase * 1.7) * sway * 0.01;`,
      );
  };
  return m;
}
