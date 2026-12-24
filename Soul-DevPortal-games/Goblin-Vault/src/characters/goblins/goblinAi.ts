import type { ActiveHero, GoblinRoleId, GoblinWorkerVisual } from '../../types/characters';
import type { FloorState, LootCoin } from '../../types/elements';
import { TRAP_SLOT_POSITIONS } from '../../elements/traps/trapData';
import { getEnforcerBashDamage } from './goblinData';

const ROLES: GoblinRoleId[] = [
  'mechanic',
  'scavenger',
  'enforcer',
  'alchemist',
  'hauler',
  'engineer',
];

/**
 * Ensures each unlocked floor has one animated goblin worker sprite per hired role.
 */
export function syncGoblinVisuals(
  floors: FloorState[],
  visuals: GoblinWorkerVisual[]
): GoblinWorkerVisual[] {
  const next: GoblinWorkerVisual[] = [];

  for (const floor of floors) {
    for (let rIdx = 0; rIdx < ROLES.length; rIdx++) {
      const role = ROLES[rIdx];
      if ((floor.goblins[role] ?? 0) > 0) {
        const existing = visuals.find(
          (v) => v.floorIndex === floor.depthIndex && v.role === role
        );
        if (existing) {
          next.push(existing);
        } else {
          next.push({
            role,
            floorIndex: floor.depthIndex,
            x: 0.14 + rIdx * 0.14,
            direction: rIdx % 2 === 0 ? 1 : -1,
            phase: Math.random() * Math.PI * 2,
            actionTimer: 0,
            bashCooldown: 0.6 + rIdx * 0.25,
          });
        }
      }
    }
  }

  return next;
}

export interface GoblinTickCallbacks {
  onEnforcerBash: (hero: ActiveHero, damage: number, floorIndex: number) => void;
  onScavengerCollectCoin: (coin: LootCoin) => void;
  onHaulerCollectCoin: (coin: LootCoin) => void;
  onEngineerTuneTrap: (
    floorIndex: number,
    slotIndex: number,
    secondsSaved: number,
    x: number
  ) => void;
  onAlchemistHasteFloor: (floorIndex: number, secondsSaved: number, x: number) => void;
}

/**
 * Updates goblin worker patrol movement, coin sweeping, trap tuning, elixir haste, and enforcer bashes.
 * Speeds are adjusted to be calmer and more measured.
 */
