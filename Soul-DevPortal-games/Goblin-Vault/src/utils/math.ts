import type { BuyMultiplier } from '../types/game';

/**
 * Computes exact cost for purchasing `count` levels starting from `currentLevel`
 * under exponential scaling: cost(k) = baseCost * growth^k
 */
export function geometricSeriesCost(
  baseCost: number,
  growth: number,
  currentLevel: number,
  count: number
): number {
  if (count <= 0) return 0;
  const first = baseCost * Math.pow(growth, currentLevel);
  if (Math.abs(growth - 1) < 1e-6) {
    return Math.ceil(first * count);
  }
  const total = first * ((Math.pow(growth, count) - 1) / (growth - 1));
  return Math.ceil(total);
}

/**
 * Computes maximum affordable levels given available currency.
 */
export function maxAffordableLevels(
  baseCost: number,
  growth: number,
  currentLevel: number,
  currency: number,
  cap = 100
): number {
  const first = baseCost * Math.pow(growth, currentLevel);
  if (currency < Math.ceil(first)) return 0;
  if (Math.abs(growth - 1) < 1e-6) {
    return Math.min(cap, Math.floor(currency / first));
  }
  const raw = Math.floor(
    Math.log((currency * (growth - 1)) / first + 1) / Math.log(growth)
  );
  let count = Math.max(1, Math.min(cap, raw));
  while (count > 0 && geometricSeriesCost(baseCost, growth, currentLevel, count) > currency) {
    count--;
  }
  while (
    count < cap &&
    geometricSeriesCost(baseCost, growth, currentLevel, count + 1) <= currency
  ) {
    count++;
  }
  return count;
}

export interface BulkPurchasePlan {
  levelsToBuy: number;
  totalCost: number;
  canAfford: boolean;
}

export function resolveBulkPurchase(
  baseCost: number,
  growth: number,
  currentLevel: number,
  currency: number,
  buyMode: BuyMultiplier,
  maxLevelCap = 999
): BulkPurchasePlan {
  const remaining = Math.max(0, maxLevelCap - currentLevel);
  if (remaining <= 0) {
    return { levelsToBuy: 0, totalCost: 0, canAfford: false };
  }

  if (buyMode === 'MAX') {
    const affordable = maxAffordableLevels(baseCost, growth, currentLevel, currency, remaining);
    if (affordable === 0) {
      const oneCost = geometricSeriesCost(baseCost, growth, currentLevel, 1);
      return { levelsToBuy: 1, totalCost: oneCost, canAfford: false };
    }
    return {
      levelsToBuy: affordable,
      totalCost: geometricSeriesCost(baseCost, growth, currentLevel, affordable),
      canAfford: true,
    };
  }

  const targetCount = Math.min(buyMode, remaining);
  const totalCost = geometricSeriesCost(baseCost, growth, currentLevel, targetCount);
  return {
    levelsToBuy: targetCount,
    totalCost,
    canAfford: currency >= totalCost,
  };
}

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
