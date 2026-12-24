import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeGrandLogProgress,
  computeStageProgress,
  formatRiceCompact,
  formatRiceFull,
  GOAL_GRAINS,
} from './bigNumber.ts';

describe('bigNumber utilities', () => {
  it('formats small and mid values in compact and full modes', () => {
    assert.equal(formatRiceCompact(0), '0');
    assert.equal(formatRiceCompact(14502), '14.5K');
    assert.equal(formatRiceFull(14502), '14,502');
    assert.equal(formatRiceCompact(1_250_000), '1.25M');
    assert.equal(formatRiceCompact(4_800_000_000), '4.80B');
  });

  it('formats 10^22 (10 Sextillion) without scientific notation', () => {
    assert.equal(formatRiceCompact(GOAL_GRAINS), '10.0Sx');
    assert.equal(formatRiceFull(GOAL_GRAINS), '10,000,000,000,000,000,000,000');
  });

  it('guards against NaN and Infinity', () => {
    assert.equal(formatRiceCompact(Number.NaN), '0');
    assert.equal(formatRiceFull(Number.POSITIVE_INFINITY), '0');
    assert.equal(computeStageProgress(500, 1000), 0.5);
    assert.equal(computeStageProgress(5000, 1000), 1);
    assert.equal(computeGrandLogProgress(GOAL_GRAINS), 1);
    assert.ok(computeGrandLogProgress(1e11) > 0.45 && computeGrandLogProgress(1e11) < 0.55);
  });
});
