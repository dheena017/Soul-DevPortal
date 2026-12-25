import { RECIPES } from './recipes';
import type { SaveState } from '../systems/state';

export interface Goal { text: string; need: number; has: (s: SaveState) => number }
export interface Quest extends Goal { cash: number; rp: number; gems: number; open?: string }
const lvl = (id: number) => (s: SaveState) => s.stations[id];
const known = (s: SaveState) => s.recipes.filter(Boolean).length;
const fields = (s: SaveState) => (s.stations[1] > 0 ? 1 : 0) + s.plots.filter((l) => l > 0).length;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const Q = (text: string, need: number, has: Quest['has'], cash: number, rp: number, gems = 0, open?: string): Quest => ({ text, need, has, cash, rp, gems, open });

/** They follow the order in which things open, so the next one can always be reached. */
export const QUESTS: readonly Quest[] = [
  Q('Unlock Field 1', 1, lvl(1), 3e3, 5, 0, 'st1'),
  Q('Serve 2 guests', 2, (s) => s.served, 3e3, 5, 0, 'st50'),
  Q('Build the Drying Deck', 1, lvl(4), 5e3, 5, 0, 'st4'),
  Q('Unlock 2 fields', 2, fields, 6e3, 5, 0, 'field'),
  Q('Upgrade Field 1 to Lv. 3', 3, lvl(1), 8e3, 5, 0, 'st1'),
  Q('Build the Rice Mill', 1, lvl(6), 15e3, 10, 2, 'st6'),
  Q('Research any technology', 1, (s) => sum(s.techs), 15e3, 10, 0, 'research'),
  Q('Use Overdrive', 1, (s) => s.overdrives, 20e3, 10, 0, 'od'),
  Q('Build the Water Wheel', 1, lvl(2), 30e3, 10, 2, 'st2'),
  Q('Place a decoration', 1, (s) => s.decor.length, 30e3, 10, 0, 'decor'),
  Q('Upgrade the Rice House to Lv. 5', 5, (s) => s.house, 60e3, 10, 0, 'st50'),
  Q('Unlock 3 fields', 3, fields, 100e3, 15, 2, 'field'),
  Q('Build the Stone Grinder', 1, lvl(7), 200e3, 15, 3, 'st7'),
  Q('Know 6 recipes', 6, known, 300e3, 15, 0, 'recipes'),
  Q('Fix 3 jammed machines', 3, (s) => s.fixes, 300e3, 15, 2, 'jam'),
  Q('Build the Optical Scanner', 1, lvl(15), 500e3, 20, 3, 'st15'),
  Q('Buy an upgrade', 1, (s) => sum(s.upgrades), 600e3, 20, 0, 'upgrades'),
  Q('Unlock 4 fields', 4, fields, 1e6, 20, 3, 'field'),
  Q('Build the Flour Silo', 1, lvl(8), 2e6, 25, 3, 'st8'),
  Q('Serve 50 guests', 50, (s) => s.served, 3e6, 25, 3, 'st50'),
  Q('Build the Steamer Vat', 1, lvl(9), 5e6, 30, 4, 'st9'),
  Q('Plant a new kind of rice', 1, (s) => (s.seeds.some(Boolean) ? 1 : 0), 5e6, 30, 2, 'st1'),
  Q('Unlock 5 fields', 5, fields, 10e6, 35, 4, 'field'),
  Q('Build the Noodle Extruder', 1, lvl(10), 20e6, 40, 5, 'st10'),
  Q('Know 14 recipes', 14, known, 40e6, 45, 5, 'recipes'),
  Q('Build the Puffing Cannon', 1, lvl(11), 100e6, 50, 5, 'st11'),
  Q('Unlock 6 fields', 6, fields, 200e6, 55, 5, 'field'),
  Q('Build the Oil Fryer', 1, lvl(12), 500e6, 60, 6, 'st12'),
  Q('Build the Milk Cold-Press', 1, lvl(13), 1e9, 70, 6, 'st13'),
  Q('Unlock 7 fields', 7, fields, 2e9, 80, 6, 'field'),
  Q('Build the Bakery Oven', 1, lvl(14), 4e9, 90, 8, 'st14'),
  Q('Know 22 recipes', 22, known, 10e9, 100, 8, 'recipes'),
  Q('Build the Seasoning Drum', 1, lvl(16), 20e9, 110, 10, 'st16'),
  Q('Unlock 8 fields', 8, fields, 30e9, 120, 10, 'field'),
  Q('Build the Vacuum Packager', 1, lvl(17), 60e9, 130, 10, 'st17'),
  Q('Build the Robot Packer', 1, lvl(18), 200e9, 150, 15, 'st18'),
  Q('Prestige for the first time', 1, (s) => s.prestiges, 0, 300, 25, 'prestige'),
  Q('Move to the Golden Plains', 1, (s) => s.regionTop, 0, 400, 25, 'map'),
  Q('Unlock 10 fields', 10, fields, 0, 400, 20, 'field'),
  Q('Know 30 recipes', 30, known, 0, 500, 30, 'recipes'),
  Q('Reach the Snowy Valley', 2, (s) => s.regionTop, 0, 800, 40, 'map'),
  Q('Unlock 12 fields', 12, fields, 0, 900, 40, 'field'),
  Q('Reach the Tropical Island', 3, (s) => s.regionTop, 0, 1500, 50, 'map'),
  Q('Land on the Rice Planet', 4, (s) => s.regionTop, 0, 3000, 80, 'map'),
  Q(`Know all ${RECIPES.length} recipes`, RECIPES.length, known, 0, 5000, 200, 'recipes'),
];

