export interface UpgradeDef { id: number; name: string; does: string; max: number; cost: number; grow: number; tint: string }
const U = (id: number, name: string, does: string, max: number, cost: number, grow: number, tint: string): UpgradeDef => ({ id, name, does, max, cost, grow, tint });
const BLUE = '#5fb4ea', TAN = '#d9a86c', PURPLE = '#a47be0', GOLD = '#f2b93b', GREEN = '#5cc28c', RED = '#ee7362';

export const UPGRADES: readonly UpgradeDef[] = [
  U(1, 'Production Speed', '+100% speed of machines and fields', 10, 5e7, 9, BLUE),
  U(2, 'Conveyor Speed', '+200% belt speed', 10, 2.5e6, 7, BLUE),
  U(3, 'Big Portions', '+10% food price', 10, 7.5e6, 5, TAN),
  U(4, 'Offline Earnings', '+1% of income while away', 10, 4e5, 3, PURPLE),
  U(5, 'Double Harvest', '+10% chance of double rice', 8, 7.5e8, 7, GOLD),
  U(6, 'Golden Grain Luck', '+3% chance of 5x value', 10, 7.5e9, 6.5, GOLD),
  U(7, 'Tip Jar', '+50% tips', 10, 2.5e6, 4.5, GREEN),
  U(8, 'Overdrive Time', '+15 seconds', 10, 2e7, 5, RED),
  U(9, 'Overdrive Power', '+1x speed', 5, 2e11, 14, RED),
  U(10, 'Fast Waiters', '+20% waiter speed', 10, 1e7, 5.5, TAN),
  U(11, 'Food Critics', '+2% critics, who tip 4x (House Lv. 3)', 10, 2e8, 5.5, BLUE),
  U(12, 'Research Points', '+25% research points', 10, 5e7, 5, GREEN),
  U(13, 'Bring a Friend', '+6% chance of two guests', 10, 5e8, 5, TAN),
  U(14, 'Critical Sale', '+5% chance of 10x cash', 10, 2.5e13, 9, GOLD),
  U(15, 'Machine Discount', '-5% cost of machines, fields, house, boxes', 10, 3.75e9, 5, RED),
  U(16, 'Belt Discount', '-8% belt cost', 8, 1e8, 4.5, RED),
  U(17, 'XP Gain', '+50% XP', 10, 1.5e9, 5.5, PURPLE),
  U(18, 'Quality Grade', '+15% Grade A boxes, worth 1.5x', 6, 6.25e10, 8, GOLD),
  U(19, 'Quick Repairs', 'Jams end 8% sooner by themselves', 10, 2.5e7, 4.5, PURPLE),
  U(20, 'Star Power', '+25% per Prestige Star', 10, 5e14, 9, GOLD),
];
/** What several levels add up to, read from the text of one level. */
export function addUp(text: string, level: number): string {
  const m = /([+-]?)([\d.]+)(%|x|h| seconds)?/.exec(text);
  return m && level ? `${m[1]}${Math.round(Number(m[2]) * level * 10) / 10}${m[3] ?? ''}` : '';
}
export const upgrade = (id: number): UpgradeDef => UPGRADES[id - 1];
