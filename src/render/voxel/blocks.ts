import type { SectionTheme } from '../../game/level/types';
import type { Rng } from '../../game/math';
import { VoxelGrid, hash3, jitter, mixc, noise3, shade, type Paint } from './VoxelGrid';

/**
 * Block-building kit for the jungle: palettes and small builders (grass, flowers, stones,
 * plants, trees, ruins) that stamp detailed voxel shapes into a VoxelGrid. All coordinates are
 * in voxel units of whatever grid they draw into.
 */

export const pickc = (rng: Rng, arr: number[]) => arr[Math.floor(rng.next() * arr.length)];

export interface GroundTint {
  grass: number[];
  grassDark: number;
  soil: number;
  soilDark: number;
  strata: number;
  stone: number[];
  root: number;
}

// Muted, earthy tints: easy on the eyes and clearly separated from the soft background layers.
export const GROUND: Record<SectionTheme, GroundTint> = {
  entrance: { grass: [0x86b35f, 0x8fba67, 0x7aa856, 0x99c272], grassDark: 0x628c49, soil: 0x977157, soilDark: 0x83624c, strata: 0xa47f63, stone: [0x9a958a, 0x8c877d, 0xa8a397], root: 0x6c4e3a },
  mushroom: { grass: [0x84b388, 0x8dbb90, 0x77a77c, 0x98c49a], grassDark: 0x5d8c62, soil: 0x936f62, soilDark: 0x7f5f54, strata: 0xa07d6f, stone: [0x968f98, 0x88828b, 0xa49ea6], root: 0x664a40 },
  blossom: { grass: [0x8cbf7a, 0x96c684, 0x80b26f, 0xa8d494], grassDark: 0x6a9a5a, soil: 0x9a6f63, soilDark: 0x855d53, strata: 0xa88072, stone: [0xb0a3a6, 0xa29598, 0xbeb1b4], root: 0x7a4f48 },
  ruins: { grass: [0x9ab567, 0xa2bc6f, 0x8ca95c, 0xaac47a], grassDark: 0x728d4c, soil: 0xb39b7c, soilDark: 0x9c8569, strata: 0xc0a988, stone: [0xc2b8a2, 0xb3a993, 0xcec5b0], root: 0x74593e },
  autumn: { grass: [0xcf8a3e, 0xd99a4a, 0xc27a34, 0xe4ae5e], grassDark: 0xa05a2a, soil: 0x8a5e44, soilDark: 0x744d38, strata: 0x9a6c50, stone: [0x9a8f84, 0x8c8278, 0xa89d92], root: 0x5e3e2a },
  swamp: { grass: [0x6e8a4a, 0x768f50, 0x637e42, 0x84a05c], grassDark: 0x4a6234, soil: 0x5e5440, soilDark: 0x4c4434, strata: 0x6a5e48, stone: [0x6e746a, 0x62685e, 0x7a8076], root: 0x3e3a2a },
  savanna: { grass: [0xd2bd5c, 0xdac566, 0xc4ae50, 0xe6d27c], grassDark: 0xa8903e, soil: 0xb07a4e, soilDark: 0x986642, strata: 0xc08a5c, stone: [0xb0a08a, 0xa2927c, 0xbeae98], root: 0x7a5232 },
  canopy: { grass: [0x92bd66, 0x9ac46e, 0x84af5a, 0xa4cb7a], grassDark: 0x6c934a, soil: 0xa37c5a, soilDark: 0x8d6a4d, strata: 0xb08a66, stone: [0xa49f93, 0x969185, 0xb2ada1], root: 0x6e5038 },
  desert: { grass: [0xe8cf94, 0xedd69e, 0xdcc286, 0xf6e4b2], grassDark: 0xc8a86a, soil: 0xd4a66c, soilDark: 0xbe905a, strata: 0xe0b880, stone: [0xc8a882, 0xb89a76, 0xd6b890], root: 0xa87a4a },
  crystal: { grass: [0x7fb8a8, 0x88c0b2, 0x72a99a, 0x9ad0c2], grassDark: 0x5a8a80, soil: 0x6c5a7e, soilDark: 0x5a4a6c, strata: 0x7c6a90, stone: [0x8a82a0, 0x7c7492, 0x9890ae], root: 0xc49cff },
  deep: { grass: [0x6f9e64, 0x78a66b, 0x63915a, 0x82af74], grassDark: 0x4e7a48, soil: 0x86664e, soilDark: 0x725643, strata: 0x937259, stone: [0x86908a, 0x78827c, 0x939c96], root: 0x5a4130 },
  frost: { grass: [0xeef3f8, 0xe4ecf4, 0xd6e2ee, 0xffffff], grassDark: 0xb4c8d8, soil: 0x8a8a92, soilDark: 0x74767e, strata: 0x9a9ca6, stone: [0xa8b2bc, 0x9aa4ae, 0xb6c0ca], root: 0xa8dcf4 },
  volcano: { grass: [0x5e524c, 0x665852, 0x544842, 0x72645c], grassDark: 0x3e3432, soil: 0x3a3230, soilDark: 0x2c2624, strata: 0x4a3e3a, stone: [0x5a5452, 0x4e4846, 0x686260], root: 0xff7428 },
  night: { grass: [0x4e8a7a, 0x568f80, 0x467e70, 0x64a494], grassDark: 0x386458, soil: 0x4e4458, soilDark: 0x403848, strata: 0x5a5066, stone: [0x6a7088, 0x5e647a, 0x767c94], root: 0x5ad8e0 },
  // Moon dust over grey rock.
  lunar: { grass: [0xc9c9cf, 0xd2d2d8, 0xbdbdc4, 0xe4e4ea], grassDark: 0x9a9aa4, soil: 0x7c7c86, soilDark: 0x5e5e68, strata: 0x8e8e98, stone: [0x6a6a74, 0x5c5c66, 0x7a7a84], root: 0xb4b4c0 },
  // Snow over blue glacier ice.
  glacier: { grass: [0xf4f9fd, 0xeaf3fa, 0xdde9f4, 0xffffff], grassDark: 0xbcd4e6, soil: 0x8fc4e0, soilDark: 0x5e96bc, strata: 0xc0e4f4, stone: [0xa0b8c8, 0x8ea6b8, 0xb4c8d6], root: 0xdff4ff },
  // Basalt crust cracked by lava.
  magma: { grass: [0x3c3030, 0x443636, 0x342a2a, 0x544442], grassDark: 0x241c1c, soil: 0x2a2020, soilDark: 0x1c1414, strata: 0x3a2a26, stone: [0x4a4040, 0x3e3434, 0x585050], root: 0xff5a14 },
  // Pink frosting on chocolate cake with cream layers.
  candy: { grass: [0xff9ccf, 0xffa8d6, 0xf48cc4, 0xffc4e4], grassDark: 0xe06aa8, soil: 0x8a5236, soilDark: 0x6a3c26, strata: 0xfff0dc, stone: [0xff6a7a, 0x8ad8ff, 0xfff27a], root: 0xffffff },
};

