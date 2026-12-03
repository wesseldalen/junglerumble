import type { SectionTheme } from './types';

/**
 * Worlds: whole different settings for a run (the jungle, the moon, an ice age...). A world only
 * changes how things look: its zones, ground, sky, liquid and weather. The track, its obstacles
 * and the physics are the same everywhere, so every world plays like the game always has.
 *
 * A multiplayer series plays race N in world N (see `worldForRace`).
 */

export type WorldId = 'jungle' | 'moon' | 'iceage' | 'volcano' | 'candy';

export interface Zone {
  name: string;
  theme: SectionTheme;
}

export interface WorldDef {
  id: WorldId;
  name: string;
  /** The zones it cycles through, ZONE_LENGTH metres each. */
  zones: Zone[];
}

export const WORLDS: Record<WorldId, WorldDef> = {
  jungle: {
    id: 'jungle',
    name: 'The Jungle',
    zones: [
      { name: 'Green Hollow', theme: 'entrance' },
      { name: 'Mushroom Glade', theme: 'mushroom' },
      { name: 'Blossom Grove', theme: 'blossom' },
      { name: 'Old Ruins', theme: 'ruins' },
      { name: 'Amber Woods', theme: 'autumn' },
      { name: 'Murky Swamp', theme: 'swamp' },
      { name: 'Golden Savanna', theme: 'savanna' },
      { name: 'High Canopy', theme: 'canopy' },
      { name: 'Sunbaked Dunes', theme: 'desert' },
      { name: 'Crystal Hollow', theme: 'crystal' },
      { name: 'Deep Thicket', theme: 'deep' },
      { name: 'Frost Peaks', theme: 'frost' },
      { name: 'Ember Ridge', theme: 'volcano' },
      { name: 'Moonlit Jungle', theme: 'night' },
    ],
  },
  moon: {
    id: 'moon',
    name: 'The Moon',
    zones: [
      { name: 'Sea of Tranquility', theme: 'lunar' },
      { name: 'Crater Fields', theme: 'lunar' },
      { name: 'The Dark Side', theme: 'lunar' },
    ],
  },
  iceage: {
    id: 'iceage',
    name: 'Ice Age',
    zones: [
      { name: 'Mammoth Steppe', theme: 'glacier' },
      { name: 'Frozen Falls', theme: 'glacier' },
      { name: 'Glacier Pass', theme: 'glacier' },
    ],
  },
  volcano: {
    id: 'volcano',
    name: 'Volcano Land',
    zones: [
      { name: 'Ash Plains', theme: 'magma' },
      { name: 'Lava Falls', theme: 'magma' },
      { name: 'The Caldera', theme: 'magma' },
    ],
  },
  candy: {
    id: 'candy',
    name: 'Candy Land',
    zones: [
      { name: 'Frosting Fields', theme: 'candy' },
      { name: 'Lollipop Lane', theme: 'candy' },
      { name: 'Chocolate River', theme: 'candy' },
    ],
  },
};

/** The worlds of a series, in order: race 1 in the first, race 2 in the second... */
export const WORLD_ORDER: WorldId[] = ['jungle', 'moon', 'iceage', 'volcano', 'candy'];

export function worldForRace(race: number): WorldId {
  return WORLD_ORDER[(Math.max(1, race) - 1) % WORLD_ORDER.length];
}

/**
 * The world being shown right now. The scene that builds a run sets it, and the backdrop, zone
 * gates and biome blending read it (they are shared between the menu and every run).
 */
export const activeWorld: { id: WorldId } = { id: 'jungle' };
