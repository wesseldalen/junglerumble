# junglerumble — Survive the Jungle

An endless 2D pixel-art jungle run. Pick one of eleven runners (a rat, crocodile, otter, dog, cat,
parrot, duck, penguin, chicken, chameleon or fox) and see how far you get, alone or online against up
to seven friends: the level is generated while you
play and never ends, and the Creeping Bramble keeps closing in from behind. Characters are
cosmetic; all share the same physics.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # simulation + physics tests, incl. a bot that beats the whole level
npm run build      # static production build in dist/
npm run test:e2e -- http://localhost:5173 ./shots   # browser smoke test (uses installed Chrome)
# online multiplayer: see "Online multiplayer" below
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
- **Characters:** eleven block animals in `src/render/characters/voxel` (rat, crocodile, otter,
  dog, cat, chameleon, fox, and the birds: parrot, duck, penguin and chicken, whose arms are
  flapping wings), all animated by one shared procedural animator.
- **UI:** smoked-glass panels, Space Grotesk and Inter type, one muted gold accent.

## Online multiplayer

**Play online** on the main menu: create a lobby (you're the host) or join one with its 5-letter code
or an invite link (`?room=CODE`). Up to 8 runners pick their animals and press Ready; the host
starts, everyone gets the same countdown, and all run the same seeded jungle together. Last runner
standing wins; everyone sees the same results, and the host can play again or go back to the lobby.
Single-player is untouched and doesn't load any of this (Firebase is a separate chunk loaded on
demand).

### Running it locally (Firebase Emulator Suite)

The emulators need Java 11+ (`brew install openjdk`, or any JDK on your `PATH`).

```bash
npm run emulators   # Auth + Realtime Database emulators (ports 9099 / 9000)
npm run dev         # with no Firebase config in dev, the game talks to the emulators
```

Open the game in two or more tabs or browsers: each tab is its own anonymous player (session
persistence), and a refresh keeps you the same player in the same room. Phones on the same network
work too (the emulators listen on all interfaces).

```bash
npm run test:rules  # security rules tests (starts the database emulator itself)
npm run test:mp     # 4 separate browser sessions play through lobby, match, results, play
                    # again, a disconnect and a host leaving (needs emulators + dev server running)
```

### Deploying with a real Firebase project

1. Create a project, enable **Authentication → Anonymous** and the **Realtime Database**.
2. Copy `.env.example` to `.env.local` and fill in the web app config (public identifiers, not
   secrets; never put service-account keys in the frontend).
3. Deploy the rules: `npx firebase deploy --only database --project <your-project-id>`.
4. `npm run build` and deploy `dist/` as before (on Vercel, add the `VITE_FIREBASE_*` variables).

### How it works

```
src/net/
  firebase.ts, auth.ts      init (env config or emulators), anonymous sign-in
  roomCode.ts, rooms.ts     codes, create/join/leave (transactions), host operations
  presence.ts, clock.ts     onDisconnect presence, shared server clock
  session.ts, store.ts      the room you're in: focused listeners, host hand-over, UI actions
  match/MatchSession.ts     one round on this device: same seed, fixed 60 Hz steps on the server clock
  match/HostAuthority.ts    host: applies everyone's inputs, decides deaths and the winner, publishes
  match/ClientSync.ts       others: send inputs, predict + reconcile own runner, interpolate the rest
src/render/MultiplayerScene.tsx   all runners with name tags, camera follows you (then the leader)
src/ui/multiplayer/               home, lobby, in-round HUD + countdown, results
database.rules.json               security rules (tests in src/net/__tests__/database.rules.ts)
```

- **Host-authoritative.** The host's browser runs the one authoritative simulation. Other players
  send compact inputs (throttled to at most ~15/s while they change, plus a heartbeat; jump
  presses are counted so none get lost) and the host publishes snapshots 12 times a second
  (positions, velocities, packed flags, animation, deaths). Rendering runs at the normal frame rate
  regardless.
- **Same world everywhere.** Every client builds the level from the round's seed and steps it at a
  fixed rate from the same server-clock start time, so platforms, hazards and the bramble line up.
- **Prediction and reconciliation.** Your own runner moves instantly on your device. Each snapshot
  is compared with where you were one trip earlier (the host applies your inputs that much later);
  small differences are eased out, large ones snap. Other runners are drawn ~120 ms in the past,
  interpolated between snapshots.
- **Only the host decides.** A client's own simulation never eliminates anyone; deaths, the
  ranking and the winner come from the host, and the rules let only the host write snapshots,
  results and room status.

Database layout (lobby listeners never see the high-frequency nodes):

```
rooms/{CODE}/ hostId, status (lobby → countdown → playing → results → lobby), createdAt, maxPlayers
              slots/{0..7}: uid             a seat; claiming one is joining (enforces the cap of 8)
              players/{uid}: name, character, ready, connected, slot, joinedAt
              match: round, seed, startAt, roster      written by the host per round
              snap: r, k, t, c, p/{uid}               host → all, ~12 Hz
              result: round, winner, ranking          host only
              inputs/{uid}: r, s, b, j                each player → host
```

The rules (tested against the emulator): only signed-in players can read rooms, and only by code;
you can only write your own player entry and inputs; your entry must point at the seat you hold;
seats can only be claimed in the lobby (no joining a running match); only the host starts rounds,
publishes snapshots and results and changes the status, along valid transitions only; a player
may take over as host only when the host is disconnected or gone; all data is shape- and
size-validated.

Connections: presence uses `onDisconnect` (you're marked disconnected and your inputs are dropped
when the tab closes or the network goes; Firebase reconnects automatically and presence is
re-armed). A runner who disconnects mid-round is out after 2.5 s. If the host leaves or
disconnects mid-round, everyone is told the match ended, the longest-seated connected player
becomes host and the room returns to the lobby (no live host migration). A refresh rejoins your
room. Rooms aren't deleted when someone drops; the last host to leave deletes the room.

**Known limitations of this first version**

- Client-hosted authority suits casual play but isn't cheat-proof: a modified host client could
  cheat. `HostAuthority` (inputs in, snapshots and results out) is the seam where a dedicated
  server running the same `GameSimulation` would slot in.
- The host's connection quality affects everyone, and a host's runner has no latency. A host whose
  tab is hidden keeps simulating from a background timer, but browsers throttle it (keep the tab
  open for the best round).
- Under latency, a timing-tight death can differ from what your screen showed for a moment (the
  host's verdict wins). Platforms another runner crumbles are only exact on the host's screen.
- Abandoned rooms (everyone closed their browser) stay in the database. The rules allow deleting
  rooms older than 6 hours; a scheduled Cloud Function with admin access should prune them.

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
- **Multiplayer.** Players live in a `Map<id, PlayerState>` and each gets an `InputState` via
  `setInput(id, input)`. Online play (`src/net`) feeds remote inputs into the host's simulation;
  clients mark remote players `external` (driven by snapshots) and run with `authority: false`
  (no local eliminations). See "Online multiplayer".
- **Level as data.** The endless generator emits plain `LevelDef` chunks built with a small DSL;
  the simulation appends and prunes them. A reflex bot test (`src/game/__tests__/autopilot.ts`)
  proves generated runs are passable.