/** Worlds without plant life: no flowers, mushrooms or ferns on their ground. */
export const BARREN: ReadonlySet<SectionTheme> = new Set<SectionTheme>(['lunar', 'glacier', 'magma']);

/** Flower colours scattered over each biome's ground. */
export const BIOME_FLOWERS: Record<SectionTheme, number[]> = {
  entrance: [0xff6fa8, 0xffffff, 0xffd84d, 0xa98bff, 0xff7a4a],
  mushroom: [0xb87cff, 0xff8a5c, 0xffffff],
  blossom: [0xff8fc0, 0xffb6d6, 0xffffff, 0xff6fa8],
  ruins: [0xffd84d, 0xffffff, 0xff7a4a],
  autumn: [0xff7a2a, 0xe8384a, 0xffc040],
  swamp: [0xd8e070, 0xffffff],
  savanna: [0xff8a3a, 0xffd84d, 0xe8384a],
  canopy: [0xff6fa8, 0xffd84d, 0x7ac8ff, 0xffffff],
  desert: [0xff6fa8, 0xffd84d],
  crystal: [0x7fe3ff, 0xc49cff, 0xffffff],
  deep: [0xa98bff, 0xffffff, 0x7ac8ff],
  frost: [0x9ad8ff, 0xffffff],
  volcano: [0xff7428, 0xffc040],
  night: [0x7ff6ff, 0xc49cff, 0xfff2a0],
  lunar: [0xe8e8f0, 0x9ad8ff],
  glacier: [0x9ad8ff, 0xffffff],
  magma: [0xff5a14, 0xffb040],
  candy: [0xff4a8a, 0x8ad8ff, 0xfff27a, 0xb48cff, 0x7ae8a0],
};

/**
 * A small biome prop standing on a surface (a 2D silhouette in the x/y plane at depth `z`): snow
 * lumps, cacti, crystals, reeds, embers, glowing mushrooms... Returns false when the biome has
 * nothing special, so the caller draws its usual grass tuft. `h` is a stable random in [0, 1).
 */
