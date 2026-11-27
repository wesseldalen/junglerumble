import { useFrame, useLoader, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { windUniform } from '../materials';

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
      uniforms: { uMap: { value: map }, uOffset: { value: 0 }, uRepeat: { value: 1 } },
      depthWrite: false,
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap; uniform float uOffset; uniform float uRepeat; varying vec2 vUv;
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
          float l = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(c, vec3(l), 0.25);
          c = mix(vec3(0.5), c, 0.88);
          c = mix(c, vec3(0.80, 0.86, 0.87), 0.22);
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
        uniforms: { uTime: { value: 0 }, uCamX: { value: 0 } },
        transparent: false,
        vertexShader: /* glsl */ `
          varying vec2 vW;
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            vW = w.xy;
            gl_Position = projectionMatrix * viewMatrix * w;
          }`,
        fragmentShader: /* glsl */ `
          uniform float uTime; varying vec2 vW;
          void main() {
            // Quantise to the texel grid so the water is pixel art too.
            vec2 p = floor(vW * ${PPM.toFixed(1)}) / ${PPM.toFixed(1)};
            float depth = ${WATER_Y.toFixed(2)} - p.y;
            float crest = 0.06 * sin(p.x * 1.3 + uTime * 1.2) + 0.04 * sin(p.x * 3.1 - uTime * 0.8);
            if (depth < crest - 0.05) discard;
            // sRGB colours, written as-is (no colour-space conversion below).
            vec3 top = vec3(0.42, 0.58, 0.56);
            vec3 deep = vec3(0.22, 0.34, 0.36);
            vec3 col = mix(top, deep, clamp(depth / 2.0, 0.0, 1.0));
            if (depth < crest + 0.06) col = vec3(0.60, 0.72, 0.68);
            // Slow, sparse glints
            float g = step(0.985, fract(sin(floor(p.x * 2.0) * 12.9898 + floor(p.y * 3.0) * 78.233) * 43758.5453 + uTime * 0.05));
            col += g * 0.08 * (1.0 - clamp(depth, 0.0, 1.0));
            gl_FragColor = vec4(col, 1.0);
          }`,
      }),
    [],
  );
  useFrame(({ camera }, dt) => {
    mat.uniforms.uTime.value += dt;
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
  useFrame(({ camera }, dt) => {
    windUniform.value += dt;
    dir.current.position.set(camera.position.x - 6, camera.position.y + 14, 20);
    dir.current.target.position.set(camera.position.x, camera.position.y, 0);
    dir.current.target.updateMatrixWorld();
  });
  return (
    <>
      <hemisphereLight args={['#f4f1e4', '#8d9a84', 1.25]} />
      <directionalLight ref={dir} color="#fff4e0" intensity={1.5} />
    </>
  );
}

/** Everything behind (and below) the track. Shared by the menu and gameplay. */
export function Backdrop() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.background = new THREE.Color('#b9cdd6');
    scene.fog = null;
    return () => {
      scene.background = null;
    };
  }, [scene]);
  return (
    <>
      <Lights />
      <Panorama />
      <WaterStrip />
    </>
  );
}
