export enum TankType {
  Scout = 'Scout',
  Warrior = 'Warrior',
  Titan = 'Titan',
  Sniper = 'Sniper',
  Flamer = 'Flamer'
}

export interface TankStats {
  speed: number;
  maxHp: number;
  damage: number;
  reloadTime: number;
  abilityCooldown: number;
  color: string;
  /** Muzzle velocity of the shell (units/sec). 0 for flame weapons. */
  shellSpeed: number;
  /** True for the continuous flamethrower weapon. */
  flame?: boolean;
  /** Max fuel for the flame weapon. */
  maxFuel?: number;
  /** Fuel drained per second while flaming. */
  fuelDrain?: number;
  /** Fuel recharged per second while NOT flaming. */
  fuelRecharge?: number;
  /** Effective range of the flame cone (units). */
  flameRange?: number;
  /** Damage per second applied to enemies caught in the flame cone. */
  flameDps?: number;
}

export const TANK_SPECS: Record<TankType, TankStats> = {
  [TankType.Scout]: {
    speed: 16,
    maxHp: 80,
    damage: 14,
    reloadTime: 360,
    abilityCooldown: 8000,
    color: '#2ecc71',
    shellSpeed: 120
  },
  [TankType.Warrior]: {
    speed: 11,
    maxHp: 130,
    damage: 24,
    reloadTime: 600,
    abilityCooldown: 15000,
    color: '#3498db',
    shellSpeed: 110
  },
  [TankType.Titan]: {
    speed: 7,
    maxHp: 220,
    damage: 45,
    reloadTime: 1100,
    abilityCooldown: 20000,
    color: '#e74c3c',
    shellSpeed: 80
  },
  [TankType.Sniper]: {
    speed: 10,
    maxHp: 90,
    damage: 60,
    reloadTime: 1300,
    abilityCooldown: 12000,
    color: '#9b59b6',
    shellSpeed: 200
  },
  [TankType.Flamer]: {
    speed: 20,
    maxHp: 140,
    damage: 0,
    reloadTime: 0,
    abilityCooldown: 10000,
    color: '#e67e22',
    shellSpeed: 0,
    flame: true,
    maxFuel: 100,
    fuelDrain: 34,      // ~3s of continuous fire
    fuelRecharge: 14,   // ~7s to fully refill when idle
    flameRange: 15,
    flameDps: 55
  }
};