export function biomeProp(theme: SectionTheme, g: VoxelGrid, x: number, y: number, z: number, h: number): boolean {
  const r = (n: number) => hash3(x, n, z, 31);
  switch (theme) {
    case 'lunar':
      if (h > 0.92 && r(20) > 0.85) {
        // A little flag planted in the dust
        for (let i = 0; i < 5; i++) g.set(x, y + i, z, 0xe8e8ee);
        for (let i = 1; i <= 3; i++) for (let j = 3; j <= 4; j++) g.set(x + i, y + j, z, (i + j) % 2 ? 0xe8384a : 0xffffff);
        g.set(x + 1, y + 4, z, 0x3a5ad8);
      } else if (h > 0.5) {
        // Crater rim
        g.set(x - 1, y, z, 0xd8d8de, 0.1);
        g.set(x, y, z, 0x8a8a94, 0.1);
        g.set(x + 1, y, z, 0x8a8a94, 0.1);
        g.set(x + 2, y, z, 0xd8d8de, 0.1);
      } else {
        // Moon rock
        g.set(x, y, z, jitter(0x8e8e98, x, y, z, 0.1), 0.1);
        g.set(x + 1, y, z, jitter(0x7a7a84, x, y, z, 0.1), 0.1);
        if (r(16) > 0.5) g.set(x, y + 1, z, 0x9a9aa4, 0.1);
      }
      return true;
    case 'candy': {
      if (h > 0.66) {
        // Candy cane with its hook
        const n = 4 + Math.floor(r(17) * 2);
        for (let i = 0; i < n; i++) g.set(x, y + i, z, i % 2 ? 0xffffff : 0xe8304a, 0.2);
        g.set(x + 1, y + n, z, 0xffffff, 0.3);
        g.set(x + 2, y + n - 1, z, 0xe8304a, 0.3);
      } else if (h > 0.33) {
        // Lollipop
        const c = [0xff4a8a, 0x8ad8ff, 0xfff27a, 0x7ae8a0][Math.floor(r(18) * 4)];
        for (let i = 0; i < 3; i++) g.set(x, y + i, z, 0xf4f0e8, 0.3);
        for (let dx = -1; dx <= 1; dx++) for (let dy = 0; dy < 3; dy++) g.set(x + dx, y + 3 + dy, z, dx === 0 && dy === 1 ? 0xffffff : c, 0.5);
      } else {
        // Gumdrop
        const c = [0xff6a7a, 0xb48cff, 0x7ae8a0, 0xffb040][Math.floor(r(19) * 4)];
        g.set(x, y, z, c);
        g.set(x + 1, y, z, shade(c, 0.9));
        g.set(x, y + 1, z, mixc(c, 0xffffff, 0.3));
      }
      return true;
    }
    case 'glacier':
    case 'frost':
      if (h > 0.5) {
        // Snow lump
        g.set(x, y, z, 0xffffff, 0.1);
        g.set(x + 1, y, z, 0xf0f6fc, 0.1);
        if (r(1) > 0.5) g.set(x, y + 1, z, 0xffffff, 0.1);
      } else {
        // Ice spike
        const n = 2 + Math.floor(r(2) * 3);
        for (let i = 0; i < n; i++) g.set(x, y + i, z, mixc(0x9ad8f4, 0xeaf8ff, i / n));
      }
      return true;
    case 'desert': {
      if (h < 0.55) {
        // Dry tuft
        g.set(x, y, z, 0xb8a060, 0.4);
        g.set(x + 1, y + 1, z, 0xc8b070, 0.7);
        return true;
      }
      // Cactus with one arm
      const n = 3 + Math.floor(r(3) * 3);
      for (let i = 0; i < n; i++) g.set(x, y + i, z, jitter(i === n - 1 ? 0x6fb04e : 0x4f9640, x, i, z, 0.1));
      const side = r(4) > 0.5 ? 1 : -1;
      g.set(x + side, y + 1, z, 0x4f9640);
      g.set(x + side, y + 2, z, 0x5aa048);
      if (r(5) > 0.6) g.set(x, y + n, z, 0xff6fa8);
      return true;
    }
    case 'crystal': {
      const c = [0xb98cff, 0x7fe3ff, 0xff8de0][Math.floor(r(6) * 3)];
      const n = 2 + Math.floor(r(7) * 4);
      for (let i = 0; i < n; i++) g.set(x, y + i, z, mixc(c, 0xffffff, (i / n) * 0.6));
      if (n > 3) g.set(x + 1, y, z, shade(c, 0.85));
      return true;
    }
    case 'magma':
    case 'volcano':
      if (h > 0.6) {
        // Glowing ember
        g.set(x, y, z, r(8) > 0.5 ? 0xff7428 : 0xffb040);
      } else {
        // Charred stump
        g.set(x, y, z, 0x2a2220);
        g.set(x, y + 1, z, 0x3a2e2a);
        if (r(9) > 0.5) g.set(x, y + 2, z, 0xff6a20);
      }
      return true;
    case 'swamp': {
      // Reed with a cattail
      const n = 3 + Math.floor(r(10) * 3);
      for (let i = 0; i < n; i++) g.set(x, y + i, z, shade(0x7a8a3e, 0.9 + i * 0.04), 0.2 + i * 0.15);
      g.set(x, y + n, z, 0x6a4628, 0.9);
      g.set(x, y + n + 1, z, 0x7a5232, 1);
      return true;
    }
    case 'blossom':
      // Fallen petals, the odd one drifting up a stem
      g.set(x, y, z, h > 0.5 ? 0xffb6d6 : 0xff8fc0, 0.3);
      if (r(11) > 0.7) g.set(x + 1, y, z, 0xffd0e4, 0.3);
      return true;
    case 'autumn':
      // Leaf pile
      g.set(x, y, z, 0xe0702a, 0.2);
      g.set(x + 1, y, z, 0xc8482a, 0.2);
      if (r(12) > 0.5) g.set(x, y + 1, z, 0xf0a040, 0.3);
      return true;
    case 'savanna': {
      // Tall dry grass
      const n = 2 + Math.floor(r(13) * 3);
      for (let i = 0; i < n; i++) g.set(x + (i === n - 1 && r(14) > 0.5 ? 1 : 0), y + i, z, shade(0xd8c070, 0.9 + i * 0.05), 0.3 + i * 0.2);
      return true;
    }
    case 'night':
      if (h > 0.55) {
        // Glowing mushroom
        g.set(x, y, z, 0xd8e8f0);
        g.set(x - 1, y + 1, z, 0x5ae8f0);
        g.set(x, y + 1, z, 0x9ff8ff);
        g.set(x + 1, y + 1, z, 0x5ae8f0);
        return true;
      }
      return false;
    case 'mushroom':
      if (h > 0.6) {
        g.set(x, y, z, 0xf2e8d4);
        g.set(x - 1, y + 1, z, 0xff5a4e);
        g.set(x, y + 1, z, 0xfff6e8);
        g.set(x + 1, y + 1, z, 0xff5a4e);
        return true;
      }
      return false;
    case 'ruins':
      if (h > 0.7) {
        // Broken column stub
        for (let i = 0; i < 2 + Math.floor(r(15) * 2); i++) {
          g.set(x, y + i, z, jitter(0xc2b8a2, x, i, z, 0.1));
          g.set(x + 1, y + i, z, jitter(0xb3a993, x, i, z, 0.1));
        }
        return true;
      }
      return false;
    default:
      return false;
  }
}

