# Rice Empire Tycoon

A 2D idle factory game. Twelve rice fields, on both sides of the belt, send boxes onto one long belt that winds from left to right around 15 machines and ends at the Rice House, which buys whatever arrives.

## How the flow works

1. Each field sends full boxes along its own short belt onto the main one, from above or below. Field 1 is beside the Water Wheel and the Optical Scanner, and the rest follow from right to left. The Water Wheel waters both rows through a ditch each. Tap a field to add more rice.
2. A machine takes part of what it needs from each passing box on its left, and puts a box of something more valuable back on its right.
3. The Scanner, Flour Silo, Packager and Robot Packer take boxes off the belt, work on them and put the same boxes back. The Scanner and the Silo can also make food on the side (`SIDE_MAKERS`), from a small part of what passes. The belt never runs through a machine: a yellow ramp on one side takes in, and one on the other side gives out.
4. What a machine leaves behind rides on to the next one. A machine never takes more than 85% of a box.
5. You choose what each machine makes, or let it rest. The card shows how much each choice changes your income.
6. Each field grows a kind of rice you choose: Classic, Quick, Golden or Black. New kinds open with your level. The first field of a kind helps most, so a mix pays better than one kind everywhere.
7. Everything is sold at the Rice House. People queue at its takeaway stand, and guests at the tables are served by waiters and leave tips. Quick service raises the star rating, and the rating raises tips.
8. A new game has one field and one machine. Everything else is locked and opens step by step: first a player level, then a price. Only the built machines and the next one stand in the factory. The belt, the halls and the Rice House move along when one is added (`arrange` in `src/canvas/layout.ts`), and machines cannot be skipped. Only the next field is shown, and each field after the first adds 10% to all prices. The card under the goal shows the next unlock, and All unlocks lists every one by level (`src/pages/UnlocksPanel.tsx`). Levels are in `src/data/unlocks.ts`, prices in `stations.ts` and `recipes.ts`. Prestige keeps the machines. Tapping a machine, a field or the Rice House opens its control panel (`src/pages/ControlPanel.tsx`): on/off, recipe, In, countdown, Out, speed and upgrades. The numbers in it come from the running belt (`src/systems/gauge.ts`), and the settings are saved in `ctl`. You run it all yourself: buying, research, recipes, what to plant and cook, Overdrive, goals and jams. A tag marked Best buy pays back fastest.

React 19, TypeScript, Vite and one Canvas. All art is drawn in code and all sound is made with Web Audio, so the game loads nothing from other sites.

## Run it

```
npm install
npm run dev
npm run build
```

`npm run build` writes `dist/`. Its links are relative, so the folder can be zipped and uploaded to a game portal as it is.

## Controls

| Input | Action |
| --- | --- |
| Drag, mouse wheel, Left and Right, A and D | Travel along the line |
| Number strip at the top | Jump to a machine |
| Ctrl and wheel, or pinch | Zoom |
| Tap a machine | Open its card: upgrade it and choose what it makes |
| Tap the Rice House | Upgrade it: better prices, more tables and waiters, a bigger building |
| Tap a field, or its name | Harvest by hand, or open its card |
| Tap a jam, a spoiled (brown) box or a visitor | Fix, save or claim it. An ignored jam slows its machine for about half a minute |
| Space | Overdrive |
| B, R, M, N | Upgrades, research, recipes, machines |
| P | Pause and resume |
| Esc | Close a window, leave Decorate or Remove, or pause |

## Where things live

| Folder | Holds |
| --- | --- |
| `src/data` | Machines, fields, recipes, research, upgrades, regions, quests and trophies. Change prices here. |
| `src/systems/stats.ts` | Every formula: speed, price, cost, stars, time away |
| `src/systems/line.ts` | The belt, its boxes, and how machines take and fill |
| `src/systems/game.ts` | The game itself: buying, guests, jams, prestige |
| `src/systems/state.ts` | The save file and its repair |
| `src/canvas/layout.ts` | Where the belt, fields and machines are |
| `src/canvas` | Scenery, camera and drawing |
| `src/art` | Machines, food, icons and props |
| `src/pages` | Title, factory, map and all panels |
| `src/engine/sound.ts` | Sound |

## Check the balance

This lets a pretend player run the real game and prints its progress. The number is hours of play.

```
npx esbuild tools/simulate.ts --bundle --platform=node --format=esm --outfile=node_modules/.cache/sim.mjs
node node_modules/.cache/sim.mjs 3
```

## Good to know

- Machines have fixed places on the line. Only decorations can be placed and removed.
- Every item has its own box size. A box holds 1 piece at first, and each upgrade doubles it (`src/pages/BoxPanel.tsx`). Fields use every second place on the belt and a machine sends one box every six places, so boxes that are too small hold it back and the machine shows "Boxes full". Every size looks different (`CRATES` in `src/art/products.ts`): it grows and changes from cardboard to wood, plastic, metal and gold, then starts over with a star. A box keeps the look of the size it was packed in.
- There are 43 recipes. The Husk Separator, Drying Deck, Rice Mill and Stone Grinder have finer kinds of their product (`like` in `src/data/recipes.ts`). Later machines use any kind, and all kinds share one box size.
- Foods are drawn in `src/art/products.ts`, machines in `src/art/stations.ts`, and their small parts and the hall details in `src/art/details.ts`.
- Two menu boards beside the Rice House show every food and what one of it pays: Rice & Flour with a row for each machine, and Meals & Snacks (`MENU` in `src/data/recipes.ts`). Tapping them opens the same list with names (`src/pages/MenuPanel.tsx`).
- Leaderboard rivals are made by the computer. There is no online server.

## Game portals

No portal SDK is included. To submit to CrazyGames or Poki, add their script tag to `index.html` and pass their functions to `portal.connect(...)` from `src/systems/PortalAdapter.ts`.

## Saves

Progress is kept in the browser under `rice-empire-tycoon.save`. It saves every ten seconds, when the tab is hidden and when it closes. Time away pays 3% of normal income (13% with every offline upgrade) for up to 4 hours, longer with research, and 1% of the level bar per hour. If the game is open in two tabs, the newest tab takes over and the older one stops saving.
