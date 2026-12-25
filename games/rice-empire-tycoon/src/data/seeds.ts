/** Kinds of rice a field can grow. Each is best in a different situation. */
export interface Seed {
  name: string; does: string;
  /** Player level that unlocks it. */
  level: number;
  /** Multipliers for rice grown and for the chance of a spoiled box. */
  rice: number; bad: number;
  /** Added chance of golden products, and added tips, when every field grows it. */
  gold: number; tip: number;
  leaf: string; grain: string;
}
export const SEEDS: readonly Seed[] = [
  { name: 'Classic', does: 'Steady and safe', level: 1, rice: 1, bad: 1, gold: 0, tip: 0, leaf: '#7fd042', grain: '#f2c437' },
  { name: 'Quick', does: '35% more rice, but spoils 3x as often', level: 5, rice: 1.35, bad: 3, gold: 0, tip: 0, leaf: '#c4ec3a', grain: '#eef59a' },
  { name: 'Golden', does: '30% less rice, more golden boxes', level: 10, rice: 0.7, bad: 1, gold: 0.07, tip: 0, leaf: '#ffc21f', grain: '#ffe777' },
  { name: 'Black', does: '15% less rice, guests tip more', level: 16, rice: 0.85, bad: 1, gold: 0, tip: 0.22, leaf: '#9a62c8', grain: '#4d2f73' },
];
/** Seconds until newly planted rice gives full boxes. */
export const REGROW = 15;
