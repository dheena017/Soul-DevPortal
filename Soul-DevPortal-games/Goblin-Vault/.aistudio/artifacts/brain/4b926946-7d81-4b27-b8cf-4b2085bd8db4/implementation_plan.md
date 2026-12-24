# Goblin Vault Inc. — Dungeon Manager Idle Tycoon (Modular Architecture Plan)

**Goblin Vault Inc.** is a side-view cross-section idle tycoon game where you manage a torchlit underground dungeon—excavating six subterranean biomes, combining traps into elemental synergies, hiring specialized goblin crews, slaying Boss Heroes for persistent Relics, and prestiging for permanent Vault Gem multipliers. Every game character, dungeon element, progression system, engine module, and UI layer is isolated into its own dedicated folder for maximum clarity and maintainability.

---

## User Review & Critical Decisions

> [!IMPORTANT]
> Every game character (**Heroes**, **Bosses**, **Goblins**) and dungeon element (**Traps**, **Floors**, **Loot & Relics**, **VFX**, **Prestige**, **Contracts**) now has its own dedicated folder grouping its data definitions, logic, and canvas rendering cleanly. Please review and approve when ready to start building.

- **Confirmed — Dungeon Perspective**: Side-view cross-section underground tower where heroes enter from the surface gate and zig-zag down staircases floor by floor.
- **Confirmed — Visual Style**: Torchlit illustrated fantasy with dark carved basalt stone, warm flickering torchlight, and burnished gold accents.
- **Confirmed — Retention Systems**: Prestige rebirth with Vault Gems & permanent upgrades, Boss Hero waves with interactive Treasure Chests & Relics, Offline Earnings summary, Milestone Contracts, Trap Synergies, and Torchlight Frenzy.
- **Confirmed — Game Title**: **Goblin Vault Inc.**
- **Confirmed — Element & Character Folder Separation**: Dedicated subfolders under `src/characters/`, `src/elements/`, `src/progression/`, `src/engine/`, `src/canvas/`, `src/types/`, `src/utils/`, `src/hooks/`, and `src/components/`.

---

## 1. Overview & Expanded Core Gameplay Loop

### Core Retention Mechanics
1. **Active-Idle Core Loop**: Heroes enter at the surface gate and descend floor by floor. Installed traps fire automatically, hired goblins assist and harvest gold, and players can also click active heroes for manual **Trapmaster Strike** bonus damage or tap dropped Boss Treasure Chests.
2. **Trap Elemental & Mechanical Synergies**: Placing matching traps on the same floor unlocks automatic floor-wide combos:
   - **Shatter Combo** (*Frost Rune + Spike Pit or Boulder Chute*): +40% bonus damage to chilled heroes.
   - **Overcharge Inferno** (*Flame Brazier + Lightning Coil*): Ignited heroes struck by lightning trigger an AoE blast.
   - **Armor Shred** (*Sawblade Pendulum + Spike Pit*): Reduces hero armor by 30% against heavy Knights & Paladins.
3. **Goblin Crew (3 Specialized Roles per Floor)**:
   - **Goblin Mechanic**: Dashes between trap slots with a wrench, speeding up trap reload cooldowns and boosting critical hit chance.
   - **Goblin Scavenger**: Sprints with a loot sack, magnetically sweeping up loose coins and multiplying floor gold yield.
   - **Goblin Enforcer**: Patrols with an iron club, bashing and slowing passing heroes inside trap kill zones.
4. **Six Underground Biomes (Excavatable Floors)**:
   - *Floor 1 — Cobblestone Entry* · *Floor 2 — Mossy Catacombs* · *Floor 3 — Smelting Foundry* · *Floor 4 — Obsidian Sanctum* · *Floor 5 — Magma Core* · *Floor 6 — The Ancient Vault*.
5. **Hero Archetypes, Boss Waves & Persistent Relics**:
   - 5 standard hero classes (**Squire**, **Shadow Rogue**, **Iron Knight**, **Battle Cleric**, **Arcane Mage**) plus 5 named **Boss Heroes** appearing every 10th wave (*Sir Alistair the Gilded*, *Vespera the Ash-Witch*, *Warlord Kragg*, *High Inquisitor Aurelius*, *Grand Paladin Solon*).
   - Slaying a Boss drops an interactive **Treasure Chest** awarding burst gold, Vault Gems, and permanent **Dungeon Relics** (*Greed Chalice*, *Whetstone of Spite*, *Goblin Whistle*, *Clockwork Gear*, *Obsidian Idol*) that persist across Prestiges.
6. **Torchlight Frenzy, Contracts, Prestige & Offline Earnings**:
   - **Torchlight Frenzy**: Fills as heroes fall or get tapped; activates 20 seconds of `2x` trap attack speed and `2x` gold drops.
   - **Milestone Contracts**: Bite-sized goals awarding instant Gold and Vault Gems to guide short-term goals.
   - **Prestige Rebirth ("Collapse & Rebuild")**: Resets dungeon floors for permanent **Vault Gems** (`+25%` global gold & damage per unspent gem) and 5 permanent Gem Upgrades.
   - **Offline Earnings Ledger**: Calculates offline gold (capped at 12 hours) when returning after 15+ seconds away.

