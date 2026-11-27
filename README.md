# junglerumble — Survive the Jungle

An endless 2D pixel-art jungle run. Pick one of eight runners (a rat, crocodile, otter, dog, cat,
parrot, duck or penguin) and see how far you get: the level is generated while you
play and never ends, and the Creeping Bramble keeps closing in from behind. Characters are
cosmetic; all share the same physics.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # simulation + physics tests, incl. a bot that beats the whole level
npm run build      # static production build in dist/
npm run test:e2e -- http://localhost:5173 ./shots   # browser smoke test (uses installed Chrome)
```

`?preview=rat&angle=35&anim=run` shows a character model sheet (rat | croc | otter | dog).

**Deploy:** `dist/` is a static site. On Vercel, import the repo; the defaults (Vite preset,
`npm run build`, output `dist`) work as-is.

## What's in the jungle

- **Endless level:** `src/game/level/endless.ts` generates a band of thin floating platforms over
  the water just ahead of the player: one route that wanders up and down (each platform at most
  1.4 m higher or lower than the last), laid out in 8 m cells. Ways to get around: grass slabs,
  logs, crumbling stones, gliding platforms, collapsing plank bridges, seesaws, rope swings over
  open water, mushrooms to bounce across wide water, and long (two- or three-cell) platforms.
- **Forks:** now and then a springy mushroom sits low in a gap. Jump the gap to stay on the low
  route, or drop onto the mushroom to bounce up to a high route of branches 5.8 m above it (longer
  gaps, crumbling stones, swooping birds, no ground obstacles). Both lead on; with several players
  in a run they can split up.
- **Obstacles:** almost every cell carries something. Long platforms get the ground obstacles, past
  where a jump onto them lands: spikes, thorns, stompable creatures, boars, swinging spiked balls,
  crate walls, crushers (wait for them to rise), dart-trap stones (jump the darts; they hold fire at
  point blank), spiked rollers (can't be stomped), pop-up floor spikes (they rattle, then stab up
  on a timer), TNT (touch it and run), snapjaw plants in stone pots (wait for them to sink), spore
  puffers (stomp them before they puff), hopping frogs, and barrel stacks rolling barrels back at
  you along a whole platform (barrels smash before the landing area). Above the route: falling rocks and branches
  (keep moving), bees just above a full jump, birds that swoop from behind. Fish leap from the water
  in the wider gaps. Nothing sits overhead where you have to stand and wait.
  The simulation drops everything far behind (`GameSimulation.streamWorld`).
  Difficulty ramps over the first 650 m (wider gaps, faster crushers and darts, rollers and boars);
  every 200 m a new biome begins (see **Biomes** below). Runs are seeded. A reflex-bot test proves six
  seeds can be run for 1.5 km, and another that every fork's mushroom lands you on the high route.
- **Biomes:** 14 biomes cycle every 200 m (`ZONES` in `endless.ts`): Green Hollow, Mushroom
  Glade, Blossom Grove, Old Ruins, Amber Woods, Murky Swamp, Golden Savanna, High Canopy,
  Sunbaked Dunes, Crystal Hollow, Deep Thicket, Frost Peaks, Ember Ridge and Moonlit Jungle. Each
  has its own ground palette and props (snow and icicles, cacti, crystals, reeds, lava cracks,
  glowing mushrooms...), recolours the panorama's trees and sky, and brings its own water (lava at
  Ember Ridge), light, weather particles and footstep particles (`src/render/world/biomes.ts`).
  Around each border everything blends over ±16 m, and a gate stands at the border with the new
  biome's emblem and the distance on its banner (`src/render/world/ZoneGates.tsx`).
- **2D view:** an orthographic camera looks straight at the track and moves in whole pixels, so
  nothing shimmers (`src/render/camera/CameraRig.tsx`). The frame renders at ~520 rows and is
  scaled up with nearest-neighbour filtering.
- **Backdrop:** `src/render/world/Backdrop.tsx` shows the painted panorama
  (`src/assets/background.png`, from `ideas/`) as a slow parallax layer that mirrors at its edges
  to tile endlessly, softened with a strong haze so the track always reads first, plus a calm water strip in the pits.
- **The Bramble:** a towering wall of writhing, thorn-studded tendrils with glowing red eyes and
  a pulsing red glow at its edge (`src/render/entities/Bramble.tsx`).
- **Turf slabs:** the thin floating platforms (`buildSlab` in `src/render/entities/Terrain.tsx`)
  have a bright grass edge, a mid tone dripping into a strip of soil, a shallow rounded underside
  with dangling roots, cushion overhangs at the ends and sparse tufts and flowers on top.
- **Blocks:** characters, terrain and platforms are built from voxels (`src/render/voxel`), with
  baked block ambient occlusion. Terrain builds only its visible front layer, and new pieces are
  meshed a few per frame (`buildQueue.ts`) so streaming never hitches. Enemies and hazards are
  modelled smooth and converted to blocks at runtime (`voxelize.tsx`).
- **Characters:** eight block animals in `src/render/characters/voxel` (rat, crocodile, otter,
  dog, cat, and the birds in `birds.ts`: parrot, duck and penguin, whose arms are flapping
  wings), all animated by one shared procedural animator.
- **UI:** smoked-glass panels, Space Grotesk and Inter type, one muted gold accent.

## Controls

| Action | Keyboard | Touch | Gamepad |
| --- | --- | --- | --- |
| Move | A / D, ← / → | ◀ ▶ buttons | Left stick / D-pad |
| Jump (hold = higher) | Space, W, ↑ | ▲ button | A / B |
| Sprint | Shift | » button | X / RB / RT |
| Pause | Esc, P | ❚❚ button | — |

## Architecture

```
src/
  game/                 ← pure TypeScript simulation, no React / rendering
    GameSimulation.ts     authoritative state + step(dt); players keyed by id
    types.ts              PlayerState, InputState, GameEvent, entity runtimes
    config.ts             movement / chase tuning
    systems/              player, platforms, enemies, hazards, rules (elimination, stomping, chase, goal)
    physics/              PhysicsAdapter interface + Rapier implementation (character controller)
    level/                LevelDef data types, LevelBuilder DSL, the endless generator
    input/                keyboard + touch + gamepad → InputState
    state/                zustand stores: app flow/HUD, settings, persisted stats
  render/               ← React Three Fiber views that *read* simulation state each frame
    GameScene.tsx         wires sim into Rapier's step loop; events → audio/particles/UI
    characters/           four block-built character models + one shared animator
    voxel/                voxel grid + mesher, block builders, runtime voxelizer
    entities/ world/ effects/ camera/
  ui/                   ← HTML overlay: menu, HUD, pause, results, settings, touch controls
  audio/                ← Web Audio synth: SFX + generative music
```

Key ideas:

- **Simulation is separate from rendering.** `GameSimulation.step(dt)` advances everything and
  emits `GameEvent`s; render components never mutate game state. Tests run the exact same code
  headlessly with real Rapier physics.
- **Physics through an adapter.** Players are kinematic capsules moved by Rapier's
  `KinematicCharacterController` (swept collisions, sliding, snap-to-ground, autostep).
  Platforms are fixed bodies teleported each step; riding a moving platform is an exact carry
  applied by the simulation.
- **Multiplayer-ready.** Players live in a `Map<id, PlayerState>` and each gets an `InputState`
  via `setInput(id, input)`. A networked version can feed remote inputs (or replicate state)
  without touching gameplay systems. No networking code exists yet.
- **Level as data.** The endless generator emits plain `LevelDef` chunks built with a small DSL;
  the simulation appends and prunes them. A reflex bot test (`src/game/__tests__/autopilot.ts`)
  proves generated runs are passable.
