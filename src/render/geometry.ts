import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Rewrites UVs in object space (metres / tileSize) projected along each face's dominant axis,
 * so tiling textures keep a constant scale on boxes of any size.
 */
export function applyWorldUVs(geo: THREE.BufferGeometry, tileSize = 2, offset = new THREE.Vector3()) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + offset.x;
    const y = pos.getY(i) + offset.y;
    const z = pos.getZ(i) + offset.z;
    const ax = Math.abs(nor.getX(i));
    const ay = Math.abs(nor.getY(i));
    const az = Math.abs(nor.getZ(i));
    let u: number;
    let v: number;
    if (ay >= ax && ay >= az) {
      u = x;
      v = z;
    } else if (ax >= az) {
      u = z;
      v = y;
    } else {
      u = x;
      v = y;
    }
    uv[i * 2] = u / tileSize;
    uv[i * 2 + 1] = v / tileSize;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

const tmpColor = new THREE.Color();

/**
 * Collects many small primitives into one vertex-coloured geometry, so a whole chunk of jungle
 * decoration renders in a single draw call.
 */
export class GeoBatch {
  private parts: THREE.BufferGeometry[] = [];

  /** `color: null` keeps the part's own vertex colours (for baking pre-built sub-assemblies). */
  add(geo: THREE.BufferGeometry, matrix: THREE.Matrix4, color: THREE.ColorRepresentation | null, sway = 0, _jitter = 0) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(matrix);
    const own = color === null && g.attributes.color ? (g.attributes.color.array as Float32Array).slice() : null;
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal') g.deleteAttribute(key);
    }
    const count = g.attributes.position.count;
    const colors = new Float32Array(count * 3);
    const sways = new Float32Array(count);
    tmpColor.set(color ?? '#ffffff');
    // Flat, even colour per part: smooth toy-like surfaces (no faceted brightness jitter).
    for (let i = 0; i < count; i++) {
      colors[i * 3] = tmpColor.r;
      colors[i * 3 + 1] = tmpColor.g;
      colors[i * 3 + 2] = tmpColor.b;
    }
    // Sway increases with height above the object's base so trunks stay planted.
    if (sway > 0) {
      let minY = Infinity;
      let maxY = -Infinity;
      const p = g.attributes.position;
      for (let i = 0; i < count; i++) {
        minY = Math.min(minY, p.getY(i));
        maxY = Math.max(maxY, p.getY(i));
      }
      const span = Math.max(0.001, maxY - minY);
      for (let i = 0; i < count; i++) sways[i] = sway * ((p.getY(i) - minY) / span);
    }
    g.setAttribute('color', new THREE.BufferAttribute(own ?? colors, 3));
    g.setAttribute('sway', new THREE.BufferAttribute(sways, 1));
    this.parts.push(g);
  }

  get size() {
    return this.parts.length;
  }

  build(): THREE.BufferGeometry | null {
    if (!this.parts.length) return null;
    const merged = mergeGeometries(this.parts, false);
    for (const p of this.parts) p.dispose();
    this.parts = [];
    if (merged) merged.computeBoundingSphere();
    return merged;
  }
}

const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const e = new THREE.Euler();
const v = new THREE.Vector3();
const s = new THREE.Vector3();

export function trs(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  e.set(rx, ry, rz);
  q.setFromEuler(e);
  v.set(x, y, z);
  s.set(sx, sy, sz);
  return m4.clone().compose(v, q, s);
}

/**
 * Shared primitive geometries (unit sized), reused across the scene. Everything is smooth and
 * rounded for the soft toy look: no faceted low-poly shapes, no hard-edged boxes.
 */
export const prims = {
  sphere: new THREE.SphereGeometry(1, 24, 16),
  blob: new THREE.SphereGeometry(1, 20, 14),
  smoothSphere: new THREE.SphereGeometry(1, 24, 16),
  cone: roundedCone(),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 20),
  taper: new THREE.CylinderGeometry(0.6, 1, 1, 20),
  box: new RoundedBoxGeometry(1, 1, 1, 2, 0.08),
  dodeca: new THREE.SphereGeometry(1, 20, 14),
  halfSphere: new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2),
  torus: new THREE.TorusGeometry(1, 0.3, 12, 24),
  leaf: createLeafGeometry(),
  frond: createFrondGeometry(),
};

/** Cone with a rounded tip (thorns, spikes, tree tops): unit height, base radius 1, centred. */
function roundedCone() {
  const pts: THREE.Vector2[] = [];
  const n = 12;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // Straight flank that bends into a soft dome at the tip.
    const r = t < 0.8 ? 1 - t : 0.2 * Math.cos(((t - 0.8) / 0.2) * (Math.PI / 2));
    pts.push(new THREE.Vector2(Math.max(0, r), t - 0.5));
  }
  pts.unshift(new THREE.Vector2(0, -0.5));
  const g = new THREE.LatheGeometry(pts, 20);
  g.computeVertexNormals();
  return g;
}

/**
 * A chunky, puffy leaf: a flattened ellipsoid (it has thickness, so it never reads as a flat
 * card), base at the origin, tip at +Z = 1, with a gentle downward curl.
 */
function createLeafGeometry() {
  const g = new THREE.SphereGeometry(1, 12, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = (p.getZ(i) + 1) / 2; // 0..1 along the leaf
    // Widest a third of the way up, rounded tip.
    const w = 0.36 * Math.sin(Math.PI * Math.pow(z, 0.75));
    p.setXYZ(i, x * w, y * 0.07 - z * z * 0.22, z);
  }
  g.computeVertexNormals();
  return g;
}

/** A long, chunky drooping frond (palm/fern leaf), same construction as the leaf. */
function createFrondGeometry() {
  const g = new THREE.SphereGeometry(1, 12, 10);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = (p.getZ(i) + 1) / 2;
    const w = 0.2 * Math.sin(Math.PI * Math.pow(z, 0.6));
    p.setXYZ(i, x * w, y * 0.05 - z * z * 0.55, -z);
  }
  g.computeVertexNormals();
  return g;
}
