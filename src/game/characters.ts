/**
 * Playable characters. Purely cosmetic: every character uses the same physics and hitbox so
 * runs (and future multiplayer races) stay fair.
 */
export type CharacterId = 'xenguin' | 'trirectankey' | 'crabylon' | 'frogaxon';

export interface CharacterInfo {
  id: CharacterId;
  name: string;
  species: string;
  tagline: string;
  /** UI accent colour. */
  color: string;
}

// Rigged CC0 models from public/models (see src/render/characters/GlbCharacter.tsx).
export const CHARACTERS: CharacterInfo[] = [
  { id: 'xenguin', name: 'Xenguin', species: 'Penguin', tagline: 'Cool head, quick flippers', color: '#5ab4ff' },
  { id: 'trirectankey', name: 'Trirectankey', species: 'Monkey', tagline: 'Knuckles first, brakes never', color: '#ff9a4a' },
  { id: 'crabylon', name: 'Crabylon', species: 'Crab', tagline: 'Scuttles fast, pinches faster', color: '#ff6a5a' },
  { id: 'frogaxon', name: 'Frogaxon', species: 'Frog', tagline: 'Born to leap', color: '#7fd45a' },
];

export const characterById = (id: CharacterId) => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];

export const isCharacterId = (v: unknown): v is CharacterId => CHARACTERS.some((c) => c.id === v);
