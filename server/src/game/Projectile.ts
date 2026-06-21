import { TankType, TANK_SPECS } from '../../../shared/tankTypes.js';

export class Projectile {
  public id: string;
  public ownerId: string;
  public x: number;
  public y: number;
  public z: number;
  public vx: number;
  public vy: number;
  public vz: number;
  public damage: number;
  public type: string;
  public speed = 110;
  private life = 2.5; // seconds before the shell fizzles

  constructor(
    ownerId: string,
    x: number,
    y: number,
    z: number,
    dir: { x: number; y: number; z: number },
    damage: number,
    type: string
  ) {
    this.id = `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.ownerId = ownerId;
    this.x = x;
    this.y = y;
    this.z = z;
    this.damage = damage;
    this.type = type;

    const spec = TANK_SPECS[type as TankType];
    if (spec && spec.shellSpeed > 0) this.speed = spec.shellSpeed;

    this.vx = dir.x * this.speed;
    this.vy = dir.y * this.speed;
    this.vz = dir.z * this.speed;
  }

  public update(dt: number): boolean {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.z += this.vz * dt;
    this.life -= dt;
    return this.life <= 0; // true when expired
  }
}
