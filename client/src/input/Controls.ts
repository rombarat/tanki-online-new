import * as THREE from 'three';
import { TankModel } from '../game/TankModel.js';
import { SocketClient } from '../network/SocketClient.js';
import { TANK_SPECS, TankType } from '@shared/tankTypes.js';
import { CameraManager } from '../game/Camera.js';
import { GameConfig } from '@shared/gameConfig.js';

export class Controls {
  private keys: Record<string, boolean> = {};
  private tank: TankModel | null = null;
  private socket: SocketClient;
  private cameraManager: CameraManager;
  private tankType: TankType = TankType.Warrior;

  // Local predicted state.
  private x = 0;
  private z = 0;
  private rotation = 0;
  private turretRotation = 0;
  private lastShot = 0;

  private mouseDown = false;
  private flameActive = false;
  private dead = false;

  // Aiming helpers.
  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private center = new THREE.Vector2(0, 0);
  private aimPoint = new THREE.Vector3();

  constructor(socket: SocketClient, cameraManager: CameraManager) {
    this.socket = socket;
    this.cameraManager = cameraManager;

    window.addEventListener('keydown', (e) => (this.keys[e.code] = true));
    window.addEventListener('keyup', (e) => (this.keys[e.code] = false));
    window.addEventListener('mousemove', this.onMouseMove.bind(this));
    window.addEventListener('mousedown', this.onMouseDown.bind(this));
    window.addEventListener('mouseup', this.onMouseUp.bind(this));
    window.addEventListener('blur', () => this.stopFlame());
  }

  public attach(tank: TankModel, type: TankType, startX: number, startZ: number) {
    this.tank = tank;
    this.tankType = type;
    this.x = startX;
    this.z = startZ;
  }

  public setPosition(x: number, z: number) {
    this.x = x;
    this.z = z;
  }

  public setDead(dead: boolean) {
    this.dead = dead;
    if (dead) this.stopFlame();
  }

  private get isFlamer() {
    return this.tankType === TankType.Flamer;
  }

  private onMouseMove(e: MouseEvent) {
    if (!this.tank || document.pointerLockElement !== document.body) return;
    // Mouse only rotates left/right. The vertical angle is locked so aiming is
    // always horizontal.
    this.cameraManager.yaw -= e.movementX * 0.0022;
  }

  private onMouseDown(e: MouseEvent) {
    if (!this.tank || document.pointerLockElement !== document.body) return;
    if (e.button !== 0) return;
    this.mouseDown = true;
    if (this.isFlamer) this.startFlame();
  }

  private onMouseUp(e: MouseEvent) {
    if (e.button !== 0) return;
    this.mouseDown = false;
    this.stopFlame();
  }

  private startFlame() {
    if (this.flameActive) return;
    this.flameActive = true;
    this.socket.sendFlame(true);
  }

  private stopFlame() {
    this.mouseDown = false;
    if (!this.flameActive) return;
    this.flameActive = false;
    this.socket.sendFlame(false);
  }

  /** Project the centre-screen crosshair onto the ground to get a world aim point. */
  private computeAim(): { yaw: number; dir: { x: number; y: number; z: number } } {
    this.raycaster.setFromCamera(this.center, this.cameraManager.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.aimPoint);
    // Use the crosshair to pick the firing *bearing* only; the shell always
    // travels flat/horizontal so it flies side-to-side instead of into the ground.
    let yaw: number;
    if (hit) {
      yaw = Math.atan2(this.aimPoint.x - this.x, this.aimPoint.z - this.z);
    } else {
      yaw = this.cameraManager.yaw;
    }
    return { yaw, dir: { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) } };
  }

  private collides(x: number, z: number): boolean {
    const r = 1.5;
    for (const w of GameConfig.WALLS) {
      if (w.h <= 1) continue;
      const minX = w.x - w.w / 2 - r;
      const maxX = w.x + w.w / 2 + r;
      const minZ = w.z - w.d / 2 - r;
      const maxZ = w.z + w.d / 2 + r;
      if (x > minX && x < maxX && z > minZ && z < maxZ) return true;
    }
    return false;
  }

  public update(dt: number) {
    if (!this.tank) return;

    if (this.dead) {
      this.tank.updateState(this.x, 0, this.z, this.rotation, this.turretRotation);
      return;
    }

    const specs = TANK_SPECS[this.tankType];
    const speed = specs.speed * dt;
    const rotSpeed = 2.4 * dt;

    let dx = 0;
    let dz = 0;
    if (this.keys['KeyW']) { dx -= Math.sin(this.rotation) * speed; dz -= Math.cos(this.rotation) * speed; }
    if (this.keys['KeyS']) { dx += Math.sin(this.rotation) * speed; dz += Math.cos(this.rotation) * speed; }
    if (this.keys['KeyA']) this.rotation += rotSpeed;
    if (this.keys['KeyD']) this.rotation -= rotSpeed;

    if (this.collides(this.x, this.z)) {
      this.x += dx;
      this.z += dz;
    } else {
      if (!this.collides(this.x + dx, this.z)) this.x += dx;
      if (!this.collides(this.x, this.z + dz)) this.z += dz;
    }

    const lim = GameConfig.MAP_SIZE / 2 - 2;
    this.x = Math.max(-lim, Math.min(lim, this.x));
    this.z = Math.max(-lim, Math.min(lim, this.z));

    // Aim toward the crosshair.
    const aim = this.computeAim();
    this.turretRotation = aim.yaw;

    // Weapons.
    if (!this.isFlamer) {
      const now = Date.now();
      if (this.mouseDown && now - this.lastShot >= specs.reloadTime) {
        this.lastShot = now;
        this.socket.socket.emit('shoot', aim.dir);
        this.tank.fire();
        const kick = this.tankType === TankType.Titan ? 0.22 : this.tankType === TankType.Sniper ? 0.2 : 0.14;
        this.cameraManager.addShake(kick);
      }
    }

    this.tank.updateState(this.x, 0, this.z, this.rotation, this.turretRotation);
    this.socket.sendPosition(this.x, 0, this.z, this.rotation);
    this.socket.sendTurretRotation(this.turretRotation);
  }
}
