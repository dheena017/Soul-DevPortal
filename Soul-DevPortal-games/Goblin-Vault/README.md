# Goblin Vault Inc.

Goblin Vault Inc. is a responsive browser-based dungeon idle tycoon built with React, TypeScript, and Vite. Build and upgrade traps, direct goblin crews, excavate deeper dungeon floors, repel waves of heroes, open boss chests, and prestige for permanent Vault Gems.

The game runs entirely in the browser. Progress is stored in `localStorage`, gameplay uses a requestAnimationFrame simulation loop, and CrazyGames SDK integration activates automatically when the app is hosted in CrazyGames or SDK local-test mode.

## Features

- **Wave-based dungeon defense** with regular raiders, boss heroes, breaching enemies, perfect-defense rewards, and auto-advance
- **Six trap types**: Iron Spike Pit, Sawblade Pendulum, Frost Rune, Flame Brazier, Lightning Coil, and Boulder Chute
- **Trap synergies**, trap mastery levels, floor-specific trap damage, and saved/applyable floor blueprints
- **Six goblin roles**: Mechanic, Scavenger, Enforcer, Alchemist, Hauler, and Engineer
- **Twenty excavatable dungeon floors** across multiple strata, including configurable biome traits and themed visuals
- **Hero bestiary** and named boss encounters with persistent defeat records
- **Boss treasure chests** with gold, gems, and relic upgrades
- **Three dungeon spells**: Meteor Shower, Deep Freeze, and Gold Rush
- **Prestige system** with five permanent upgrades and run-reset rebirth
- **Contracts**, achievements-style progression goals, and claimable gem/gold rewards
- **Offline earnings** with a 12-hour cap and a saved-game load report
- **Desktop and mobile layouts**, touch controls, sound, music, reduced motion, and multiple dungeon themes
- **CrazyGames SDK v3** support for loading/gameplay signals, rewarded ads, midgame ads, happytime events, and responsive banners

## Gameplay Overview

1. Start or continue a dungeon from the title screen.
2. Place traps in each floor's three trap slots.
3. Hire goblin crews to improve trap reload speed, damage, gold yield, stuns, and other floor bonuses.
4. Defend against generated hero waves and named boss waves.
5. Tap active enemies or collect dropped coins and chest rewards.
6. Excavate deeper floors with gold to access stronger traps and biome bonuses.
7. Complete contracts and build Trap Mastery.
8. Prestige once enough run gold is available to earn Vault Gems and unlock permanent upgrades.

The management dock supports `x1`, `x10`, and `MAX` purchase modes for traps and crew bulk purchases.

## Tech Stack

| Area | Technology |
| --- | --- |
| UI | React 19 |
| Language | TypeScript 7 / ES2022 |
| Build tooling | Vite 8 |
| Styling | Tailwind CSS 4 and custom CSS |
| Icons | Lucide React |
| Animation | Motion, CSS animations, canvas/VFX code |
| Platform | CrazyGames SDK v3 |
| Persistence | Browser `localStorage` |

## Getting Started

### Prerequisites

- Node.js 20 or newer
- npm

### Install

```bash
npm install
```

### Development

```bash
npm run dev
```

Vite serves the game on `http://localhost:3000` and is exposed on `0.0.0.0`.

### Production build

```bash
npm run build
```

The production bundle is written to `dist/`.

### Preview the build

```bash
npm run preview
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server on port 3000 |
| `npm run build` | Create a production build in `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run the TypeScript compiler with no emitted files |
| `npm run clean` | Remove `dist/` and `server.js` |

## Environment and API Configuration

No environment variable is required for normal local gameplay.

The repository includes `.env.example` for AI Studio metadata compatibility, but the current codebase does not call Gemini or any server-side API. The `GEMINI_API_KEY` and `APP_URL` placeholders are therefore not used by the game at runtime.

CrazyGames SDK support is loaded by [index.html](index.html). Ads and SDK lifecycle events remain disabled outside an active CrazyGames or SDK local-test environment.

## Project Structure

```text
Goblin Vault/
├── index.html                 # HTML shell, preloader, metadata, CrazyGames SDK script
├── package.json               # Dependencies and npm scripts
├── tsconfig.json              # TypeScript and bundler configuration
├── src/
│   ├── App.tsx                # Root screen/modal/layout orchestration
│   ├── main.tsx               # React entry point
│   ├── index.css              # Global styles and Tailwind integration
│   ├── assets/                # Local artwork and asset path definitions
│   ├── canvas/                # Dungeon scene and interactive canvas
│   ├── characters/
│   │   ├── goblins/           # Goblin data, AI, and rendering
│   │   └── heroes/            # Hero/boss archetypes and rendering
│   ├── components/
│   │   ├── ads/               # CrazyGames banner component
│   │   ├── dock/              # Traps, goblins, vault, and contract panels
│   │   ├── dungeon/           # Dungeon HUD and spell/excavation controls
│   │   ├── layout/            # Title, desktop, and mobile layouts
│   │   └── modals/            # Chest, prestige, settings, bestiary, and other dialogs
│   ├── elements/
│   │   ├── floors/            # Biomes and floor rendering
│   │   ├── loot/              # Chest rewards and relic data
│   │   ├── traps/             # Trap definitions, mastery, blueprints, and synergies
│   │   └── vfx/               # Particle and floating-text effects
│   ├── engine/
│   │   ├── simulation.ts      # Core realtime game loop and wave logic
│   │   ├── storage.ts         # Save migration, offline earnings, and localStorage
│   │   ├── audio.ts           # Procedural sound effects and ambience
│   │   ├── musicPlayer.ts     # Playlist and music playback state
│   │   ├── musicTracks.ts     # Music track definitions
│   │   └── crazyGamesSdk.ts   # CrazyGames SDK wrapper
│   ├── hooks/
│   │   └── useGameEngine.ts   # React bridge to simulation and persistent state
│   ├── progression/
│   │   ├── contracts/         # Contract catalog and claim logic
│   │   ├── prestige/          # Rebirth upgrades and gem calculations
│   │   ├── spells/            # Dungeon spell catalog
│   │   ├── vault/             # Vault and tap upgrade definitions
│   │   └── waves/             # Wave blueprints and enemy counts
│   ├── types/                 # Shared game, character, element, and progression types
│   └── utils/                 # Formatting and bulk-purchase math
└── dist/                      # Generated production output
```