/** Foliage on logs and beams per biome (autumn leaves, blossom, snowy or ashen leaves...). */
const BIOME_LEAVES: Partial<Record<SectionTheme, number[]>> = {
  blossom: [0xffb6d6, 0xff8fc0, 0xffd0e4, 0xf8a0c8],
  autumn: [0xe0702a, 0xf0a040, 0xc8482a, 0xd88a30],
  savanna: [0xb8b048, 0xc8c058, 0xa8a040],
  desert: [0x9ab060, 0xa8bc6c, 0x8aa050],
  crystal: [0x9a7ae0, 0xb08cf0, 0x7fd0e8, 0x8a6ad0],
  frost: [0xe8f0f6, 0xd0e0ea, 0x9ab8a8, 0xf4f8fc],
  volcano: [0x5a3a2e, 0x6a4434, 0x4a3028],
  night: [0x2e6a6a, 0x387878, 0x245858, 0x5ad8e0],
  swamp: [0x6e8a3a, 0x5e7a34, 0x7e9a44],
  lunar: [0x9ad8ff, 0xb8e8ff, 0x7ac0e8, 0xd8f4ff],
  glacier: [0xf4f8fc, 0xe0ecf4, 0xc8dcea, 0xffffff],
  magma: [0x4a3028, 0x3a2620, 0xff7428],
  candy: [0xff9ccf, 0x8ad8ff, 0xfff27a, 0xb48cff],
};

/** What beams, planks and seesaws are made of: wood, but metal on the moon and wafer in Candy Land. */
const BIOME_WOOD: Partial<Record<SectionTheme, number[]>> = {
  lunar: [0xa8aeb8, 0x9aa0aa, 0xb4bac4, 0x8e949e],
  glacier: [0x9a7a5e, 0x8a6c52, 0xa6866a, 0x7e6248],
  magma: [0x4a3a32, 0x3e302a, 0x56443a, 0x342824],
  candy: [0xe8b878, 0xdcaa68, 0xf0c488, 0xd09a5a],
};

