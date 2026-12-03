import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { fx } from '../effects/Particles';
import { windUniform } from '../materials';
import { activeWorld } from '../../game/level/worlds';
import { BIOMES, biomeMix, mixColor, mixNum, type BiomeMix } from './biomes';
import { SKIES } from './skies';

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
    // Other worlds have their own skies (SkyScape).
    mesh.current.visible = activeWorld.id === 'jungle';
    if (!mesh.current.visible) return;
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

/**
 * The sky and distant land of the worlds beyond the jungle (see skies.ts), drawn in one shader:
 * gradient, stars, a sun or planet, aurora, drifting clouds and three parallax hill layers.
 */
function SkyScape() {
  const mesh = useRef<THREE.Mesh>(null!);
  const mat = useMemo(() => {
    const v3 = () => ({ value: new THREE.Color() });
    return new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uCamX: { value: 0 },
        uSize: { value: new THREE.Vector2(90, 15) },
        uViewW: { value: 23 },
        uTop: v3(),
        uBottom: v3(),
        uStars: { value: 0 },
        uBody: { value: new THREE.Vector4() },
        uBodyKind: { value: 0 },
        uBodyA: v3(),
        uBodyB: v3(),
        uAurora: { value: 0 },
        uAuroraC: v3(),
        uClouds: { value: 0 },
        uCloudC: v3(),
        uLayerC: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
        uLayerCap: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
        // base, amp, shape, speed
        uLayer: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
      },
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; uniform float uCamX; uniform vec2 uSize; uniform float uViewW;
        uniform vec3 uTop; uniform vec3 uBottom; uniform float uStars;
        uniform vec4 uBody; uniform float uBodyKind; uniform vec3 uBodyA; uniform vec3 uBodyB;
        uniform float uAurora; uniform vec3 uAuroraC; uniform float uClouds; uniform vec3 uCloudC;
        uniform vec3 uLayerC[3]; uniform vec3 uLayerCap[3]; uniform vec4 uLayer[3];
        varying vec2 vUv;
        float hash(float n) { return fract(sin(n) * 43758.5453); }
        float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        float vn(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(hash(i), hash(i + 1.0), f); }
        float vn2(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
        }
        float fbm(vec2 p) { return 0.55 * vn2(p) + 0.3 * vn2(p * 2.1 + 3.1) + 0.15 * vn2(p * 4.3 + 7.7); }
        // Skyline height (0..1) of a layer shape at x (metres).
        float profile(float x, float shape, out float glow) {
          glow = 0.0;
          if (shape < 0.5) return 0.55 * vn(x * 0.035) + 0.3 * vn(x * 0.09 + 7.0) + 0.15 * vn(x * 0.21 + 3.0);
          if (shape < 1.5) {
            float r = 1.0 - abs(2.0 * vn(x * 0.03) - 1.0);
            return 0.75 * r * r + 0.25 * vn(x * 0.16 + 5.0);
          }
          if (shape < 2.5) {
            float n = 0.45 + 0.3 * vn(x * 0.02);
            float c = x / 26.0; float id = floor(c); float t = (fract(c) - 0.5) * 2.0;
            if (hash(id + 3.0) > 0.35) {
              float k = 0.5 + 0.5 * hash(id + 9.0);
              n -= 0.35 * k * max(0.0, 1.0 - t * t / 0.5);
              n += 0.22 * k * exp(-pow((abs(t) - 0.75) * 7.0, 2.0));
            }
            return n;
          }
          if (shape < 3.5) {
            float c = x / 34.0; float id = floor(c); float f = fract(c);
            float d = abs(f - 0.4 - 0.2 * hash(id)) * 2.0;
            float tall = 0.6 + 0.4 * hash(id + 1.0);
            float cone = clamp(1.0 - d * 2.2, 0.0, 1.0) * tall;
            float top = 0.86 * tall;
            glow = step(top - 0.02, cone);
            return 0.12 * vn(x * 0.1) + min(cone, top);
          }
          float c = x / 7.0; float id = floor(c); float t = (fract(c) - 0.5) * 2.0;
          return 0.25 + 0.75 * sqrt(max(0.0, 1.0 - t * t)) * (0.45 + 0.55 * hash(id + 2.0));
        }
        void main() {
          // Snap to the blocks' grid (8 per metre) so the backdrop is pixel art like the world.
          float px = 8.0;
          float xs = floor((vUv.x - 0.5) * uSize.x * px) / px;
          float y = floor(vUv.y * uSize.y * px) / (px * uSize.y);
          // Position on screen (0..1 across the visible width), for the sun / planet.
          vec2 screen = vec2(xs / uViewW + 0.5, y);
          vec3 c = mix(uBottom, uTop, smoothstep(0.15, 1.0, y));
          // Stars: single pixels, a few of them bright, twinkling
          vec2 cell = floor(vec2(xs * px + floor(uCamX * 0.01 * px), y * uSize.y * px));
          float h = hash2(cell);
          float tw = 0.55 + 0.45 * sin(uTime * 2.5 + h * 60.0);
          c += uStars * step(0.9965, h) * tw * smoothstep(0.3, 0.7, y) * (0.35 + 0.65 * step(0.9993, h));
          // Aurora: slow waving curtains high in the sky
          float xa = xs + uCamX * 0.02;
          for (int i = 0; i < 2; i++) {
            float fi = float(i);
            float yc = 0.8 + 0.06 * sin(xa * 0.04 + uTime * 0.25 + fi * 2.0) + 0.03 * sin(xa * 0.11 - uTime * 0.4);
            float band = exp(-pow((y - yc) * (14.0 + fi * 6.0), 2.0)) * (0.55 + 0.45 * sin(xa * 0.3 + uTime * 0.8 + fi * 3.0));
            c += uAurora * band * mix(uAuroraC, uAuroraC.bgr, fi * 0.6) * 0.55;
          }
          // Sun, planet or moon
          vec2 bp = (screen - uBody.xy) * vec2(uViewW / uSize.y, 1.0) / uBody.z;
          float bd = length(bp);
          c += uBodyB * uBody.w * 0.35 * exp(-bd * bd * 0.9);
          if (bd < 1.0) {
            vec3 b = uBodyA;
            if (uBodyKind < 0.5) {
              // Earth: oceans, continents, clouds, lit from the left
              float land = step(0.56, fbm(bp * 2.2 + 4.0));
              b = mix(uBodyA, uBodyB, land);
              b = mix(b, vec3(1.0), step(0.66, fbm(bp * 3.0 + vec2(uTime * 0.02, 1.0))) * 0.85);
              b *= 0.25 + 0.85 * smoothstep(-0.2, 0.7, -bp.x * 0.8 + bp.y * 0.3 + sqrt(max(0.0, 1.0 - bd * bd)) * 0.6);
            } else if (uBodyKind < 1.5) {
              b = mix(uBodyB, uBodyA, smoothstep(0.6, 1.0, 1.0 - bd));
            } else {
              b = mix(uBodyA, uBodyA * 0.7, step(0.6, fbm(bp * 2.5)));
            }
            c = mix(c, b, smoothstep(1.0, 0.94, bd));
          }
          // Drifting clouds (cotton candy, smoke...)
          if (uClouds > 0.0) {
            vec2 q = vec2((xs + uCamX * 0.02) * 0.05 + uTime * 0.01, y * 3.2);
            float m = smoothstep(0.55, 0.7, fbm(q)) * smoothstep(0.45, 0.75, y);
            c = mix(c, uCloudC * (0.9 + 0.1 * y), m * uClouds);
          }
          // Three hill layers, far to near
          for (int i = 0; i < 3; i++) {
            vec4 L = uLayer[i];
            float x = xs + uCamX * L.w + float(i) * 173.0;
            float glow;
            float n = profile(x, L.z, glow);
            float sky = L.x + L.y * (n - 0.5) * 2.0;
            if (y < sky) {
              vec3 lc = uLayerC[i];
              // Snow caps on high peaks, a lit top edge everywhere
              float cap = L.z > 0.5 && L.z < 1.5 ? step(0.62, n) * step(L.x + L.y * 0.35, y) : 0.0;
              // (Cones keep their bright cap for the glowing craters only.)
              float edge = L.z > 2.5 && L.z < 3.5 ? 0.0 : step(sky - 0.006, y) * 0.6;
              lc = mix(lc, uLayerCap[i], max(cap, edge));
              // Glowing craters and lava running down the cones
              if (glow > 0.5) lc = mix(lc, uLayerCap[i], step(sky - 0.025, y));
              lc *= 0.9 + 0.1 * smoothstep(0.0, sky, y);
              c = lc;
            } else if (L.z > 2.5 && L.z < 3.5) {
              // Smoke plume above volcano craters
              c = mix(c, uLayerCap[i], glow * 0.25 * exp(-(y - sky) * 30.0));
            }
          }
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    });
  }, []);
  useEffect(() => () => mat.dispose(), [mat]);
  const applied = useRef<string | null>(null);
  useFrame(({ camera }, dt) => {
    const world = activeWorld.id;
    mesh.current.visible = world !== 'jungle';
    if (world === 'jungle') return;
    const u = mat.uniforms;
    if (applied.current !== world) {
      applied.current = world;
      const sky = SKIES[world];
      u.uTop.value.set(sky.top);
      u.uBottom.value.set(sky.bottom);
      u.uStars.value = sky.stars;
      u.uBody.value.set(sky.body.x, sky.body.y, sky.body.r, sky.body.halo);
      u.uBodyKind.value = sky.body.kind === 'earth' ? 0 : sky.body.kind === 'sun' ? 1 : 2;
      u.uBodyA.value.set(sky.body.color);
      u.uBodyB.value.set(sky.body.color2);
      u.uAurora.value = sky.aurora;
      u.uAuroraC.value.set(sky.auroraColor);
      u.uClouds.value = sky.clouds;
      u.uCloudC.value.set(sky.cloudColor);
      sky.layers.forEach((l, i) => {
        u.uLayerC.value[i].set(l.color);
        u.uLayerCap.value[i].set(l.cap);
        u.uLayer.value[i].set(l.base, l.amp, l.shape, l.speed);
      });
    }
    const cam = camera as THREE.OrthographicCamera;
    const viewH = (cam.top - cam.bottom) / cam.zoom;
    const h = viewH * 1.12;
    const w = Math.max(PLANE_W, ((cam.right - cam.left) / cam.zoom) * 1.2);
    mesh.current.scale.set(w, h, 1);
    mesh.current.position.set(cam.position.x, cam.position.y + viewH * 0.04 - (cam.position.y - 3) * 0.08, -90);
    u.uSize.value.set(w, h);
    u.uViewW.value = (cam.right - cam.left) / cam.zoom;
    u.uCamX.value = cam.position.x;
    u.uTime.value += dt;
  });
  return (
    <mesh ref={mesh} material={mat} renderOrder={-10} frustumCulled={false} visible={false}>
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
        const falls = b.weather === 'snow' || b.weather === 'petal' || b.weather === 'autumn' || b.weather === 'leaf' || b.weather === 'ash' || b.weather === 'sprinkle';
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
      <SkyScape />
      <WaterStrip />
    </>
  );
}
