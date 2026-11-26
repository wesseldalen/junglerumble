import { useFrame, useThree } from '@react-three/fiber';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { LevelDef, SectionTheme } from '../../game/level/types';
import { createRng } from '../../game/math';
import * as THREE_NS from 'three';
import { createSwayMaterial } from '../materials';

const decorMat = createSwayMaterial({ side: THREE_NS.DoubleSide });
const decorGlowMat = new THREE_NS.MeshBasicMaterial({ vertexColors: true, toneMapped: false });

/** Stylised waterfall: soft vertical bands of white and pale blue sliding downwards. */
const fallsUniforms = { uTime: { value: 0 } };
const fallsMat = new THREE_NS.ShaderMaterial({
  uniforms: { ...THREE_NS.UniformsUtils.clone(THREE_NS.UniformsLib.fog), uTime: fallsUniforms.uTime },
  fog: true,
  vertexShader: /* glsl */ `
    #include <common>
    #include <fog_pars_vertex>
    varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      vUv = uv;
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      vN = normalize(normalMatrix * normal);
      vV = -mvPosition.xyz;
      gl_Position = projectionMatrix * mvPosition;
      #include <fog_vertex>
    }`,
  fragmentShader: /* glsl */ `
    #include <common>
    #include <fog_pars_fragment>
    uniform float uTime; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
    void main() {
      float x = vUv.x * 9.0;
      float band = sin(x * 2.1 + sin(x * 0.7) * 2.0) * 0.5 + 0.5;
      float flow = fract(vUv.y * 3.0 + uTime * 0.9 + band * 0.6);
      float streak = smoothstep(0.55, 0.75, flow) * (1.0 - smoothstep(0.75, 0.95, flow));
      vec3 col = mix(vec3(0.55, 0.85, 0.98), vec3(0.95, 0.99, 1.0), band * 0.5 + streak * 0.6);
      float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
      col = mix(col, vec3(1.0), rim * 0.4 + smoothstep(0.12, 0.0, vUv.y) * 0.6);
      gl_FragColor = vec4(col, 1.0);
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
});
import { getGlowTexture } from '../textures';
import { Atmosphere } from './Atmosphere';
import { CHUNK_SIZE, buildDecorChunk, chunkStarts, type DecorChunk } from './decor';
import { Water } from './Water';

/**
 * Voxel scenery, built progressively: one chunk per frame, nearest to the camera first, so the
 * game starts instantly and the rest of the jungle fills in within a second or two.
 */
function DecorChunks({ level, density }: { level: LevelDef; density: number }) {
  const [chunks, setChunks] = useState<DecorChunk[]>([]);
  const pending = useRef<number[]>([]);
  const { camera } = useThree();
  useEffect(() => {
    pending.current = chunkStarts(level);
    setChunks([]);
  }, [level, density]);
  useEffect(
    () => () => {
      for (const c of chunks) for (const m of c.meshes) m.geo.dispose();
    },
    [chunks],
  );
  useFrame((_, dt) => {
    fallsUniforms.uTime.value += Math.min(dt, 0.1);
    if (!pending.current.length) return;
    const cx = camera.position.x;
    pending.current.sort((a, b) => Math.abs(a + CHUNK_SIZE / 2 - cx) - Math.abs(b + CHUNK_SIZE / 2 - cx));
    const x0 = pending.current.shift()!;
    const chunk = buildDecorChunk(level, x0, density);
    setChunks((prev) => [...prev, chunk]);
  });
  return (
    <group>
      {chunks.map((c) => (
        <group key={c.x0}>
          {c.meshes.map((m, i) => (
            <mesh key={i} geometry={m.geo} material={m.kind === 'glow' ? decorGlowMat : m.kind === 'falls' ? fallsMat : decorMat} receiveShadow={m.kind === 'solid'} />
          ))}
        </group>
      ))}
    </group>
  );
}

const FIREFLY_COLORS: Record<SectionTheme, string> = {
  entrance: '#fff6a0',
  mushroom: '#8affff',
  ruins: '#ffe28a',
  deep: '#b0ff6a',
  canopy: '#ffffff',
};

/** Thousands of drifting fireflies / pollen motes animated entirely on the GPU. */
function Motes({ level, count }: { level: LevelDef; count: number }) {
  const { geo, mat } = useMemo(() => {
    const rng = createRng(99);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const seed = new Float32Array(count);
    const c = new THREE.Color();
    const x0 = level.sections[0].startX - 20;
    const span = level.length - x0 + 20;
    for (let i = 0; i < count; i++) {
      const x = x0 + rng.next() * span;
      const sec = level.sections.find((s) => x >= s.startX && x < s.endX) ?? level.sections[level.sections.length - 1];
      const firefly = rng.chance(sec.theme === 'deep' || sec.theme === 'mushroom' ? 0.4 : 0.15);
      pos[i * 3] = x;
      pos[i * 3 + 1] = rng.range(-2, sec.theme === 'canopy' ? 24 : 16);
      pos[i * 3 + 2] = rng.range(-14, 5);
      c.set(firefly ? FIREFLY_COLORS[sec.theme] : '#ffffff').multiplyScalar(firefly ? 1.1 : 0.7);
      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;
      seed[i] = rng.next() * 100 + (firefly ? 0 : 1000);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uMap: { value: getGlowTexture() }, uScale: { value: 300 } },
      vertexShader: /* glsl */ `
        attribute vec3 color; attribute float seed;
        uniform float uTime; uniform float uScale;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          float s = mod(seed, 1000.0);
          bool pollen = seed >= 1000.0;
          vec3 p = position;
          p.x += sin(uTime * 0.4 + s) * 1.2 + (pollen ? uTime * 0.25 : 0.0);
          p.y += sin(uTime * 0.6 + s * 1.7) * 0.8 + (pollen ? sin(uTime * 0.2 + s) * 1.5 : 0.0);
          p.z += cos(uTime * 0.5 + s * 0.8) * 0.8;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float blink = pollen ? 0.6 : 0.5 + 0.5 * sin(uTime * 2.5 + s * 3.0);
          vAlpha = blink;
          vColor = color;
          gl_PointSize = (pollen ? 0.12 : 0.22) * uScale / -mv.z;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; varying vec3 vColor; varying float vAlpha;
        void main() {
          vec4 t = texture2D(uMap, gl_PointCoord);
          gl_FragColor = vec4(vColor, t.a * vAlpha);
        }`,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geo: g, mat: m };
  }, [level, count]);

  useFrame(({ size, viewport }, dt) => {
    mat.uniforms.uTime.value += dt;
    mat.uniforms.uScale.value = size.height * viewport.dpr * 0.9;
  });
  return <points geometry={geo} material={mat} frustumCulled={false} />;
}

/** All static scenery for a level. Shared by the menu backdrop and gameplay. */
export const JungleEnvironment = memo(function JungleEnvironment({ level, quality }: { level: LevelDef; quality: 'high' | 'low' }) {
  const high = quality === 'high';
  return (
    <>
      <Atmosphere level={level} shadows={high} />
      <Water level={level} />
      <DecorChunks level={level} density={high ? 1 : 0.6} />
      <Motes level={level} count={high ? 900 : 400} />
    </>
  );
});
