import { useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PlatformDef, SectionTheme } from '../../game/level/types';
import { createRng } from '../../game/math';
import { PAL, lumpy, pick, rockUnderside } from '../assets/kit';
import { GeoBatch, prims, trs } from '../geometry';
import { createSwayMaterial } from '../materials';

/**
 * The running track: chunky, sculpted terrain instead of textured walls. A thick rounded grass
 * cushion sits on a layered soil body (soft strata bands and a few embedded pebbles), with
 * rounded grass drips over the front edge. The same construction is used from start to goal,
 * only tinted per section, so the track reads as one continuous surface.
 */

/** Nothing below this world height is visible (it is under the water). */
const HIDDEN_BELOW = -4.4;
const material = createSwayMaterial();

interface TerrainTint {
  grass: string;
  grassTop: string;
  soil: string;
  strata: string;
}

const TINTS: Record<SectionTheme, TerrainTint> = {
  entrance: { grass: '#78cf48', grassTop: '#9be466', soil: '#d4935a', strata: '#bf7e48' },
  mushroom: { grass: '#62c779', grassTop: '#8ee09c', soil: '#c98a62', strata: '#b2744f' },
  ruins: { grass: '#8ccc4c', grassTop: '#aee070', soil: '#e3c08c', strata: '#cfa874' },
  deep: { grass: '#5cbd52', grassTop: '#82d670', soil: '#bf8455', strata: '#a86f44' },
  canopy: { grass: '#86d84e', grassTop: '#a8ea70', soil: '#d9a066', strata: '#c48a52' },
};

/** Rounded box at its true size (scaling a unit rounded box would stretch the bevels). */
const softBox = (w: number, h: number, d: number, r: number) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2) - 0.001);

export function Terrain({ def, floating }: { def: PlatformDef; floating: boolean }) {
  const geo = useMemo(() => {
    const t = TINTS[def.theme];
    const rng = createRng(Math.floor(def.x * 131 + def.y * 17));
    const b = new GeoBatch();
    const id = new THREE.Matrix4();
    const hw = def.w / 2;
    const top = def.h / 2;
    const bottom = Math.max(-def.h / 2, HIDDEN_BELOW - def.y);
    const capH = 0.55;

    // Soil body, slightly inset under the grass cushion.
    const soilTop = top - capH * 0.6;
    const soilH = soilTop - bottom;
    if (soilH > 0.1) {
      const body = softBox(def.w - 0.1, soilH, def.d - 0.2, 0.3);
      body.translate(0, bottom + soilH / 2, 0);
      b.add(body, id, t.soil);
      // Soft strata bands wrapping the front
      for (let y = soilTop - 1.1; y > bottom + 0.3; y -= rng.range(1.2, 1.7)) {
        const band = softBox(def.w - 0.04, 0.32, def.d - 0.12, 0.14);
        band.translate(0, y, 0);
        b.add(band, id, t.strata);
      }
      // A few smooth pebbles half-embedded in the front face
      const pebbles = Math.round(def.w * 0.35);
      for (let i = 0; i < pebbles; i++) {
        const x = -hw + 0.6 + rng.next() * Math.max(0.1, def.w - 1.2);
        const y = rng.range(bottom + 0.3, soilTop - 0.5);
        if (y > soilTop - 0.4) continue;
        const r = rng.range(0.16, 0.32);
        b.add(lumpy, trs(x, y, (def.d - 0.2) / 2, rng.next(), rng.next(), 0, r * 1.3, r, r * 0.6), pick(rng, PAL.stone));
      }
    }

    // Grass cushion: flush with the walkable top, overhanging a little all round.
    const cap = softBox(def.w + 0.24, capH, def.d + 0.1, 0.22);
    cap.translate(0, top - capH / 2 + 0.02, 0);
    b.add(cap, id, t.grass);
    const lid = softBox(def.w + 0.02, 0.12, def.d - 0.2, 0.06);
    lid.translate(0, top - 0.04, 0);
    b.add(lid, id, t.grassTop);
    // Rounded drips of grass over the front edge
    // Irregular scallops: mostly small bumps with the occasional longer drip.
    for (let x = -hw + rng.range(0.1, 0.4); x < hw - 0.15; x += rng.range(0.35, 0.8)) {
      const long = rng.chance(0.25);
      const r = long ? rng.range(0.15, 0.2) : rng.range(0.17, 0.27);
      const sy = long ? rng.range(1.5, 2.1) : rng.range(0.7, 1);
      b.add(prims.smoothSphere, trs(x, top - capH + 0.08 - (long ? r * 0.5 : 0), def.d / 2 - 0.02, 0, 0, 0, r, r * sy, r * 0.6), t.grass);
    }
    // Chunky tufts and the odd flower along the back half (kept off the front so the path reads clean)
    const tufts = Math.round(def.w * 0.45);
    for (let i = 0; i < tufts; i++) {
      const x = -hw + 0.3 + rng.next() * Math.max(0.1, def.w - 0.6);
      const z = rng.range(-def.d / 2 + 0.3, -0.4);
      for (let k = 0; k < 3; k++) {
        b.add(prims.cone, trs(x + (k - 1) * 0.09, top + 0.15, z, 0, 0, (k - 1) * 0.35, 0.07, 0.36, 0.07), pick(rng, [t.grass, t.grassTop]), 0.6);
      }
      if (rng.chance(0.35)) {
        const c = pick(rng, PAL.flower);
        for (let p = 0; p < 5; p++) {
          const a = (p / 5) * Math.PI * 2;
          b.add(prims.smoothSphere, trs(x + 0.3 + Math.cos(a) * 0.08, top + 0.12, z + Math.sin(a) * 0.08, 0, 0, 0, 0.075, 0.04, 0.075), c, 0.3);
        }
        b.add(prims.smoothSphere, trs(x + 0.3, top + 0.14, z, 0, 0, 0, 0.05), '#ffd23f', 0.3);
      }
    }

    if (floating) rockUnderside(b, rng, def.w, def.d, bottom + 0.2);
    return b.build();
  }, [def, floating]);

  return geo ? <mesh geometry={geo} material={material} castShadow receiveShadow /> : null;
}
