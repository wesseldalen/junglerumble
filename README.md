# junglerumble — Survive the Jungle

A colourful 3D jungle survival platformer. Pick a runner (Puddles the duck, Snapper the
crocodile, Pebble the otter or Biscuit the dog) and survive five jungle sections to the Canopy Shrine,
outrunning the Creeping Bramble. Characters are cosmetic; all share the same physics.

Built with React, TypeScript, Vite, Three.js, React Three Fiber, drei and Rapier physics.
All art (models, textures) and audio (sound effects and music) are generated procedurally at
runtime, so there are no external assets.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # simulation + physics tests, incl. a bot that beats the whole level
npm run build      # static production build in dist/
npm run test:e2e -- http://localhost:5173 ./shots   # browser smoke test (uses installed Chrome)
```

`?section=N` (2–5) starts a run at a later section, for practice and level testing.
`?preview=xenguin&angle=35&anim=run` shows a character model sheet (xenguin | trirectankey | crabylon | frogaxon).

**Deploy:** `dist/` is a static site. On Vercel, import the repo; the defaults (Vite preset,
`npm run build`, output `dist`) work as-is.

## What's in the jungle

One soft, toy-like art direction for everything, all modelled procedurally in code (no image
textures):

- **Shapes:** big, rounded, chunky forms. Smooth spheres, soft blobs, rounded boxes, puffy leaves
  with thickness (`src/render/geometry.ts`, `src/render/assets/kit.ts`).
- **Materials:** one shared soft shading (`src/render/softShading.ts`) on every lit material: a
  gentle fresnel rim and colourful shadow sides, satin highlights instead of gloss.
- **Track:** sculpted terrain (`src/render/entities/Terrain.tsx`): a rounded grass cushion with
  drips over a layered soil body, identical from start to goal and tinted per section.
- **Scenery:** 3D layers built in chunks (`src/render/world/decor.ts`): bushes, ferns, boulders
  and toadstools up close; round trees, palms and giant mushrooms behind; then soft hills,
  stepped temples and cliffs with animated waterfalls, and puffy clouds. Pastel fog adds depth.
- **Lighting:** a strong sky fill with a warm, gentle sun, soft-edged shadows, N8AO ambient
  occlusion, very restrained bloom and neutral tone mapping (colours stay saturated).
- **Characters:** four rigged CC0 models in `public/models` (Xenguin, Trirectankey, Crabylon,
  Frogaxon). They have no animation clips, so `GlbCharacter.tsx` drives their bones from the
  shared procedural animator (run, jump, fall, victory, knock-out), with per-model bone maps in
  `CharacterModel.tsx`.
- **UI:** cream pill buttons and panels with chunky press-down edges, Fredoka and Nunito type.

- **Platforms:** mossy stone ledges, carved glyph ruins, stone slabs, rope bridges (some collapse),
  moving beams, lifts, a **rope swing**, a **seesaw** that tilts under you, crumbling stones,
  bouncy toadstools, logs and branches, and **crates** you can smash from below or by landing hard.
- **Hazards:** toy spike strips, poison thorn vines, falling boulders and branches, a spiked
  iron ball on a chain, stone crushers, dart statues, **rolling barrels** and **TNT** (lit by touch).
- **Enemies:** ladybug, hopping beetle, bee, dive-bombing **bluebird**, charging **boar**,
  **snail** (its shell is a bounce pad), **caterpillar**, purple spore piranha, spiky puffball and
  the pot piranha. Most can be stomped; spiky ones can't.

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
    level/                LevelDef data types, LevelBuilder DSL, the jungle level
    input/                keyboard + touch + gamepad → InputState
    state/                zustand stores: app flow/HUD, settings, persisted stats
  render/               ← React Three Fiber views that *read* simulation state each frame
    GameScene.tsx         wires sim into Rapier's step loop; events → audio/particles/UI
    characters/           four rigged character models + one shared animator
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
- **Level as data.** Levels are plain `LevelDef` objects built with a small DSL. A reflex bot
  test (`src/game/__tests__/autopilot.ts`) proves the level can be completed.