export function woodFor(theme: SectionTheme) {
  return BIOME_WOOD[theme] ?? WOOD;
}

/** Bark of logs (and the colour of their cut ends). */
export function barkFor(theme: SectionTheme): { bark: number; rings: [number, number] } {
  switch (theme) {
    case 'lunar':
      return { bark: 0x8a909a, rings: [0xc4cad4, 0xa8aeb8] };
    case 'magma':
      return { bark: 0x2e2420, rings: [0xff8a3a, 0xc8481a] };
    case 'candy':
      return { bark: 0x7a4428, rings: [0xfff0dc, 0xff9ccf] };
    case 'glacier':
      return { bark: 0x6a5444, rings: [0xe8f4fc, 0xc8dcea] };
    default:
      return { bark: 0x7a5232, rings: [0xd8a868, 0xc08e52] };
  }
}

export function leavesFor(theme: SectionTheme) {
  return BIOME_LEAVES[theme] ?? LEAF;
}

/** Colour of whatever hangs under floating ground (roots by default; icicles, crystals, drips). */
export function hangColor(theme: SectionTheme, t: GroundTint, k: number, len: number) {
  switch (theme) {
    case 'glacier':
    case 'frost':
      return mixc(0xeaf8ff, 0x9ad8f4, k / len);
    case 'lunar':
      return shade(0x8a8a94, 1 - k * 0.05);
    case 'candy':
      // Icing drips with a pink drop at the end
      return k === len ? 0xff7ab8 : 0xfff6fa;
    case 'crystal':
      return mixc(0xc49cff, 0x7fe3ff, k / len);
    case 'magma':
    case 'volcano':
      return k === len ? 0xffb040 : 0x3a2e2a;
    case 'night':
      return k === len ? 0x9ff8ff : shade(t.root, 0.6);
    default:
      return shade(t.root, 1 - k * 0.04);
  }
}

export const LEAF = [0x5cbf48, 0x4fae42, 0x6ccb50, 0x45a04a, 0x78d458];
export const LEAF_DEEP = [0x3f9a46, 0x358a40, 0x4aa84e, 0x2f7f3c];
export const BARK = [0x7a5232, 0x6a4628, 0x8a5e3a];
export const WOOD = [0xc08048, 0xb07240, 0xcc8c52, 0xa86a3a];
export const FLOWERS = [0xff6fa8, 0xffa0c8, 0xffffff, 0xffd84d, 0xa98bff, 0xff7a4a, 0x7ac8ff];
export const MOSS = [0x86b35f, 0x8fba67, 0x7aa856, 0x99c272];

/** Ellipsoid whose surface is pushed in and out by noise (rocks, bushes, canopies, hills). */
export function blob(g: VoxelGrid, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, paint: Paint, opts: { noise?: number; seed?: number; sway?: number; minY?: number; scale?: number } = {}) {
  const amt = opts.noise ?? 0.25;
  const seed = opts.seed ?? 0;
  const sc = opts.scale ?? Math.max(2, Math.min(rx, ry, rz) * 0.7);
  const minY = opts.minY ?? -Infinity;
  const ex = 1 + amt;
  for (let x = Math.floor(cx - rx * ex); x <= Math.ceil(cx + rx * ex); x++)
    for (let y = Math.max(Math.ceil(minY), Math.floor(cy - ry * ex)); y <= Math.ceil(cy + ry * ex); y++)
      for (let z = Math.floor(cz - rz * ex); z <= Math.ceil(cz + rz * ex); z++) {
        const dx = (x - cx) / (rx + 0.35);
        const dy = (y - cy) / (ry + 0.35);
        const dz = (z - cz) / (rz + 0.35);
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (d > ex) continue;
        const n = (noise3(x, y, z, sc, seed) - 0.5) * 2 * amt;
        if (d <= 1 + n) {
          const c = typeof paint === 'number' ? paint : paint(x, y, z);
          if (c !== null && c >= 0) g.set(x, y, z, c, opts.sway ?? 0);
        }
      }
}

/** Foliage paint: leaf colours mottled by noise, lit from the top, darker underneath. */
export function leafPaint(cy: number, ry: number, colors: number[], seed = 0) {
  return (x: number, y: number, z: number) => {
    // Large, soft patches of two neighbouring greens (not per-block speckle), lit from above.
    const n = noise3(x, y, z, 5, seed);
    const c = mixc(colors[0], colors[1 % colors.length], Math.min(1, Math.max(0, (n - 0.3) * 2.5)));
    const k = 0.86 + 0.2 * Math.min(1, Math.max(0, (y - (cy - ry)) / (2 * ry)));
    return jitter(shade(c, k), x, y, z, 0.07, seed);
  };
}