---

## 2. User Experience & Visual Design

### Visual Identity & Layout
- **Color Palette (60-30-10)**:
  - *60% Neutral Canvas*: Deep basalt (`#141210` `--background`) and cut stone (`#1D1A17` `--surface`).
  - *30% Structural Panels*: Carved ashlar cards (`#26221E` `--surface-elevated`), hairline iron-bronze dividers (`#3A332C` `--border`), warm parchment text (`#F4EFE6`), muted limestone copy (`#A89F91`).
  - *10% Focused Accents*: Burnished gold (`#E5A93B` `--primary`), ember crimson (`#D94A38` `--danger`), emerald (`#2EA06B` `--success`), and arcane amethyst (`#9B6BFF` `--prestige`).
- **Typography (2+1 Rule)**:
  - Display: `Cinzel` (Bold 700) for brand title, floor banners, and boss headers.
  - Body & Buttons: `Plus Jakarta Sans` (400/600) with crisp single-line plain-English controls.
  - Telemetry & Counters: `JetBrains Mono` with `tabular-nums` for jitter-free numbers.
- **Illustrated Art Assets (Single Batch of 4 Images)**:
  - `title_dungeon_vault` (`16:9`): Torchlit stone vault entrance with gold mounds and iron gate.
  - `portrait_goblin_foreman` (`1:1`): Illustrated goblin manager with brass ledger.
  - `portrait_boss_paladin` (`1:1`): Illustrated armored paladin hero boss.
  - `emblem_treasure_chest` (`1:1`): Ornate treasure chest brimming with coins and glowing amethyst gems.
- **Workspace Split (Desktop 1440px, Responsive Below)**:
  - **Top HUD Bar**: Single-row bar with Title, Gold, Gold/sec, Vault Gems, Boss Progress, and Speed / Sound / Prestige / Settings controls.
  - **Left/Center (~68%)**: Live 60 FPS Cross-Section Dungeon Canvas + active Boss Banner above + Torchlight Frenzy bar & Excavate Floor button below.
  - **Right Dock (~32%)**: Tabbed management dock (**Traps**, **Goblins**, **Contracts & Relics**) with `x1 / x10 / Max` bulk-buy toggle and live stat diffs.

---

## 3. Domain-Separated Folder & File Structure

Every character type, dungeon element, progression subsystem, engine module, and UI component lives in its own dedicated folder:

