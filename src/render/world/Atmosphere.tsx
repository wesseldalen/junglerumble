import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { LevelDef } from '../../game/level/types';
import { windUniform } from '../materials';
import { paletteAt } from './palettes';

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * p;
  gl_Position.z = gl_Position.w; // always at the far plane
}`;

const skyFragment = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uSun;
uniform vec3 uSunDir;
varying vec3 vDir;
void main() {
  // The narrow side-on lens only sees a thin band of sky: stretch the gradient over it.
  float h = clamp(vDir.y * 3.2 + 0.3, 0.0, 1.0);
  vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 1.0, h));
  float sun = max(dot(normalize(vDir), normalize(uSunDir)), 0.0);
  col += uSun * pow(sun, 8.0) * 0.18;
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

/**
 * Sky dome, fog and lights. Everything follows the camera and re-tints per section,
 * so the jungle's mood changes as you progress.
 */
export function Atmosphere({ level, shadows }: { level: LevelDef; shadows: boolean }) {
  const { scene, camera } = useThree();
  const hemi = useRef<THREE.HemisphereLight>(null!);
  const sun = useRef<THREE.DirectionalLight>(null!);
  const sky = useRef<THREE.Mesh>(null!);
  const fog = useMemo(() => new THREE.Fog('#a6dcb8', 26, 120), []);
  const skyMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          uTop: { value: new THREE.Color() },
          uHorizon: { value: new THREE.Color() },
          uSun: { value: new THREE.Color() },
          uSunDir: { value: new THREE.Vector3(0.4, 0.5, -1) },
        },
      }),
    [],
  );

  useEffect(() => {
    scene.fog = fog;
    return () => {
      scene.fog = null;
    };
  }, [scene, fog]);

  useEffect(() => {
    const s = sun.current;
    s.shadow.mapSize.set(2048, 2048);
    const cam = s.shadow.camera;
    cam.left = -22;
    cam.right = 22;
    cam.top = 16;
    cam.bottom = -14;
    cam.near = 1;
    cam.far = 70;
    cam.updateProjectionMatrix();
    s.shadow.bias = -0.0006;
    s.shadow.normalBias = 0.03;
    // Soft, blurred shadow edges.
    s.shadow.radius = 4;
    scene.add(s.target);
    return () => {
      scene.remove(s.target);
    };
  }, [scene]);

  useFrame((_, dt) => {
    windUniform.value += Math.min(dt, 0.1);
    const cx = camera.position.x;
    const p = paletteAt(level, cx);
    fog.color.copy(p.fog);
    fog.near = p.fogNear;
    fog.far = p.fogFar;
    skyMat.uniforms.uTop.value.copy(p.skyTop);
    skyMat.uniforms.uHorizon.value.copy(p.skyHorizon);
    skyMat.uniforms.uSun.value.copy(p.sun);
    sky.current.position.copy(camera.position);
    hemi.current.color.copy(p.hemiSky);
    hemi.current.groundColor.copy(p.hemiGround);
    hemi.current.intensity = p.hemi;
    sun.current.color.copy(p.sun);
    sun.current.intensity = p.sunIntensity;
    // Sun shadow frustum tracks the gameplay area in front of the camera.
    const tx = cx;
    const ty = camera.position.y - 2;
    sun.current.position.set(tx + 14, ty + 24, 22);
    sun.current.target.position.set(tx, ty, 0);
  });

  return (
    <>
      <mesh ref={sky} material={skyMat} renderOrder={-10} frustumCulled={false}>
        <sphereGeometry args={[300, 24, 12]} />
      </mesh>
      <hemisphereLight ref={hemi} args={['#ffffff', '#335522', 1.1]} />
      <directionalLight ref={sun} castShadow={shadows} intensity={2.4} />
      <ambientLight intensity={0.25} />
    </>
  );
}
