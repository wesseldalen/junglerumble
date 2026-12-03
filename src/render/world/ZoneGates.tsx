import { useFrame } from '@react-three/fiber';
import { useEffect, useState } from 'react';
import type * as THREE from 'three';
import { ZONE_LENGTH, zoneAt } from '../../game/level/endless';
import type { WorldId } from '../../game/level/worlds';
import { GROUND } from '../voxel/blocks';
import { useQueuedBuild } from '../voxel/buildQueue';
import { voxelSwayMat } from '../voxel/materials';
import { VoxelGrid, hex, jitter, meshVoxels, mixc, shade } from '../voxel/VoxelGrid';
import { BIOMES } from './biomes';

/**
 * A gate standing behind the track at every zone border: two stone posts wrapped in the new
 * biome's colour, a crossbeam capped with its ground (snow, sand, moss, ash...), lanterns, and a
 * banner showing the biome's emblem and the distance. Built from blocks like everything else.
 */

const V = 0.125;
const BOTTOM = -4.2;
const TOP = 10.6;
const HALF_SPAN = 3.6;
/** Behind the track (whose slabs reach back to z = -2.1). */
const Z = -2.7;

const DIGITS: Record<string, string[]> = {
  '0': ['###', '#.#', '#.#', '#.#', '###'],
  '1': ['.#.', '##.', '.#.', '.#.', '###'],
  '2': ['###', '..#', '###', '#..', '###'],
  '3': ['###', '..#', '.##', '..#', '###'],
  '4': ['#.#', '#.#', '###', '..#', '..#'],
  '5': ['###', '#..', '###', '..#', '###'],
  '6': ['###', '#..', '###', '#.#', '###'],
  '7': ['###', '..#', '.#.', '.#.', '.#.'],
  '8': ['###', '#.#', '###', '#.#', '###'],
  '9': ['###', '#.#', '###', '..#', '###'],
  m: ['.....', '##.#.', '#.#.#', '#.#.#', '#.#.#'],
};

