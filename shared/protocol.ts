import { TankType } from './tankTypes.js';

export interface PlayerState {
  id: string;
  name: string;
  team: string;
  tankType: TankType;
  x: number;
  y: number;
  z: number;
  rotation: number;
  turretRotation: number;
  hp: number;
  maxHp: number;
  isDead: boolean;
  /** Current flame fuel (Flamer only). */
  fuel: number;
  /** Max flame fuel (Flamer only). */
  maxFuel: number;
  /** True while the Flamer is actively spraying fire this tick. */
  flaming: boolean;
}

export interface FlagState {
  team: string;          // which team owns this flag
  x: number;
  z: number;
  carrier: string | null; // player id carrying it, or null
  home: boolean;          // true when sitting at its home base
}

export interface GameState {
  roomId: string;
  players: Record<string, PlayerState>;
  scores: Record<string, number>;
  projectiles: { id: string, x: number, y: number, z: number, type: string }[];
  flags: FlagState[];
  mode: string;
}

// Client -> Server events
export interface ClientEvents {
  join: (name: string, tankType: TankType, team: string, mode: string) => void;
  move: (inputs: { forward: boolean; backward: boolean; left: boolean; right: boolean }) => void;
  turret: (rotation: number) => void;
  shoot: () => void;
  /** Sent every tick the Flamer is holding fire. */
  flame: (active: boolean) => void;
  useAbility: () => void;
  switchTeam: (newTeam: string) => void;
}

// Server -> Client events
export interface ServerEvents {
  gameState: (state: GameState) => void;
  playerJoined: (player: PlayerState) => void;
  playerLeft: (id: string) => void;
  projectileFired: (id: string, x: number, y: number, z: number, velocity: any) => void;
  tankHit: (id: string, damage: number, currentHp: number) => void;
  tankDied: (id: string, killerId: string) => void;
  tankRespawned: (id: string, x: number, y: number, z: number) => void;
  abilityUsed: (id: string, abilityName: string) => void;
  error: (msg: string) => void;
}
