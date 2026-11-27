/**
 * Playable characters. Purely cosmetic: every character uses the same physics and hitbox so
 * runs (and future multiplayer races) stay fair.
 */
export type CharacterId = 'rat' | 'croc' | 'otter' | 'dog' | 'cat' | 'parrot' | 'duck' | 'penguin' | 'chicken' | 'chameleon' | 'fox';

export interface CharacterInfo {
  id: CharacterId;
  name: string;
  species: string;
  tagline: string;
  /** UI accent colour. */
  color: string;
}

// Block-built models in src/render/characters/voxel.
export const CHARACTERS: CharacterInfo[] = [
  { id: 'rat', name: 'Scurry', species: 'Rat', tagline: 'Small, sneaky, never stops', color: '#b9aca2' },
  { id: 'croc', name: 'Snapper', species: 'Crocodile', tagline: 'All teeth, no brakes', color: '#6cc04a' },
  { id: 'otter', name: 'Pebble', species: 'Otter', tagline: 'Slick, quick and splashy', color: '#c08250' },
  { id: 'dog', name: 'Biscuit', species: 'Dog', tagline: 'Good pup, great jumper', color: '#f0a850' },
  { id: 'cat', name: 'Mango', species: 'Cat', tagline: 'Always lands on its feet', color: '#e8934a' },
  { id: 'parrot', name: 'Rio', species: 'Parrot', tagline: 'Loud, proud and colourful', color: '#e0443c' },
  { id: 'duck', name: 'Puddles', species: 'Duck', tagline: 'Waddles fast, quacks faster', color: '#f2b23a' },
  { id: 'penguin', name: 'Pip', species: 'Penguin', tagline: 'Cool under pressure', color: '#5a6a8a' },
  { id: 'chicken', name: 'Nugget', species: 'Chicken', tagline: 'Flaps hard, never chickens out', color: '#f2ece0' },
  { id: 'chameleon', name: 'Twig', species: 'Chameleon', tagline: 'Blends in, sticks every landing', color: '#5cbc3c' },
  { id: 'fox', name: 'Ember', species: 'Fox', tagline: 'Quick, clever, gone in a flash', color: '#e0782a' },
];

export const characterById = (id: CharacterId) => CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];

export const isCharacterId = (v: unknown): v is CharacterId => CHARACTERS.some((c) => c.id === v);