/** Single grass blade or tuft, 1–3 blocks tall, swaying. */
export function blade(g: VoxelGrid, x: number, y: number, z: number, h: number, c: number) {
  for (let i = 0; i < h; i++) if (!g.has(x, y + i, z)) g.set(x, y + i, z, shade(c, 1 + i * 0.08), 0.15 + i * 0.25);
}

/** Tiny flower: stem, a cross of petals and a yellow heart. */
export function flower(g: VoxelGrid, x: number, y: number, z: number, h: number, petal: number, stem = 0x4a9a36) {
  for (let i = 0; i < h; i++) g.set(x, y + i, z, stem, 0.2 + (i / h) * 0.6);
  const t = y + h;
  g.set(x, t, z, petal === 0xffd84d ? 0xff8a3a : 0xffd84d, 0.8);
  g.set(x + 1, t, z, petal, 0.8);
  g.set(x - 1, t, z, petal, 0.8);
  g.set(x, t, z + 1, petal, 0.8);
  g.set(x, t, z - 1, petal, 0.8);
  g.set(x, t + 1, z, shade(petal, 1.08), 0.9);
  // A leaf on the stem
  if (h >= 2) g.set(x + 1, y + 1, z, shade(stem, 1.15), 0.4);
}

/** Small mushroom: pale stem and a spotted dome cap. */
export function shroom(g: VoxelGrid, x: number, y: number, z: number, s: number, cap: number) {
  const stemH = Math.max(1, Math.round(s * 1.2));
  for (let i = 0; i < stemH; i++) g.set(x, y + i, z, 0xf2e8d4);
  const r = Math.max(1, Math.round(s));
  for (let dx = -r; dx <= r; dx++)
    for (let dz = -r; dz <= r; dz++) {
      const d = Math.hypot(dx, dz) / (r + 0.4);
      if (d > 1) continue;
      const hgt = d < 0.5 && r > 1 ? 2 : 1;
      for (let k = 0; k < hgt; k++) g.set(x + dx, y + stemH + k, z + dz, hash3(x + dx, k, z + dz, 4) > 0.78 ? 0xfff6e8 : jitter(cap, x + dx, y, z + dz, 0.06));
    }
}

/** Stone: a small rounded cluster with mossy top. */
export function pebble(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, r: number, stones: number[], moss = 0) {
  const base = pickc(rng, stones);
  blob(g, x, y, z, r * 1.2, r * 0.8, r, (xx, yy, zz) => (moss && yy >= y + r * 0.4 && noise3(xx, yy, zz, 2, 3) > 0.45 ? jitter(moss, xx, yy, zz, 0.1) : jitter(base, xx, yy, zz, 0.1)), { noise: 0.2, seed: rng.int(0, 999) });
}

/** Fern: arching fronds with leaflets, radiating from a point. */
export function fern(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, s: number, colors = LEAF) {
  const n = 5 + rng.int(0, 3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.next() * 0.5;
    const len = s * rng.range(0.8, 1.15);
    const c = pickc(rng, colors);
    const steps = Math.ceil(len * 1.5);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const px = x + Math.cos(a) * len * t;
      const pz = z + Math.sin(a) * len * t * 0.7;
      const py = y + Math.sin(t * Math.PI * 0.85) * s * 0.6;
      g.set(px, py, pz, shade(c, 0.85 + t * 0.25), 0.3 + t * 0.7);
      // Leaflets alternate along the frond
      if (k % 2 === 0 && t > 0.15 && t < 0.9) {
        g.set(px - Math.sin(a), py, pz + Math.cos(a) * 0.7, shade(c, 1.1), 0.4 + t * 0.6);
        g.set(px + Math.sin(a), py - 1, pz - Math.cos(a) * 0.7, shade(c, 0.95), 0.4 + t * 0.6);
      }
    }
  }
}

/** Leafy bush: a few overlapping mottled blobs with the odd berry or blossom. */
export function bush(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, s: number, colors = LEAF, berries = true) {
  const n = 3 + rng.int(0, 2);
  const berry = pickc(rng, [0xe8384a, 0xff6fa8, 0x7a4aff, 0xffd84d]);
  for (let i = 0; i < n; i++) {
    const ox = (i - (n - 1) / 2) * s * 0.7 + rng.range(-0.3, 0.3) * s;
    const r = s * rng.range(0.7, 1);
    const cy = y + r * 0.75;
    blob(g, x + ox, cy, z + rng.range(-0.3, 0.3) * s, r, r * 0.85, r * 0.8, (xx, yy, zz) => (berries && hash3(xx, yy, zz, 9) > 0.992 ? berry : leafPaint(cy, r, colors, i)(xx, yy, zz)), {
      noise: 0.3,
      seed: rng.int(0, 999),
      sway: 0.25,
      minY: y,
    });
  }
}

