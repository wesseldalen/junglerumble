import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { getGlowTexture } from '../textures';

export type ParticleKind =
  | 'dust'
  | 'leaf'
  | 'sparkle'
  | 'spore'
  | 'splash'
  | 'debris'
  | 'thorn'
  // Biome weather and footsteps
  | 'snow'
  | 'petal'
  | 'autumn'
  | 'ember'
  | 'firefly'
  | 'sand'
  | 'mote'
  | 'splashlet'
  | 'moondust'
  | 'ash'
  | 'sprinkle';

interface Spec {
  colors: string[];
  size: [number, number];
  life: [number, number];
  speed: [number, number];
  gravity: number;
  drag: number;
  up: number;
  additive: boolean;
  /** Side-to-side flutter (falling leaves, petals, snow). */
  flutter?: number;
}

const SPECS: Record<ParticleKind, Spec> = {
  dust: { colors: ['#d8c8a8', '#bfae8c', '#e8dcc0'], size: [0.25, 0.5], life: [0.35, 0.7], speed: [1, 3.5], gravity: -1, drag: 3, up: 0.6, additive: false },
  leaf: { colors: ['#5fc443', '#78d050', '#4caf3a', '#9ae070'], size: [0.14, 0.24], life: [0.6, 1.2], speed: [1.5, 3.5], gravity: 4, drag: 2.5, up: 3, additive: false, flutter: 6 },
  sparkle: { colors: ['#fff6a0', '#ffd24a', '#ffffff'], size: [0.15, 0.35], life: [0.35, 0.8], speed: [2, 6], gravity: 2, drag: 3, up: 1, additive: true },
  spore: { colors: ['#b6ff5a', '#8aff4a', '#d8ff9a'], size: [0.25, 0.45], life: [0.6, 1.2], speed: [1, 3], gravity: -0.8, drag: 1.5, up: 1.5, additive: true },
  splash: { colors: ['#bff4ff', '#8ad8e8', '#ffffff'], size: [0.18, 0.35], life: [0.4, 0.8], speed: [3, 7], gravity: 18, drag: 0.5, up: 7, additive: false },
  debris: { colors: ['#8a8474', '#6a665a', '#a49c86'], size: [0.15, 0.32], life: [0.5, 1.0], speed: [3, 7], gravity: 22, drag: 0.5, up: 5, additive: false },
  thorn: { colors: ['#4a2466', '#7a3a9a', '#2b1238'], size: [0.2, 0.4], life: [0.5, 1], speed: [2, 6], gravity: 10, drag: 1, up: 3, additive: false },
  snow: { colors: ['#ffffff', '#f0f6ff', '#e0ecf8'], size: [0.22, 0.38], life: [4, 6], speed: [0.2, 0.8], gravity: 1.4, drag: 1.6, up: 0, additive: false, flutter: 3 },
  petal: { colors: ['#ffb6d6', '#ff8fc0', '#ffd0e4', '#ffffff'], size: [0.24, 0.36], life: [3, 5], speed: [0.6, 1.6], gravity: 1.2, drag: 1.4, up: 0.5, additive: false, flutter: 5 },
  autumn: { colors: ['#e0702a', '#c8482a', '#f0a040', '#d89030'], size: [0.26, 0.4], life: [3, 5], speed: [0.6, 1.8], gravity: 1.6, drag: 1.4, up: 0.5, additive: false, flutter: 6 },
  ember: { colors: ['#ff8a3a', '#ffb040', '#ff5a1a'], size: [0.2, 0.34], life: [2, 3.5], speed: [0.3, 1], gravity: -1.2, drag: 1.2, up: 0.5, additive: true, flutter: 2 },
  firefly: { colors: ['#e8ff8a', '#fff2a0', '#9ff8ff'], size: [0.3, 0.5], life: [3, 5], speed: [0.2, 0.6], gravity: 0, drag: 0.6, up: 0.2, additive: true, flutter: 2 },
  sand: { colors: ['#e8cf94', '#dcc286', '#f4e0ac'], size: [0.16, 0.26], life: [2, 3], speed: [2.5, 4.5], gravity: 0.6, drag: 0.4, up: 0.4, additive: false },
  mote: { colors: ['#c49cff', '#7fe3ff', '#ffffff'], size: [0.26, 0.42], life: [2, 3.5], speed: [0.2, 0.7], gravity: -0.4, drag: 1, up: 0.3, additive: true },
  moondust: { colors: ['#d8d8e0', '#b8b8c4', '#f0f0f8'], size: [0.14, 0.26], life: [2.5, 4], speed: [0.2, 0.6], gravity: -0.15, drag: 0.6, up: 0.4, additive: false },
  ash: { colors: ['#5a4a46', '#3a302e', '#7a6a64', '#ff8a3a'], size: [0.16, 0.3], life: [4, 6], speed: [0.2, 0.7], gravity: 1.1, drag: 1.4, up: 0, additive: false, flutter: 3 },
  sprinkle: { colors: ['#ff4a8a', '#8ad8ff', '#fff27a', '#7ae8a0', '#b48cff', '#ffffff'], size: [0.16, 0.26], life: [3, 5], speed: [0.4, 1.2], gravity: 1.6, drag: 1.3, up: 0.4, additive: false, flutter: 4 },
  splashlet: { colors: ['#8ea86a', '#a8bc84', '#6e8a4a'], size: [0.12, 0.22], life: [0.3, 0.6], speed: [1, 2.5], gravity: 12, drag: 1, up: 3, additive: false },
};