export function updateGoblinWorkers(
  dt: number,
  floors: FloorState[],
  visuals: GoblinWorkerVisual[],
  heroes: ActiveHero[],
  coins: LootCoin[],
  speedMult: number,
  unionMult: number,
  globalDamageMult: number,
  callbacks: GoblinTickCallbacks
): void {
  for (const worker of visuals) {
    const floor = floors[worker.floorIndex];
    if (!floor) continue;
    const level = floor.goblins[worker.role] ?? 0;
    if (level <= 0) continue;

    worker.phase += dt * 4.5 * speedMult;
    if (worker.actionTimer > 0) {
      worker.actionTimer = Math.max(0, worker.actionTimer - dt);
    }

    if (worker.role === 'mechanic') {
      // Patrols between the 3 trap slots (0.22, 0.5, 0.78)
      const speed = 0.10 * speedMult;
      worker.x += worker.direction * speed * dt;
      if (worker.x > 0.82) {
        worker.x = 0.82;
        worker.direction = -1;
        worker.actionTimer = 0.35;
      } else if (worker.x < 0.18) {
        worker.x = 0.18;
        worker.direction = 1;
        worker.actionTimer = 0.35;
      }
    } else if (worker.role === 'scavenger') {
      // Seeks closest uncollected coin on this floor, otherwise patrols
      let nearest: LootCoin | null = null;
      let bestDist = Infinity;
      for (const c of coins) {
        if (c.collected || c.floorIndex !== worker.floorIndex) continue;
        const d = Math.abs(c.x - worker.x);
        if (d < bestDist) {
          bestDist = d;
          nearest = c;
        }
      }
      const speed = 0.18 * speedMult;
      if (nearest) {
        const dx = nearest.x - worker.x;
        worker.direction = dx >= 0 ? 1 : -1;
        worker.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
        if (Math.abs(nearest.x - worker.x) < 0.045) {
          callbacks.onScavengerCollectCoin(nearest);
          worker.actionTimer = 0.25;
        }
      } else {
        worker.x += worker.direction * 0.07 * speedMult * dt;
        if (worker.x > 0.88) {
          worker.x = 0.88;
          worker.direction = -1;
        } else if (worker.x < 0.12) {
          worker.x = 0.12;
          worker.direction = 1;
        }
      }
    } else if (worker.role === 'hauler') {
      // Rolls a wide-magnet gold minecart toward coins, vacuuming everything within 0.18 radius
      let nearest: LootCoin | null = null;
      let bestDist = Infinity;
      for (const c of coins) {
        if (c.collected || c.floorIndex !== worker.floorIndex) continue;
        const d = Math.abs(c.x - worker.x);
        if (d < bestDist) {
          bestDist = d;
          nearest = c;
        }
      }

      const speed = 0.15 * speedMult;
      if (nearest) {
        const dx = nearest.x - worker.x;
        worker.direction = dx >= 0 ? 1 : -1;
        worker.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
      } else {
        worker.x += worker.direction * 0.075 * speedMult * dt;
        if (worker.x > 0.86) {
          worker.x = 0.86;
          worker.direction = -1;
        } else if (worker.x < 0.14) {
          worker.x = 0.14;
          worker.direction = 1;
        }
      }

      // Wide-radius cart sweep collects all coins within 0.18 corridor units
      let sweptAny = false;
      for (const c of coins) {
        if (c.collected || c.floorIndex !== worker.floorIndex) continue;
        if (Math.abs(c.x - worker.x) <= 0.18) {
          callbacks.onHaulerCollectCoin(c);
          sweptAny = true;
        }
      }
      if (sweptAny) {
        worker.actionTimer = 0.25;
      }
    } else if (worker.role === 'engineer') {
      // Patrols trap slots and applies live cooldown tuning bursts when passing installed traps
      worker.bashCooldown = Math.max(0, worker.bashCooldown - dt * speedMult);
      const speed = 0.11 * speedMult;
      worker.x += worker.direction * speed * dt;
      if (worker.x > 0.83) {
        worker.x = 0.83;
        worker.direction = -1;
      } else if (worker.x < 0.17) {
        worker.x = 0.17;
        worker.direction = 1;
      }

      if (worker.bashCooldown <= 0) {
        let bestSlotIndex = -1;
        let bestDist = 0.12;
        for (const slot of floor.trapSlots) {
          if (!slot.trapId) continue;
          const slotX = TRAP_SLOT_POSITIONS[slot.slotIndex];
          const d = Math.abs(worker.x - slotX);
          if (d <= bestDist) {
            bestDist = d;
            bestSlotIndex = slot.slotIndex;
          }
        }
        if (bestSlotIndex !== -1) {
          const secondsSaved = Math.min(0.65, 0.22 + level * 0.04) * unionMult;
          callbacks.onEngineerTuneTrap(worker.floorIndex, bestSlotIndex, secondsSaved, worker.x);
          worker.actionTimer = 0.38;
          worker.bashCooldown = Math.max(1.2, 2.6 - level * 0.08);
        }
      }
    } else if (worker.role === 'alchemist') {
      // Patrols corridor and releases periodic haste mist bursts accelerating all traps on the floor
      worker.bashCooldown = Math.max(0, worker.bashCooldown - dt * speedMult);
      const speed = 0.09 * speedMult;
      worker.x += worker.direction * speed * dt;
      if (worker.x > 0.82) {
        worker.x = 0.82;
        worker.direction = -1;
      } else if (worker.x < 0.18) {
        worker.x = 0.18;
        worker.direction = 1;
      }

      if (worker.bashCooldown <= 0 && floor.trapSlots.some((s) => s.trapId !== null)) {
        const secondsSaved = Math.min(0.45, 0.14 + level * 0.03) * unionMult;
        callbacks.onAlchemistHasteFloor(worker.floorIndex, secondsSaved, worker.x);
        worker.actionTimer = 0.42;
        worker.bashCooldown = Math.max(2.0, 4.0 - level * 0.1);
      }
    } else if (worker.role === 'enforcer') {
      worker.bashCooldown = Math.max(0, worker.bashCooldown - dt * speedMult);
      // Finds closest living hero on this floor
      let target: ActiveHero | null = null;
      let bestDist = Infinity;
      for (const h of heroes) {
        if (h.hp <= 0 || h.floorIndex !== worker.floorIndex) continue;
        const d = Math.abs(h.x - worker.x);
        if (d < bestDist) {
          bestDist = d;
          target = h;
        }
      }
      const speed = 0.12 * speedMult;
      if (target) {
        const dx = target.x - worker.x;
        worker.direction = dx >= 0 ? 1 : -1;
        if (Math.abs(dx) > 0.05) {
          worker.x += Math.sign(dx) * Math.min(Math.abs(dx), speed * dt);
        } else if (worker.bashCooldown <= 0) {
          const dmg = getEnforcerBashDamage(
            level,
            worker.floorIndex,
            unionMult,
            globalDamageMult
          );
          callbacks.onEnforcerBash(target, dmg, worker.floorIndex);
          worker.actionTimer = 0.35;
          worker.bashCooldown = Math.max(0.75, 1.85 - level * 0.04);
        }
      } else {
        worker.x += worker.direction * 0.06 * speedMult * dt;
        if (worker.x > 0.84) {
          worker.x = 0.84;
          worker.direction = -1;
        } else if (worker.x < 0.16) {
          worker.x = 0.16;
          worker.direction = 1;
        }
      }
    }
  }
}
