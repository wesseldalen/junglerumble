import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { fx } from '../effects/Particles';
import { windUniform } from '../materials';
import { BIOMES, biomeMix, mixColor, mixNum, type BiomeMix } from './biomes';

/** The biome blend at the camera, refreshed once per frame by `BiomeTracker` (rendered first). */
const mix: BiomeMix = biomeMix(0);

/** The 2D world around the track: a painted jungle panorama, soft lights and calm water in the pits. */

import backgroundUrl from '../../assets/background.jpg';

/** Texels per world metre for the water's pixel grid. */
const PPM = 20;
const WATER_Y = -3.6;
const PLANE_W = 90;
/** How fast the painting scrolls relative to the world (0 = fixed, 1 = with the track). */
const FACTOR = 0.08;
const IMAGE_ASPECT = 1536 / 576;
/** Horizontal position in the picture (0..1) shown at the start of a run. */
const START_U = 0.6;

/**
 * The painted jungle panorama (from ideas/background.png, stored as a smaller JPEG) behind everything. It fills the screen
 * height, scrolls slowly for depth and mirrors at its edges so it tiles endlessly without
 * seams. A light haze keeps it soft so the track and runners always read first; the low-res
 * pixel rendering gives it the same pixel look as the rest of the game.
 */
function Panorama() {
  const mesh = useRef<THREE.Mesh>(null!);
  const map = useLoader(THREE.TextureLoader, backgroundUrl);
  const mat = useMemo(() => {
    map.colorSpace = THREE.SRGBColorSpace;
    map.wrapS = THREE.MirroredRepeatWrapping;
    map.minFilter = THREE.LinearFilter;
    map.generateMipmaps = false;
    return new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: map },
        uOffset: { value: 0 },
        uRepeat: { value: 1 },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uHaze: { value: new THREE.Color(0.8, 0.86, 0.87) },
        uHazeAmt: { value: 0.22 },
        uSat: { value: 0.75 },
        uFoliage: { value: new THREE.Color() },
        uFoliageAmt: { value: 0 },
        uSkyTint: { value: new THREE.Color() },
        uSkyAmt: { value: 0 },
      },
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uOffset; uniform float uRepeat; varying vec2 vUv;
        uniform vec3 uTint; uniform vec3 uHaze; uniform float uHazeAmt; uniform float uSat;
        uniform vec3 uFoliage; uniform float uFoliageAmt; uniform vec3 uSkyTint; uniform float uSkyAmt;
        float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
        void main() {
          // Mirrored tiling along x.
          float u = vUv.x * uRepeat + uOffset;
          float m = mod(u, 2.0);
          u = m < 1.0 ? m : 2.0 - m;
          // Skip the outermost texel columns: they show as a light line at the mirror seam.
          u = mix(2.0 / 1536.0, 1.0 - 2.0 / 1536.0, u);
          vec3 c = texture2D(uMap, vec2(u, vUv.y)).rgb;
          // Push the picture back: less saturation, lower contrast and an atmospheric haze, so
          // the track and runners always read first.
          float l = luma(c);
          // Repaint the greenery (autumn leaves, snowy trees, pink blossom...) and the sky in
          // the biome's colours, keeping the picture's light and shade.
          float green = clamp((c.g - max(c.r, c.b)) * 6.0, 0.0, 1.0);
          float blue = clamp((c.b - max(c.r, c.g) + 0.02) * 5.0, 0.0, 1.0) * smoothstep(0.35, 0.6, vUv.y);
          c = mix(c, uFoliage * (l / max(luma(uFoliage), 0.05)), green * uFoliageAmt);
          c = mix(c, uSkyTint * (0.55 + l * 0.6) / max(luma(uSkyTint) * 1.1, 0.05), blue * uSkyAmt);
          l = luma(c);
          // The biome grades the picture: its own colour cast, saturation and haze.
          c = mix(vec3(l), c, uSat);
          c = mix(vec3(0.5), c, 0.88);
          c *= uTint;
          c = mix(c, uHaze, uHazeAmt);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
  }, [map]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ camera }) => {
    const cam = camera as THREE.OrthographicCamera;
    const viewH = (cam.top - cam.bottom) / cam.zoom;
    // Fill the screen height with a little room for gentle vertical parallax.
    const h = viewH * 1.12;
    const tileW = h * IMAGE_ASPECT;
    const w = Math.max(PLANE_W, ((cam.right - cam.left) / cam.zoom) * 1.2);
    mesh.current.scale.set(w, h, 1);
    mesh.current.position.set(cam.position.x, cam.position.y + viewH * 0.04 - (cam.position.y - 3) * 0.08, -90);
    mat.uniforms.uRepeat.value = w / tileW;
    // Centre the calm middle of the picture (mountains and waterfall) on screen at the start;
    // the slow scroll takes hundreds of metres to reach the mirrored edges.
    mat.uniforms.uOffset.value = (cam.position.x * FACTOR - w / 2) / tileW + START_U;
    const u = mat.uniforms;
    mixColor(u.uTint.value, mix, (b) => b.tint);
    mixColor(u.uHaze.value, mix, (b) => b.haze);
    u.uHazeAmt.value = mixNum(mix, (b) => b.hazeAmt);
    u.uSat.value = mixNum(mix, (b) => b.sat);
    mixColor(u.uFoliage.value, mix, (b) => b.foliage);
    u.uFoliageAmt.value = mixNum(mix, (b) => b.foliageAmt);
    mixColor(u.uSkyTint.value, mix, (b) => b.skyTint);
    u.uSkyAmt.value = mixNum(mix, (b) => b.skyAmt);
  });
  return (
    <mesh ref={mesh} material={mat} renderOrder={-10} frustumCulled={false}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
}