export interface Achievement extends Goal { name: string; gems: number; icon: string }
const A = (name: string, icon: string, text: string, need: number, has: Goal['has'], gems: number): Achievement => ({ name, icon, text, need, has, gems });
export const ACHIEVEMENTS: readonly Achievement[] = [
  A('First Sack', 'bag', 'Make 100 products', 100, (s) => sum(s.sold), 2),
  A('Grain Mover', 'box', 'Make 10,000 products', 1e4, (s) => sum(s.sold), 5),
  A('Rice River', 'wave', 'Make 1M products', 1e6, (s) => sum(s.sold), 20),
  A('Millionaire', 'cash', 'Earn $1M in total', 1e6, (s) => s.totalEarned, 3),
  A('Billionaire', 'vault', 'Earn $1B in total', 1e9, (s) => s.totalEarned, 15),
  A('Trillionaire', 'crown', 'Earn $1T in total', 1e12, (s) => s.totalEarned, 40),
  A('Handy Farmer', 'wrench', 'Fix 25 machines', 25, (s) => s.fixes, 5),
  A('Bird Watcher', 'bird', 'Shoo 20 sparrows', 20, (s) => s.birds, 5),
  A('Golden Touch', 'grain', 'Sell 100 golden boxes', 100, (s) => s.golds, 5),
  A('Quality Eye', 'scan', 'Save 50 bad boxes', 50, (s) => s.picked, 8),
  A('Full Throttle', 'bolt', 'Use Overdrive 30 times', 30, (s) => s.overdrives, 5),
  A('Famous Kitchen', 'house', 'Upgrade the Rice House to Lv. 20', 20, (s) => s.house, 10),
  A('Chef', 'chef', 'Know 15 recipes', 15, known, 5),
  A('Master Chef', 'book', `Know all ${RECIPES.length} recipes`, RECIPES.length, known, 50),
  A('Scientist', 'flask', 'Gain 50 research levels', 50, (s) => sum(s.techs), 15),
  A('Gardener', 'tree', 'Place 15 decorations', 15, (s) => s.decor.length, 8),
  A('Reborn', 'star', 'Prestige once', 1, (s) => s.prestiges, 15),
  A('Star Farmer', 'trophy', 'Prestige 10 times', 10, (s) => s.prestiges, 60),
  A('Explorer', 'map', 'Reach the Tropical Island', 3, (s) => s.regionTop, 30),
  A('Space Farmer', 'rocket', 'Reach the Rice Planet', 4, (s) => s.regionTop, 60),
  A('Good Host', 'host', 'Serve 100 guests', 100, (s) => s.served, 10),
];
