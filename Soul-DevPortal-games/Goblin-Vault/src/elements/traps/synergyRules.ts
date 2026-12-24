import type { FloorState, SynergyDef, TrapTypeId } from '../../types/elements';

export const SYNERGY_CATALOG: SynergyDef[] = [
  {
    id: 'shatter',
    name: 'Shatter Combo',
    description: 'Frost Rune + Spike Pit or Boulder Chute deals +35% damage to chilled heroes.',
    requiredGroups: [['frost_rune'], ['spike_pit', 'boulder_chute']],
    accentColor: '#38BDF8',
  },
  {
    id: 'overcharge',
    name: 'Overcharge Inferno',
    description: 'Flame Brazier + Lightning Coil detonates burning heroes for 42% AoE blast.',
    requiredGroups: [['flame_brazier'], ['lightning_coil']],
    accentColor: '#C084FC',
  },
  {
    id: 'armor_shred',
    name: 'Armor Shred',
    description: 'Sawblade Pendulum + Spike Pit strips 30% hero armor for 4 seconds.',
    requiredGroups: [['sawblade'], ['spike_pit']],
    accentColor: '#F87171',
  },
];

export function getActiveFloorSynergies(floor: FloorState): SynergyDef[] {
  const installed = new Set<TrapTypeId>();
  for (const slot of floor.trapSlots) {
    if (slot.trapId) installed.add(slot.trapId);
  }

  return SYNERGY_CATALOG.filter((syn) => {
    const [groupA, groupB] = syn.requiredGroups;
    const hasA = groupA.some((id) => installed.has(id));
    const hasB = groupB.some((id) => installed.has(id));
    return hasA && hasB;
  });
}

export function hasFloorSynergy(floor: FloorState, synergyId: SynergyDef['id']): boolean {
  return getActiveFloorSynergies(floor).some((s) => s.id === synergyId);
}
