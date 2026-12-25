import { addUp } from './upgrades';
export interface TechDef { id: number; branch: 0 | 1 | 2 | 3; name: string; does: string; per: string }
const T = (id: number, name: string, per: string, does: string): TechDef => ({ id, branch: Math.floor((id - 1) / 5) as TechDef['branch'], name, does, per });

export const TECHS: readonly TechDef[] = [
  T(1, 'Hydro-Irrigation', '+15%', 'Every field grows faster'),
  T(2, 'Hybrid Seeds', '+10%', 'Chance of a double harvest'),
  T(3, 'Bigger Boxes', '+10%', 'Rice the belt can carry'),
  T(4, 'Solar Drying', '-12%', 'Drying time'),
  T(5, 'Monsoon Mastery', '+15%', 'Extra rice while it rains'),
  T(6, 'Advanced Milling', '+20%', 'Mill speed, and 1% more golden boxes'),
  T(7, 'Precision Grinding', '+25%', 'Grinder speed'),
  T(8, 'High-Pressure Steam', '-15%', 'Steaming time'),
  T(9, 'Optical AI Sorting', '-1%', 'Bad boxes'),
  T(10, 'Husk Biofuel', '+4%', 'Speed of every machine'),
  T(11, 'Smart Splitters', '+1.5%', 'Machines grab more from each box'),
  T(12, 'Magnet Belts', '+25%', 'Belt speed'),
  T(13, 'Cool Storage', '+5%', 'Price of food'),
  T(14, 'Robot Arms', '+30%', 'Bonus from the Robot Packer'),
  T(15, 'Overdrive Robot', '-4%', 'Wait for the next Overdrive'),
  T(16, 'Premium Packaging', '+20%', 'Price of everything'),
  T(17, 'Brand Marketing', '+25%', 'More restaurant guests'),
  T(18, 'Kitchen School', '+10%', 'Time guests will wait for food'),
  T(19, 'Regular Guests', '+10%', 'Tips'),
  T(20, 'Quantum Offline', '+0.5h', 'Time away that still pays'),
];
export const BRANCHES = [
  { name: 'Farming & Yield', color: '#4caf3d', dark: '#23702a' },
  { name: 'Milling & Processing', color: '#3f9be8', dark: '#1d5ba6' },
  { name: 'Belts & Robots', color: '#22b8b0', dark: '#0d7376' },
  { name: 'Commerce & Empire', color: '#f0a92b', dark: '#a9650d' },
] as const;
export const TECH_MAX = 10;
/** What a technology does at a level. Shorter times shrink by a share of what is left. */
export const techNow = (id: number, level: number): string => (id === 4 || id === 8 ? (level ? `-${Math.round((1 - (id === 4 ? 0.88 : 0.85) ** level) * 100)}%` : '') : addUp(TECHS[id - 1].per, level));
export const tech = (id: number): TechDef => TECHS[id - 1];
/** A node opens when the one before it on the branch reaches level 2. */
export const techParent = (id: number): number => ((id - 1) % 5 === 0 ? 0 : id - 1);
export const techCost = (id: number, level: number): number => Math.round([10, 18, 32, 55, 90][(id - 1) % 5] * 1.9 ** level);