/** Calm water filling the pits: muted teal with a gently moving pixel crest. */
function WaterStrip() {
  const mesh = useRef<THREE.Mesh>(null!);
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uTop: { value: new THREE.Color() },
          uDeep: { value: new THREE.Color() },
          uCrest: { value: new THREE.Color() },
          uGlow: { value: 0 },
        },
        transparent: false,
        vertexShader: /* glsl */ `
          varying vec2 vW;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            vW = w.xy;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; uniform vec3 uTop; uniform vec3 uDeep; uniform vec3 uCrest; uniform float uGlow;
          varying vec2 vW;
          void main() {
            // Quantise to the texel grid so the water is pixel art too.
            vec2 p = floor(vW * ${PPM.toFixed(1)}) / ${PPM.toFixed(1)};
            float depth = ${WATER_Y.toFixed(2)} - p.y;
            float crest = 0.06 * sin(p.x * 1.3 + uTime * 1.2) + 0.04 * sin(p.x * 3.1 - uTime * 0.8);
            if (depth < crest - 0.05) discard;
            // Biome colours (water, swamp, lava), linear; converted to the output space below.
            vec3 col = mix(uTop, uDeep, clamp(depth / 2.0, 0.0, 1.0));
            if (depth < crest + 0.06) col = uCrest;
            // Lava (and glowing water) churns in slow, bright blotches.
            float churn = sin(p.x * 0.9 + uTime * 0.7) * sin(p.y * 2.3 - uTime * 0.5 + p.x * 0.4);
            col = mix(col, uCrest, uGlow * step(0.55, churn) * 0.6);
            // Slow, sparse glints
            float g = step(0.985, fract(sin(floor(p.x * 2.0) * 12.9898 + floor(p.y * 3.0) * 78.233) * 43758.5453 + uTime * 0.05));
            col += g * 0.08 * (1.0 - clamp(depth, 0.0, 1.0));
            gl_FragColor = vec4(col, 1.0);
            #include <colorspace_fragment>
          }`,
      }),
    [],
  );
  useFrame(({ camera }, dt) => {
    const u = mat.uniforms;
    u.uTime.value += dt;
    mixColor(u.uTop.value, mix, (b) => b.water[0]);
    mixColor(u.uDeep.value, mix, (b) => b.water[1]);
    mixColor(u.uCrest.value, mix, (b) => b.water[2]);
    u.uGlow.value = mixNum(mix, (b) => b.glow);
    mesh.current.position.set(camera.position.x, WATER_Y - 15 + 0.3, 3.5);
  });
  return (
    <mesh ref={mesh} material={mat} frustumCulled={false} renderOrder={2}>
      <planeGeometry args={[PLANE_W, 30]} />
    </mesh>
  );
}

