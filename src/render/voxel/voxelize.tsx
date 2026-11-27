import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import * as THREE from 'three';
import { VoxelGrid, hash3, meshVoxels, shade } from './VoxelGrid';

/**
 * Turns any smooth mesh into blocks: the surface is sampled densely and every sample marks the
 * voxel it falls in, giving a closed shell of cubes with the mesh's colours. Used for the
 * animated enemies, hazards and props, so every object in the jungle is built from blocks.
 */

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();
const ca = new THREE.Color();
const cb = new THREE.Color();
const cc = new THREE.Color();
const cp = new THREE.Color();

/**
 * Voxelises `geo` as it appears after scaling by `scale` (so blocks come out cubic in the parent
 * space), then scales the result back so the mesh's own transform still applies.
 */
export function voxelizeGeometry(geo: THREE.BufferGeometry, scale: THREE.Vector3, size: number, base: THREE.Color) {
  const pos = geo.attributes.position;
  const colAttr = geo.attributes.color as THREE.BufferAttribute | undefined;
  const index = geo.index;
  const tri = index ? index.count / 3 : pos.count / 3;
  const grid = new VoxelGrid();
  const inv = 1 / size;
  const vert = (i: number, out: THREE.Vector3, c: THREE.Color) => {
    out.fromBufferAttribute(pos, i).multiply(scale);
    if (colAttr) c.setRGB(colAttr.getX(i), colAttr.getY(i), colAttr.getZ(i)).multiply(base);
    else c.copy(base);
  };
  for (let t = 0; t < tri; t++) {
    const i0 = index ? index.getX(t * 3) : t * 3;
    const i1 = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    vert(i0, tmpA, ca);
    vert(i1, tmpB, cb);
    vert(i2, tmpC, cc);
    const edge = Math.max(tmpA.distanceTo(tmpB), tmpB.distanceTo(tmpC), tmpC.distanceTo(tmpA));
    const n = Math.min(120, Math.max(1, Math.ceil(edge * inv * 1.5)));
    for (let i = 0; i <= n; i++)
      for (let j = 0; j <= n - i; j++) {
        const u = i / n;
        const v = j / n;
        const w = 1 - u - v;
        const x = Math.round((tmpA.x * w + tmpB.x * u + tmpC.x * v) * inv);
        const y = Math.round((tmpA.y * w + tmpB.y * u + tmpC.y * v) * inv);
        const z = Math.round((tmpA.z * w + tmpB.z * u + tmpC.z * v) * inv);
        if (grid.has(x, y, z)) continue;
        cp.setRGB(ca.r * w + cb.r * u + cc.r * v, ca.g * w + cb.g * u + cc.g * v, ca.b * w + cb.b * u + cc.b * v);
        grid.set(x, y, z, shade(cp.getHex(), 0.985 + hash3(x, y, z) * 0.03));
      }
  }
  const out = meshVoxels(grid, { size, ao: 0.8 });
  // Undo the sampling scale so the mesh's own scale (and animation) still applies.
  out.scale(1 / scale.x, 1 / scale.y, 1 / scale.z);
  return out;
}

const cache = new Map<string, THREE.BufferGeometry>();
const matCache = new WeakMap<THREE.Material, THREE.Material>();

/** Material variant that reads the baked block colours (and AO) from the vertex colours. */
function voxelMaterial(m: THREE.Material) {
  let out = matCache.get(m);
  if (!out) {
    if (m instanceof THREE.MeshBasicMaterial || !(m as THREE.MeshStandardMaterial).color) out = m;
    else {
      const c = m.clone() as THREE.MeshStandardMaterial;
      c.vertexColors = true;
      c.color = new THREE.Color('#ffffff');
      c.map = null;
      c.flatShading = false;
      // Keep any custom shader hooks (soft shading, wind sway).
      c.onBeforeCompile = m.onBeforeCompile;
      c.customProgramCacheKey = m.customProgramCacheKey;
      out = c;
    }
    matCache.set(m, out);
  }
  return out;
}

const rootInv = new THREE.Matrix4();
const rel = new THREE.Matrix4();
const pp = new THREE.Vector3();
const qq = new THREE.Quaternion();
const ss = new THREE.Vector3();

function convert(root: THREE.Object3D, size: number, budgetMs = Infinity) {
  const start = performance.now();
  root.updateWorldMatrix(true, true);
  rootInv.copy(root.matrixWorld).invert();
  let pending = false;
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.voxel || (mesh as THREE.InstancedMesh).isInstancedMesh) return;
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (performance.now() - start > budgetMs) {
      pending = true;
      return;
    }
    if (!mat || mat.transparent || (mat as THREE.ShaderMaterial).isShaderMaterial || !mesh.geometry?.attributes.position) {
      mesh.userData.voxel = 'skip';
      return;
    }
    rel.multiplyMatrices(rootInv, mesh.matrixWorld).decompose(pp, qq, ss);
    ss.set(Math.abs(ss.x), Math.abs(ss.y), Math.abs(ss.z));
    if (Math.min(ss.x, ss.y, ss.z) < 0.02) {
      // Probably mid-animation (spawning or squashed): try again later.
      pending = true;
      return;
    }
    const basic = mat instanceof THREE.MeshBasicMaterial;
    const base = basic ? new THREE.Color('#ffffff') : ((mat as THREE.MeshStandardMaterial).color ?? new THREE.Color('#ffffff'));
    const usesVertexColors = (mat as THREE.MeshStandardMaterial).vertexColors && !!mesh.geometry.attributes.color;
    const k = `${mesh.geometry.uuid}|${ss.x.toFixed(3)},${ss.y.toFixed(3)},${ss.z.toFixed(3)}|${size}|${base.getHexString()}|${usesVertexColors}`;
    let geo = cache.get(k);
    if (!geo) {
      const g = usesVertexColors ? mesh.geometry : mesh.geometry.clone().deleteAttribute('color');
      geo = voxelizeGeometry(g, ss.clone(), size, base);
      cache.set(k, geo);
    }
    mesh.geometry = geo;
    mesh.material = voxelMaterial(mat);
    mesh.userData.voxel = true;
  });
  return pending;
}

/**
 * Wrap any group of smooth meshes to have them rebuilt from blocks of edge `size`. Meshes that
 * mount later (spawned effects, conditional parts) are picked up on the next scan.
 */
export function Voxelize({ size = 0.06, children }: { size?: number; children: React.ReactNode }) {
  const ref = useRef<THREE.Group>(null!);
  const frame = useRef(0);
  const pending = useRef(true);
  // Convert a slice per frame (so a run starts without a hitch), then rescan now and then for new meshes.
  useLayoutEffect(() => void (pending.current = convert(ref.current, size, 8)), [size]);
  useFrame(() => {
    if (pending.current || frame.current++ % 15 === 0) pending.current = convert(ref.current, size, 3);
  });
  return <group ref={ref}>{children}</group>;
}