/** Hanging vine: a wiggly green strand with leaves, swaying more towards its tip. */
export function vine(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, len: number, c = 0x4fa83a) {
  let px = x;
  for (let i = 0; i < len; i++) {
    if (rng.chance(0.25)) px += rng.chance(0.5) ? 1 : -1;
    const sw = 0.2 + (i / len) * 0.8;
    g.set(px, y - i, z, shade(c, 0.9 + hash3(px, i, z) * 0.2), sw);
    if (i % 3 === 1) g.set(px + (i % 2 ? 1 : -1), y - i, z, shade(c, 1.2), sw);
  }
}

/** Jungle tree: flared roots, a grooved trunk, branches and a big mottled canopy with vines. */
export function tree(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, s: number, opts: { leaves?: number[]; vines?: boolean; fruit?: boolean } = {}) {
  const leaves = opts.leaves ?? LEAF;
  const h = Math.round(s * rng.range(2.4, 3.2));
  const r = Math.max(1, s * 0.22);
  const bark = pickc(rng, BARK);
  const barkPaint = (xx: number, yy: number, zz: number) => {
    const groove = Math.sin(Math.atan2(zz - z, xx - x) * 7 + yy * 0.15) > 0.6;
    return jitter(groove ? shade(bark, 0.78) : bark, xx, yy, zz, 0.1);
  };
  g.cylinder(x, z, y, y + h, r * 1.15, r * 0.75, barkPaint);
  // Flared roots
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + rng.next();
    g.line(x, y + r, z, x + Math.cos(a) * r * 2.4, y - 1, z + Math.sin(a) * r * 2.4, Math.max(0.5, r * 0.45), barkPaint);
  }
  // Branches reaching into the canopy
  const top = y + h;
  for (let i = 0; i < 3; i++) {
    const a = rng.next() * Math.PI * 2;
    g.line(x, top - s * 0.6, z, x + Math.cos(a) * s * 0.9, top + s * 0.2, z + Math.sin(a) * s * 0.5, Math.max(0.5, r * 0.5), barkPaint);
  }
  // Canopy of overlapping blobs
  const n = 4 + rng.int(0, 2);
  const seed = rng.int(0, 999);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.next();
    const rr = s * rng.range(0.7, 0.95);
    const cy = top + rng.range(-0.2, 0.5) * s;
    blob(g, x + Math.cos(a) * s * 0.85, cy, z + Math.sin(a) * s * 0.5, rr, rr * 0.75, rr * 0.8, leafPaint(cy, rr, leaves, seed), { noise: 0.3, seed: seed + i, sway: 0.4 });
  }
  const cy = top + s * 0.7;
  blob(g, x, cy, z, s * 1.05, s * 0.8, s * 0.9, leafPaint(cy, s * 0.8, leaves, seed), { noise: 0.3, seed: seed + 9, sway: 0.5 });
  // Fruit or blossoms peeking out
  if (opts.fruit) {
    const fc = pickc(rng, [0xff8a3a, 0xffd84d, 0xe8384a, 0xff6fa8]);
    for (let i = 0; i < 6; i++) {
      const a = rng.next() * Math.PI * 2;
      g.set(x + Math.cos(a) * s * 1.2, top + rng.range(-0.2, 0.6) * s, z + Math.abs(Math.sin(a)) * s * 0.9 + 1, fc, 0.4);
    }
  }
  if (opts.vines) for (let i = 0; i < 3; i++) vine(g, rng, Math.round(x + rng.range(-1, 1) * s), Math.round(top - s * 0.3), Math.round(z + s * 0.6), rng.int(Math.round(s * 0.6), Math.round(s * 1.6)));
}