function buildGate(k: number, world: WorldId) {
  const theme = zoneAt(k, world).theme;
  const look = BIOMES[theme];
  const t = GROUND[theme];
  const accent = hex(look.accent);
  const g = new VoxelGrid();
  const y0 = Math.round(BOTTOM / V);
  const y1 = Math.round(TOP / V);
  const px = Math.round(HALF_SPAN / V);

  // Posts: stone blocks, banded with the biome colour.
  for (const sx of [-px, px])
    for (let y = y0; y <= y1; y++)
      for (let dx = -2; dx <= 2; dx++)
        for (let z = 0; z < 3; z++) {
          const band = ((y - y0) % 20) < 3;
          const edge = Math.abs(dx) === 2;
          const c = band ? shade(accent, edge ? 0.8 : 1) : t.stone[(Math.abs(Math.floor(y / 3)) + dx + 9) % 3];
          g.set(sx + dx, y, z, jitter(edge && !band ? shade(c, 0.88) : c, sx + dx, y, z, 0.1));
        }

  // Crossbeam with the biome's ground on top, overhanging the posts.
  for (let x = -px - 5; x <= px + 5; x++)
    for (let y = y1 + 1; y <= y1 + 5; y++)
      for (let z = 0; z < 3; z++) {
        const cap = y >= y1 + 4;
        const c = cap ? (y === y1 + 5 ? t.grass[3] : t.grass[0]) : y === y1 + 1 ? t.soilDark : t.soil;
        g.set(x, y, z, jitter(c, x, y, z, 0.08));
      }
  // Drips of the cap over the beam's face
  for (let x = -px - 5; x <= px + 5; x++) if ((x * 7 + k) % 5 === 0) g.set(x, y1 + 3, 3, t.grassDark);

  // Lanterns hanging from the beam ends
  for (const sx of [-px - 3, px + 3]) {
    for (let y = y1; y > y1 - 4; y--) g.set(sx, y, 1, 0x5a4632, 0.3);
    for (let dx = -1; dx <= 1; dx++)
      for (let y = y1 - 7; y <= y1 - 4; y++) g.set(sx + dx, y, 1, dx === 0 && y > y1 - 7 && y < y1 - 4 ? 0xfff2b0 : mixc(accent, 0xffffff, 0.35), 0.4);
  }

  // Banner: emblem above the distance, swallowtail bottom.
  const text = `${k * ZONE_LENGTH}m`;
  const glyphs = [...text].map((ch) => DIGITS[ch]);
  const textW = glyphs.reduce((w, gl) => w + gl[0].length + 1, -1);
  const bw = Math.max(18, textW + 6) | 1;
  const bx0 = -Math.floor(bw / 2);
  const top = y1;
  const bodyH = 3 + 14 + 3 + 5 + 3;
  const tail = 4;
  const bg = accent;
  const ink = shade(accent, 0.32);
  const light = mixc(accent, 0xffffff, 0.85);
  const sway = (y: number) => 0.15 + ((top - y) / (bodyH + tail)) * 0.6;
  for (let x = 0; x < bw; x++)
    for (let d = 0; d < bodyH + tail; d++) {
      const y = top - d;
      // Swallowtail: a notch cut up into the middle of the bottom edge
      if (d >= bodyH && Math.abs(x - (bw - 1) / 2) < (d - bodyH + 1) * 1.5) continue;
      const border = x === 0 || x === bw - 1 || d === 0;
      g.set(bx0 + x, y, 3, jitter(border ? shade(bg, 0.72) : bg, x, y, 3, 0.05), sway(y));
    }
  // Emblem, each pixel 2×2 blocks
  const ex0 = -7;
  look.emblem.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (ch !== '#') return;
      for (let a = 0; a < 2; a++)
        for (let b = 0; b < 2; b++) {
          const y = top - 3 - r * 2 - b;
          g.set(ex0 + c * 2 + a, y, 4, light, sway(y));
        }
    }),
  );
  // Distance
  let cx = -Math.floor(textW / 2);
  for (const gl of glyphs) {
    gl.forEach((row, r) =>
      [...row].forEach((ch, c) => {
        const y = top - 20 - r;
        if (ch === '#') g.set(cx + c, y, 4, ink, sway(y));
      }),
    );
    cx += gl[0].length + 1;
  }

  return meshVoxels(g, { size: V, origin: [0, 0, 0], skipBack: true });
}

const cache = new Map<string, THREE.BufferGeometry>();

function Gate({ k, world }: { k: number; world: WorldId }) {
  const id = `${world}:${k}`;
  const geo = useQueuedBuild(
    () => cache.get(id),
    () => cache.set(id, buildGate(k, world)),
  );
  // Gates behind the players are never seen again.
  useEffect(
    () => () => {
      cache.get(id)?.dispose();
      cache.delete(id);
    },
    [id],
  );
  if (!geo) return null;
  return <mesh geometry={geo} material={voxelSwayMat} position={[k * ZONE_LENGTH, 0, Z]} />;
}

/** Mounts the gates near the camera (the one ahead is built well before it comes into view). */
export function ZoneGates({ world }: { world: WorldId }) {
  const [ks, setKs] = useState<number[]>([]);
  useFrame(({ camera }) => {
    const x = camera.position.x;
    const next: number[] = [];
    for (let k = Math.max(1, Math.floor((x - 50) / ZONE_LENGTH)); k * ZONE_LENGTH < x + 90; k++) if (k * ZONE_LENGTH > x - 50) next.push(k);
    if (next.length !== ks.length || next.some((k, i) => k !== ks[i])) setKs(next);
  });
  return (
    <>
      {ks.map((k) => (
        <Gate key={`${world}:${k}`} k={k} world={world} />
      ))}
    </>
  );
}
