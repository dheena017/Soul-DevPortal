export const VAULT_UPGRADE_CONFIG = {
  baseCost: 400,
  costGrowth: 1.36,
  hpPerLevel: 4,
  breachShieldPerLevel: 0.02, // -2% stolen gold per level
  maxBreachShield: 0.6, // up to 60% reduction in gold stolen on breach
  adBonusLevels: 2,
} as const;

export const TAP_UPGRADE_CONFIG = {
  baseCost: 300,
  costGrowth: 1.34,
  baseDamage: 7,
  damageGrowth: 1.22,
  flatDamagePerLevel: 4,
  baseCritChance: 0.05,
  critPerLevel: 0.015,
  maxCritChance: 0.4,
  adBonusLevels: 2,
  adOverdriveSeconds: 45,
} as const;

export function getVaultBonusHp(vaultUpgradeLevel: number): number {
  return Math.max(0, Math.floor(vaultUpgradeLevel)) * VAULT_UPGRADE_CONFIG.hpPerLevel;
}

export function getVaultBreachShield(vaultUpgradeLevel: number): number {
  return Math.min(
    VAULT_UPGRADE_CONFIG.maxBreachShield,
    Math.max(0, Math.floor(vaultUpgradeLevel)) * VAULT_UPGRADE_CONFIG.breachShieldPerLevel
  );
}

export function getBaseTapDamageForLevel(tapUpgradeLevel: number): number {
  const lvl = Math.max(0, Math.floor(tapUpgradeLevel));
  return (
    TAP_UPGRADE_CONFIG.baseDamage * Math.pow(TAP_UPGRADE_CONFIG.damageGrowth, lvl) +
    lvl * TAP_UPGRADE_CONFIG.flatDamagePerLevel
  );
}

export function getTapCritChance(tapUpgradeLevel: number): number {
  const lvl = Math.max(0, Math.floor(tapUpgradeLevel));
  return Math.min(
    TAP_UPGRADE_CONFIG.maxCritChance,
    TAP_UPGRADE_CONFIG.baseCritChance + lvl * TAP_UPGRADE_CONFIG.critPerLevel
  );
}