```text
src/
├── main.tsx                             # React root entry
├── App.tsx                              # Game state machine shell & workspace layout
├── index.css                            # Tailwind v4 theme tokens & typography
│
├── types/                               # Domain-split TypeScript contracts
│   ├── game.ts                          # GameState, ScreenMode, Settings, SaveData, OfflineReport
│   ├── characters.ts                    # Hero, Boss, HeroArchetype, GoblinCrew, GoblinWorker
│   ├── elements.ts                      # TrapDef, TrapSlot, SynergyDef, FloorBiome, LootDrop, Particle
│   └── progression.ts                   # PrestigeUpgrade, RelicDef, ContractDef, ChestReward
│
├── characters/                          # All playable & invading characters (data + AI + rendering)
│   ├── heroes/
│   │   ├── heroData.ts                  # 5 hero archetypes (Squire, Rogue, Knight, Cleric, Mage)
│   │   ├── bossData.ts                  # 5 named Boss Heroes, traits, & wave HP/gold formulas
│   │   ├── renderHero.ts                # Canvas drawer for standard hero silhouettes, gear, & HP bars
│   │   └── renderBoss.ts                # Canvas drawer for oversized armored Bosses, crowns, & auras
│   └── goblins/
│       ├── goblinData.ts                # Mechanic, Scavenger, & Enforcer cost & buff curves
│       ├── goblinAi.ts                  # Patrol movement, trap-wrench assist, coin magnet, & bash AI
│       └── renderGoblin.ts              # Canvas drawer for animated goblin workers & tools
│
├── elements/                            # All dungeon structures, traps, loot, & visual effects
│   ├── traps/
│   │   ├── trapData.ts                  # 6 trap catalogs (Spikes, Saw, Flame, Frost, Lightning, Boulder)
│   │   ├── synergyRules.ts              # Floor combo detection (Shatter, Overcharge, Armor Shred)
│   │   └── renderTrap.ts                # Canvas animations for each trap's idle & firing states
│   ├── floors/
│   │   ├── floorData.ts                 # 6 underground biome color palettes, costs, & depth bonuses
│   │   ├── renderSurfaceGate.ts         # Top sky, stone gateway arch, & incoming hero portal
│   │   └── renderFloor.ts               # Cutaway masonry walls, biome props, flickering torches, stairs
│   ├── loot/
│   │   ├── relicData.ts                 # 5 persistent Boss Relics & passive bonus multipliers
│   │   ├── chestLoot.ts                 # Boss Treasure Chest reward generator (gold, gems, relics)
│   │   └── renderLoot.ts                # Canvas renderer for bouncing gold coins & glowing chests
│   └── vfx/
│       ├── particleSystem.ts            # Spawn & physics updater for sparks, fire, frost, & text popups
│       └── renderVfx.ts                 # Canvas renderer for particles, synergy flashes, & damage text
│
├── progression/                         # Long-term tycoon retention & meta-progression
│   ├── prestige/
│   │   ├── prestigeData.ts              # Vault Gem earn formula & 5 permanent Gem Upgrades
│   │   └── prestigeLogic.ts             # Multiplier aggregators & clean Rebirth state builder
│   └── contracts/
│       ├── contractData.ts              # Milestone quest definitions & escalating tiers
│       └── contractLogic.ts             # Progress evaluators & instant reward claim handlers
│
├── engine/                              # Core runtime orchestrator, persistence, & Web Audio
│   ├── simulation.ts                    # 60 FPS tick loop coordinating characters, elements, & combat
│   ├── storage.ts                       # localStorage auto-save, schema safety, & offline earnings math
│   └── audio.ts                         # Synthesized Web Audio SFX (traps, coins, horn, chest, UI)
│
├── canvas/                              # Interactive HTML5 Canvas host
│   └── DungeonCanvas.tsx                # DPR scaling, rAF render orchestration, & pointer hit-testing
│
├── utils/                               # Shared pure utilities
│   ├── format.ts                        # Compact big-number formatting (K, M, B, T, Qa) & duration
│   └── math.ts                          # Geometric bulk-buy (x1 / x10 / Max) cost & level solvers
│
├── hooks/                               # React engine bridge
│   └── useGameEngine.ts                 # Lifecycle, auto-save, throttled HUD snapshot, & typed actions
│
└── components/                          # Separated UI presentation folders
    ├── layout/
    │   ├── TopHudBar.tsx                # Gold, GPS, Gems, Boss progress, speed/mute/prestige/settings
    │   └── TitleScreen.tsx              # Torchlit splash backdrop, loop overview, & Play/Continue CTA
    ├── dungeon/
    │   ├── DungeonHeaderBar.tsx         # Live Boss health banner & active wave indicator
    │   └── ExcavateFooter.tsx           # Torchlight Frenzy button & Excavate Next Floor expansion card
    ├── dock/
    │   ├── ManagementDock.tsx           # Tab container, floor switcher header, & x1/x10/Max toggle
    │   ├── TrapsPanel.tsx               # Trap slot builder, upgrade/replace cards, & active synergies
    │   ├── GoblinsPanel.tsx             # Hire & promote Mechanic, Scavenger, & Enforcer per floor
    │   └── ContractsPanel.tsx           # Claimable Milestone Contracts & permanent Relics showcase
    └── modals/
        ├── OfflineEarningsModal.tsx     # Welcome-back elapsed time & gold collection ledger
        ├── PrestigeModal.tsx            # Collapse & Rebuild gem preview + permanent Gem Upgrade shop
        ├── ChestRewardModal.tsx         # Interactive Boss Treasure Chest burst reveal
        └── SettingsModal.tsx            # Sound toggle, reduced motion, manual save, & reset confirm
```

---

## 4. System Data Flow & Interactive Wiring *(Technical Reference)*

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                       App.tsx (State Machine Shell)                     │
│        TITLE_MENU | PLAYING | PAUSED | OFFLINE | PRESTIGE | CHEST       │
└──────────────────────────────────┬──────────────────────────────────────┘
                                   │
                                   ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                        hooks/useGameEngine.ts                           │
│   Owns simulation ref + rAF loop + 5s auto-save + 10Hz React snapshot   │
└───────────┬──────────────────────┴───────────────────────┬──────────────┘
            │                                              │
            ▼                                              ▼
┌───────────────────────────────┐        ┌────────────────────────────────┐
│       engine/simulation.ts    │        │       canvas/DungeonCanvas     │
│  Orchestrates every frame:    │───────►│  Composes dedicated renderers: │
│  • characters/heroes & goblins│        │  • elements/floors/render*     │
│  • elements/traps & synergies │        │  • elements/traps/renderTrap   │
│  • elements/loot & vfx        │        │  • characters/heroes/render*   │
│  • progression/contracts      │        │  • characters/goblins/render*  │
└───────────────────────────────┘        │  • elements/loot & vfx/render* │
                                         └────────────────────────────────┘
```

### Interactive Controls & State Guarantees
- **Canvas Pointer Hit-Testing**: Clicks on `DungeonCanvas` resolve cleanly in priority order: (1) Unopened Boss Treasure Chest -> triggers `ChestRewardModal` & relic roll; (2) Active Hero -> deals scaled manual `Tap Power` damage, spawns particles, charges Frenzy; (3) Floor Band -> selects that floor in `ManagementDock`.
- **Dock & Progression Actions**: Every trap install/upgrade/swap, goblin hire, floor excavation, contract claim, prestige upgrade, and rebirth validates currency via `utils/math.ts`, updates state atomically, triggers `engine/audio.ts` feedback, and saves to `localStorage`.
- **Clean Resets**: Both Prestige Rebirth and Full Save Reset clear transient hero/coin/particle arrays and reset timers cleanly without reloading the browser.