/** Soft, even lighting for a side view: front faces fully lit, tops a touch brighter. */
function Lights() {
  const dir = useRef<THREE.DirectionalLight>(null!);
  const hemi = useRef<THREE.HemisphereLight>(null!);
  useFrame(({ camera }, dt) => {
    windUniform.value += dt;
    mixColor(hemi.current.color, mix, (b) => b.hemiSky);
    mixColor(hemi.current.groundColor, mix, (b) => b.hemiGround);
    hemi.current.intensity = mixNum(mix, (b) => b.hemi);
    mixColor(dir.current.color, mix, (b) => b.sun);
    dir.current.intensity = mixNum(mix, (b) => b.sunI);
    dir.current.position.set(camera.position.x - 6, camera.position.y + 14, 20);
    dir.current.target.position.set(camera.position.x, camera.position.y, 0);
    dir.current.target.updateMatrixWorld();
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={['#f4f1e4', '#8d9a84', 1.25]} />
      <directionalLight ref={dir} color="#fff4e0" intensity={1.5} />
    </>
  );
}

/**
 * Follows the camera through the biomes: updates the shared blend (read by the other backdrop
 * parts this frame) and the sky colour. Runs before them (lower priority runs first).
 */
function BiomeTracker() {
  const scene = useThree((s) => s.scene);
  const sky = useMemo(() => new THREE.Color('#b9cdd6'), []);
  useEffect(() => {
    scene.background = sky;
    scene.fog = null;
    return () => {
      scene.background = null;
    };
  }, [scene, sky]);
  useFrame(({ camera }) => {
    biomeMix(camera.position.x, mix);
    mixColor(sky, mix, (b) => b.sky);
  }, -1);
  return null;
}

/** Biome weather drifting through the view: snow, petals, embers, fireflies, sand... */
function Weather() {
  const carry = useRef({ a: 0, b: 0 });
  useFrame(({ camera }, dt) => {
    const cam = camera as THREE.OrthographicCamera;
    const halfW = (cam.right - cam.left) / cam.zoom / 2;
    const halfH = (cam.top - cam.bottom) / cam.zoom / 2;
    const step = Math.min(dt, 0.05);
    const emit = (theme: BiomeMix['a'], weight: number, slot: 'a' | 'b') => {
      const b = BIOMES[theme];
      if (!b.weather || weight <= 0) return;
      // Scale with the visible area so every screen size gets the same density.
      carry.current[slot] += b.rate * weight * step * (halfW / 12);
      while (carry.current[slot] >= 1) {
        carry.current[slot] -= 1;
        const falls = b.weather === 'snow' || b.weather === 'petal' || b.weather === 'autumn' || b.weather === 'leaf';
        const rises = b.weather === 'ember';
        const x = cam.position.x + (Math.random() * 2.4 - 1) * halfW;
        const y = falls ? cam.position.y + halfH * (0.6 + Math.random() * 0.5) : rises ? cam.position.y - halfH * (0.7 + Math.random() * 0.3) : cam.position.y + (Math.random() * 2 - 1) * halfH;
        const z = Math.random() * 4 - 1.5;
        if (b.weather === 'sand') fx.emit('sand', cam.position.x - halfW * 1.1, y, z, 1, { dirX: 1, spread: 0.3 });
        else fx.emit(b.weather, x, y, z, 1, { speedMul: 0.8 });
      }
    };
    emit(mix.a, 1 - mix.t, 'a');
    if (mix.b !== mix.a) emit(mix.b, mix.t, 'b');
  });
  return null;
}

/** Everything behind (and below) the track. Shared by the menu and gameplay. */
export function Backdrop() {
  return (
    <>
      <BiomeTracker />
      <Weather />
      <Lights />
      <Panorama />
      <WaterStrip />
    </>
  );
}