const MAX = 900;
const UPLOADED = ['position', 'color', 'size', 'alpha', 'additive'];

class ParticlePool {
  readonly pos = new Float32Array(MAX * 3);
  readonly col = new Float32Array(MAX * 3);
  readonly size = new Float32Array(MAX);
  readonly alpha = new Float32Array(MAX);
  readonly add = new Float32Array(MAX);
  private vel = new Float32Array(MAX * 3);
  private life = new Float32Array(MAX);
  private maxLife = new Float32Array(MAX);
  private baseSize = new Float32Array(MAX);
  private kind: ParticleKind[] = new Array(MAX).fill('dust');
  private cursor = 0;
  private tmp = new THREE.Color();
  /** Live particles after the last update (nothing to upload while zero). */
  live = 0;

  emit(kind: ParticleKind, x: number, y: number, z: number, count: number, opts: { dirX?: number; spread?: number; speedMul?: number } = {}) {
    const s = SPECS[kind];
    const spread = opts.spread ?? Math.PI * 2;
    const baseAngle = opts.dirX !== undefined ? (opts.dirX > 0 ? 0 : Math.PI) : 0;
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX;
      const a = baseAngle + (Math.random() - 0.5) * spread;
      const sp = (s.speed[0] + Math.random() * (s.speed[1] - s.speed[0])) * (opts.speedMul ?? 1);
      this.pos[i * 3] = x + (Math.random() - 0.5) * 0.3;
      this.pos[i * 3 + 1] = y + Math.random() * 0.2;
      this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * 0.6;
      this.vel[i * 3] = Math.cos(a) * sp;
      this.vel[i * 3 + 1] = Math.abs(Math.sin(a)) * sp * 0.5 + s.up * Math.random();
      this.vel[i * 3 + 2] = (Math.random() - 0.5) * sp * 0.6;
      const life = s.life[0] + Math.random() * (s.life[1] - s.life[0]);
      this.life[i] = life;
      this.maxLife[i] = life;
      this.baseSize[i] = s.size[0] + Math.random() * (s.size[1] - s.size[0]);
      this.tmp.set(s.colors[Math.floor(Math.random() * s.colors.length)]);
      if (s.additive) this.tmp.multiplyScalar(2);
      this.col[i * 3] = this.tmp.r;
      this.col[i * 3 + 1] = this.tmp.g;
      this.col[i * 3 + 2] = this.tmp.b;
      this.add[i] = s.additive ? 1 : 0;
      this.kind[i] = kind;
    }
    this.live += count;
  }

  update(dt: number) {
    if (this.live === 0) return false;
    let live = 0;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      const s = SPECS[this.kind[i]];
      this.life[i] -= dt;
      live++;
      const t = 1 - this.life[i] / this.maxLife[i];
      const drag = Math.exp(-s.drag * dt);
      this.vel[i * 3] *= drag;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag - s.gravity * dt;
      this.vel[i * 3 + 2] *= drag;
      if (s.flutter) this.vel[i * 3] += Math.sin(t * 12 + i) * dt * s.flutter;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const grow = this.kind[i] === 'dust' || this.kind[i] === 'spore' ? 1 + t * 1.2 : 1 - t * 0.4;
      this.size[i] = this.baseSize[i] * grow;
      this.alpha[i] = Math.min(1, (1 - t) * 1.6) * (t < 0.08 ? t / 0.08 : 1);
    }
    // Run once more after the last one dies so its zeroed alpha is uploaded.
    this.live = live;
    return true;
  }

  clear() {
    this.life.fill(0);
    this.alpha.fill(0);
    this.live = 1;
  }
}

/** Global particle emitter used by gameplay effect listeners. */
export const fx = new ParticlePool();

export function ParticleRenderer() {
  const { geo, mat } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(fx.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(fx.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(fx.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('alpha', new THREE.BufferAttribute(fx.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('additive', new THREE.BufferAttribute(fx.add, 1).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: getGlowTexture() }, uScale: { value: 400 } },
      vertexShader: /* glsl */ `
        attribute vec3 color; attribute float size; attribute float alpha; attribute float additive;
        uniform float uScale; varying vec3 vColor; varying float vAlpha; varying float vAdd;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = alpha > 0.0 ? size * uScale / -mv.z : 0.0;
          vColor = color; vAlpha = alpha; vAdd = additive;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec3 vColor; varying float vAlpha; varying float vAdd;
        void main() {
          // Solid particles are little blocks (lit top, shaded bottom edge); additive ones stay soft and glowy.
          if (vAdd > 0.5) {
            vec4 t = texture2D(uMap, gl_PointCoord);
            if (t.a < 0.02) discard;
            gl_FragColor = vec4(vColor, t.a * vAlpha);
            return;
          }
          vec2 p = gl_PointCoord;
          float k = p.y < 0.22 ? 1.18 : p.y > 0.78 || p.x > 0.8 ? 0.78 : 1.0;
          gl_FragColor = vec4(vColor * k, vAlpha);
        }`,
      transparent: true,
      depthWrite: false,
    });
    return { geo: g, mat: m };
  }, []);

  useFrame(({ size, viewport }, dt) => {
    mat.uniforms.uScale.value = size.height * viewport.dpr * 0.9;
    // Skip the buffer uploads entirely while no particle is alive.
    if (!fx.update(Math.min(dt, 0.05))) return;
    for (const k of UPLOADED) geo.attributes[k].needsUpdate = true;
  });

  return <points geometry={geo} material={mat} frustumCulled={false} renderOrder={5} />;
}