## Core Architecture

### React and state

[App.tsx](src/App.tsx) owns the title/game screen, selected dock tab, mobile section, modal visibility, pause/ad state, and displayed callbacks.

[useGameEngine.ts](src/hooks/useGameEngine.ts) loads persistent state and owns mutable refs for the simulation. It exposes a snapshot and a stable action object to the UI.

The snapshot is copied periodically to React state; the main simulation state remains mutable for high-frequency canvas and animation updates.

### Simulation loop

[simulation.ts](src/engine/simulation.ts) performs frame-based updates for:

- Hero and boss spawning
- Trap targeting and cooldowns
- Goblin AI and visual synchronization
- Wave progression and intermissions
- Hero deaths, breaches, gold drops, and boss chests
- Spells, caravans, frenzy, gold rush, and timed effects
- Particles, floating text, and screen shake

The loop is requestAnimationFrame-based and is paused by the React `isPlaying` state. Simulation speed can be changed between `1x` and `2x`.

### Persistence

[storage.ts](src/engine/storage.ts) provides default state creation, save/load, legacy save migration, offline earnings calculation, and save clearing.

- Save key: `goblin_vault_inc_save_v1`
- Save format: versioned JSON in `localStorage`
- Automatic save interval: every 5 seconds while playing
- Additional saves occur on `beforeunload`, visibility change, and many player actions
- Offline earnings are awarded after at least 15 seconds away and are capped at 12 hours

### Combat and progression

- Trap data and balance: [trapData.ts](src/elements/traps/trapData.ts)
- Synergies: [synergyRules.ts](src/elements/traps/synergyRules.ts)
- Trap mastery: [trapMastery.ts](src/elements/traps/trapMastery.ts)
- Goblin roles: [goblinData.ts](src/characters/goblins/goblinData.ts)
- Wave blueprints: [waveSystem.ts](src/progression/waves/waveSystem.ts)
- Hero and boss data: [heroData.ts](src/characters/heroes/heroData.ts) and [bossData.ts](src/characters/heroes/bossData.ts)
- Prestige: [prestigeData.ts](src/progression/prestige/prestigeData.ts) and [prestigeLogic.ts](src/progression/prestige/prestigeLogic.ts)

## Audio and Visuals

The game uses local generated/JPEG artwork in [src/assets/images](src/assets/images). The title and boss/chest portraits fall back to icons or gradients if image loading fails.

[audio.ts](src/engine/audio.ts) creates procedural Web Audio effects and procedural ambience. [musicPlayer.ts](src/engine/musicPlayer.ts) manages music tracks, playlist/loop/shuffle modes, volume, and session lifecycle.

The canvas and VFX systems render the dungeon, heroes, goblins, traps, loot, boss states, particles, and floating combat text. Reduced-motion mode is configurable in settings.

## CrazyGames Integration

[crazyGamesSdk.ts](src/engine/crazyGamesSdk.ts) wraps CrazyGames SDK v3:

- Initializes once and reports loading completion
- Starts/stops gameplay signals according to pause, modal, and ad state
- Requests rewarded ads and grants rewards only on successful ad completion
- Requests midgame ads at wave milestones and prestige rebirths with cooldown protection
- Mutes dungeon audio during ads
- Supports responsive banner placement and happytime events

No ads are requested outside an active SDK environment.

## Deployment

The project can be deployed as a static Vite site:

```bash
npm run build
```

Upload the contents of `dist/` to a static host, or import the project into an HTML5 game platform that supports the CrazyGames SDK.
The upload root should contain `index.html` and the generated `assets/` directory together. Build-time asset imports bundle the artwork into `assets/`, and relative URLs allow the game to load from a platform subpath.

When deployed on CrazyGames, ensure the SDK script in [index.html](index.html) is allowed to load and that the game platform provides `window.CrazyGames.SDK`.

## Development Notes

- Build with `npm run build` after changing TypeScript or assets.
- Use `npm run lint` to check the project without emitting output.
- Browser saves can be cleared through application storage or with the save-clearing helper in [storage.ts](src/engine/storage.ts).
- The project has no backend or database; it is designed as a static browser game.