/** Palm: ringed curving trunk, drooping fronds with leaflets and coconuts. */
export function palm(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, s: number) {
  const h = Math.round(s * 3.2);
  const lean = rng.range(-0.4, 0.4);
  let px = x;
  for (let i = 0; i <= h; i++) {
    const t = i / h;
    px = x + Math.sin(t * 1.3) * lean * s;
    const r = Math.max(0.5, s * (0.2 - t * 0.07));
    const ring = i % 3 === 0 ? 0x9a7048 : i % 3 === 1 ? 0xb88a5a : 0xc89a68;
    for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++)
      for (let dz = -Math.ceil(r); dz <= Math.ceil(r); dz++) if (Math.hypot(dx, dz) <= r + 0.35) g.set(px + dx, y + i, z + dz, jitter(ring, dx, i, dz, 0.06), t * 0.2);
  }
  const top = y + h;
  const green = pickc(rng, LEAF);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng.next() * 0.3;
    const len = s * rng.range(1.6, 2.1);
    const steps = Math.ceil(len * 1.3);
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const fx = px + Math.cos(a) * len * t;
      const fz = z + Math.sin(a) * len * t * 0.6;
      const fy = top + Math.sin(t * Math.PI * 0.7) * s * 0.6 - t * t * s * 0.9;
      g.set(fx, fy, fz, shade(green, 0.85 + t * 0.2), 0.4 + t * 0.6);
      if (t > 0.1 && t < 0.95) {
        g.set(fx - Math.sin(a), fy - 1, fz + Math.cos(a), shade(green, 1.1), 0.4 + t * 0.6);
        g.set(fx + Math.sin(a), fy - 1, fz - Math.cos(a), shade(green, 0.92), 0.4 + t * 0.6);
      }
    }
  }
  for (let i = 0; i < 3; i++) g.ellipsoid(px + rng.range(-1, 1), top - 1, z + rng.range(0, 1.5), 0.7, 0.7, 0.7, 0x6a4422);
}

/** Giant toy mushroom: thick stem with a ring, domed spotted cap and gills underneath. */
export function giantMushroom(g: VoxelGrid, rng: Rng, x: number, y: number, z: number, s: number, glow?: VoxelGrid) {
  const cap = pickc(rng, [0xff5a4e, 0xff8a5c, 0xb87cff, 0xff6fa0, 0x4ad8c8]);
  const h = Math.round(s * 2);
  g.cylinder(x, z, y, y + h, s * 0.32, s * 0.24, (xx, yy, zz) => jitter(0xf6ead6, xx, yy, zz, 0.05));
  g.cylinder(x, z, y + Math.round(h * 0.6), y + Math.round(h * 0.6), s * 0.42, s * 0.42, 0xeadcc4);
  const R = s * 1.15;
  for (let dx = -Math.ceil(R); dx <= Math.ceil(R); dx++)
    for (let dz = -Math.ceil(R); dz <= Math.ceil(R); dz++) {
      const d = Math.hypot(dx, dz * 1.1) / (R + 0.35);
      if (d > 1) continue;
      const top = Math.round(Math.sqrt(1 - d * d) * s * 0.75);
      g.set(x + dx, y + h, z + dz, d > 0.85 ? cap : 0xe8d2b0); // gills underneath
      for (let k = 1; k <= top + 1; k++) {
        const spot = noise3(x + dx, y + k, z + dz, 1.6, 77) > 0.72 && k >= top;
        g.set(x + dx, y + h + k, z + dz, spot ? 0xfff8ec : jitter(shade(cap, 0.85 + (k / (top + 1)) * 0.2), dx, k, dz, 0.05));
      }
    }
  if (glow) for (let i = 0; i < 5; i++) glow.set(x + rng.range(-R, R) * 0.7, y + h + s * 0.8 + 1, z + rng.range(0, R), 0xfff2a0);
}

/** Brick wall paint: offset courses, mortar seams and per-brick tint. */
export function brickPaint(stones: number[], mortar: number, bw = 4, bh = 2, seed = 0) {
  return (x: number, y: number, z: number) => {
    const row = Math.floor(y / bh);
    const off = row % 2 ? Math.floor(bw / 2) : 0;
    const col = Math.floor((x + off) / bw);
    const seamX = (x + off) % bw === 0;
    const seamY = y % bh === 0;
    if (seamX || seamY) return jitter(mortar, x, y, z, 0.05);
    const c = stones[Math.floor(hash3(col, row, Math.floor(z / bw), seed) * stones.length)];
    return jitter(c, x, y, z, 0.05);
  };
}

/** Mossy coat over existing voxels whose top is open: moss blankets and drips down the sides. */
export function mossOver(g: VoxelGrid, x0: number, x1: number, z0: number, z1: number, colors = MOSS, coverage = 0.55, seed = 0) {
  for (let x = x0; x <= x1; x++)
    for (let z = z0; z <= z1; z++) {
      const t = g.topAt(x, z);
      if (t === null) continue;
      if (noise3(x, 0, z, 3, seed) > 1 - coverage) {
        g.paint(x, t, z, jitter(colors[Math.floor(hash3(x, t, z, seed) * colors.length)], x, t, z, 0.06));
        if (hash3(x, z, seed, 2) > 0.5) g.set(x, t + 1, z, jitter(colors[0], x, t + 1, z, 0.1), 0.2);
      }
    }
}

export { mixc };
