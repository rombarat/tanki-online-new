import { Server, Socket } from 'socket.io';
import { GameState, PlayerState } from '../../../shared/protocol.js';
import { GameConfig } from '../../../shared/gameConfig.js';
import { TankType, TANK_SPECS } from '../../../shared/tankTypes.js';
import { Projectile } from './Projectile.js';

export class GameRoom {
  private io: Server;
  private roomId: string;
  private state: GameState;
  private intervalId: NodeJS.Timeout | null = null;
  private sockets: Map<string, Socket> = new Map();
  private projectiles: Projectile[] = [];
  /** Players currently holding the flame trigger. */
  private flameHeld: Set<string> = new Set();

  constructor(io: Server, roomId: string, mode: string) {
    this.io = io;
    this.roomId = roomId;
    this.state = {
      roomId,
      players: {},
      scores: {},
      projectiles: [],
      flags: [],
      mode: mode,
    };

    if (mode === GameConfig.MODE_CTF) {
      this.state.flags = [
        { team: GameConfig.TEAM_RED, x: 0, z: 40, carrier: null, home: true },
        { team: GameConfig.TEAM_BLUE, x: 0, z: -40, carrier: null, home: true }
      ];
    }
  }

  /** Home base position for a team's flag / capture point. */
  private basePos(team: string): { x: number; z: number } {
    return team === GameConfig.TEAM_RED ? { x: 0, z: 40 } : { x: 0, z: -40 };
  }

  public start() {
    this.intervalId = setInterval(() => {
      this.tick();
    }, 1000 / GameConfig.TICK_RATE);
  }

  public stop() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  public getPlayerCount() {
    return this.sockets.size;
  }

  /**
   * Returns a spawn position guaranteed to be clear of all solid walls.
   * Fixes the "respawn inside a wall and get stuck" bug.
   */
  private findSafeSpawn(): { x: number; z: number } {
    const margin = 2.5; // tank radius + breathing room
    const limit = GameConfig.MAP_SIZE / 2 - 6;

    const isClear = (x: number, z: number) => {
      for (const w of GameConfig.WALLS) {
        if (w.h <= 1) continue; // bases / flat tiles are walkable
        const minX = w.x - w.w / 2 - margin;
        const maxX = w.x + w.w / 2 + margin;
        const minZ = w.z - w.d / 2 - margin;
        const maxZ = w.z + w.d / 2 + margin;
        if (x > minX && x < maxX && z > minZ && z < maxZ) return false;
      }
      return true;
    };

    for (let i = 0; i < 60; i++) {
      const x = (Math.random() - 0.5) * 2 * limit;
      const z = (Math.random() - 0.5) * 2 * limit;
      if (isClear(x, z)) return { x, z };
    }
    // Fallback: a known-open corner.
    return { x: limit * 0.8, z: limit * 0.8 };
  }

  public addPlayer(socket: Socket, name: string, tankType: TankType, team: string) {
    const spawn = this.findSafeSpawn();
    const specs = TANK_SPECS[tankType];

    const player: PlayerState = {
      id: socket.id,
      name,
      team,
      tankType,
      x: spawn.x,
      y: 0,
      z: spawn.z,
      rotation: 0,
      turretRotation: 0,
      hp: specs.maxHp,
      maxHp: specs.maxHp,
      isDead: false,
      fuel: specs.maxFuel ?? 0,
      maxFuel: specs.maxFuel ?? 0,
      flaming: false
    };

    this.state.players[socket.id] = player;
    this.state.scores[socket.id] = 0;
    this.sockets.set(socket.id, socket);

    socket.join(this.roomId);
    socket.emit('gameState', this.state);
    socket.to(this.roomId).emit('playerJoined', player);

    this.setupSocketListeners(socket);
  }

  public removePlayer(socketId: string) {
    if (this.state.players[socketId]) {
      delete this.state.players[socketId];
      delete this.state.scores[socketId];
      this.sockets.delete(socketId);
      this.flameHeld.delete(socketId);
      this.io.to(this.roomId).emit('playerLeft', socketId);
    }
  }

  private setupSocketListeners(socket: Socket) {
    socket.on('turret', (rotation: number) => {
      const player = this.state.players[socket.id];
      if (player) player.turretRotation = rotation;
    });

    socket.on('updatePosition', (pos: { x: number; y: number; z: number; rotation: number }) => {
      const player = this.state.players[socket.id];
      if (player && !player.isDead) {
        player.x = pos.x;
        player.y = pos.y;
        player.z = pos.z;
        player.rotation = pos.rotation;
      }
    });

    socket.on('shoot', (dir: { x: number; y: number; z: number }) => {
      const player = this.state.players[socket.id];
      if (!player || player.isDead) return;
      const specs = TANK_SPECS[player.tankType];
      if (specs.flame) return; // flamers don't fire shells

      const proj = new Projectile(
        socket.id,
        player.x,
        player.y + 1.5,
        player.z,
        dir,
        specs.damage,
        player.tankType
      );
      this.projectiles.push(proj);
      this.io.to(this.roomId).emit('projectileFired', proj.id, proj.x, proj.y, proj.z, dir);
    });

    socket.on('flame', (active: boolean) => {
      if (active) this.flameHeld.add(socket.id);
      else this.flameHeld.delete(socket.id);
    });
  }

  private respawn(id: string) {
    const p = this.state.players[id];
    if (!p) return;
    const spawn = this.findSafeSpawn();
    const specs = TANK_SPECS[p.tankType];
    p.isDead = false;
    p.hp = specs.maxHp;
    p.x = spawn.x;
    p.z = spawn.z;
    p.fuel = specs.maxFuel ?? 0;
    p.flaming = false;
    // Tell the client to teleport its local prediction to the safe spawn.
    this.io.to(this.roomId).emit('tankRespawned', id, spawn.x, 0, spawn.z);
  }

  private updateFlamers(dt: number) {
    for (const id in this.state.players) {
      const p = this.state.players[id];
      const specs = TANK_SPECS[p.tankType];
      if (!specs.flame) continue;

      const wantsFire = this.flameHeld.has(id) && !p.isDead && p.fuel > 0;

      if (wantsFire) {
        p.flaming = true;
        p.fuel = Math.max(0, p.fuel - (specs.fuelDrain ?? 0) * dt);

        // Apply cone damage to enemies in front of the turret.
        const range = specs.flameRange ?? 12;
        const dps = specs.flameDps ?? 40;
        const fx = Math.sin(p.turretRotation);
        const fz = Math.cos(p.turretRotation);
        const cosHalf = Math.cos((35 * Math.PI) / 180); // 35° half-angle cone

        for (const otherId in this.state.players) {
          if (otherId === id) continue;
          const other = this.state.players[otherId];
          if (other.isDead) continue;
          const dx = other.x - p.x;
          const dz = other.z - p.z;
          const dist = Math.sqrt(dx * dx + dz * dz);
          if (dist > range || dist < 0.01) continue;
          const dot = (dx * fx + dz * fz) / dist;
          if (dot < cosHalf) continue; // outside the cone

          other.hp -= dps * dt;
          this.io.to(this.roomId).emit('tankHit', otherId, dps * dt, other.hp);
          if (other.hp <= 0) {
            other.isDead = true;
            this.state.scores[id] = (this.state.scores[id] ?? 0) + 1;
            this.io.to(this.roomId).emit('tankDied', otherId, id);
            setTimeout(() => this.respawn(otherId), GameConfig.RESPAWN_TIME);
          }
        }
      } else {
        p.flaming = false;
        p.fuel = Math.min(specs.maxFuel ?? 0, p.fuel + (specs.fuelRecharge ?? 0) * dt);
      }
    }
  }

  private updateFlags() {
    const PICKUP = 3.5;
    const CAPTURE = 6;

    for (const flag of this.state.flags) {
      const home = this.basePos(flag.team);

      if (flag.carrier) {
        const carrier = this.state.players[flag.carrier];
        // Carrier gone or dead -> the flag returns home.
        if (!carrier || carrier.isDead) {
          flag.carrier = null;
          flag.home = true;
          flag.x = home.x;
          flag.z = home.z;
          continue;
        }
        // Flag follows the carrier.
        flag.x = carrier.x;
        flag.z = carrier.z;

        // Capture: carrier reaches their own base and their own flag is home.
        const base = this.basePos(carrier.team);
        const ownFlag = this.state.flags.find((f) => f.team === carrier.team);
        const dist = Math.hypot(carrier.x - base.x, carrier.z - base.z);
        if (dist < CAPTURE && ownFlag && ownFlag.home) {
          this.state.scores[carrier.id] = (this.state.scores[carrier.id] ?? 0) + 5;
          flag.carrier = null;
          flag.home = true;
          flag.x = home.x;
          flag.z = home.z;
          this.io.to(this.roomId).emit('abilityUsed', carrier.id, 'flagCapture');
        }
        continue;
      }

      // On the ground: handle pickups / returns.
      for (const id in this.state.players) {
        const p = this.state.players[id];
        if (p.isDead) continue;
        const d = Math.hypot(p.x - flag.x, p.z - flag.z);
        if (p.team !== flag.team && d < PICKUP) {
          // Enemy grabs the flag.
          flag.carrier = id;
          flag.home = false;
          break;
        }
        if (p.team === flag.team && !flag.home && d < PICKUP) {
          // Friendly touches a dropped flag -> instant return.
          flag.home = true;
          flag.x = home.x;
          flag.z = home.z;
          break;
        }
      }
    }
  }

  /** True if a point overlaps any solid wall (used to block shells). */
  private hitsWall(x: number, z: number): boolean {
    for (const w of GameConfig.WALLS) {
      if (w.h <= 1) continue; // bases / flat tiles don't block shots
      const minX = w.x - w.w / 2;
      const maxX = w.x + w.w / 2;
      const minZ = w.z - w.d / 2;
      const maxZ = w.z + w.d / 2;
      if (x > minX && x < maxX && z > minZ && z < maxZ) return true;
    }
    return false;
  }

  private tick() {
    const dt = 1 / GameConfig.TICK_RATE;

    this.updateFlamers(dt);
    if (this.state.mode === GameConfig.MODE_CTF) this.updateFlags();

    // Update projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const dead = p.update(dt);

      // Shells are stopped by solid walls. Sample along the path travelled this
      // tick so fast rounds can't tunnel through thin walls.
      let wallHit = false;
      const sx = p.x - p.vx * dt;
      const sz = p.z - p.vz * dt;
      for (let s = 0; s <= 6; s++) {
        const k = s / 6;
        if (this.hitsWall(sx + (p.x - sx) * k, sz + (p.z - sz) * k)) {
          wallHit = true;
          break;
        }
      }

      let hit = false;
      for (const id in this.state.players) {
        if (id === p.ownerId) continue;
        const player = this.state.players[id];
        if (player.isDead) continue;

        const dx = player.x - p.x;
        const dy = player.y + 1 - p.y;
        const dz = player.z - p.z;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

        if (dist < 2.0) {
          hit = true;
          player.hp -= p.damage;
          this.io.to(this.roomId).emit('tankHit', id, p.damage, player.hp);
          if (player.hp <= 0) {
            player.isDead = true;
            this.state.scores[p.ownerId] = (this.state.scores[p.ownerId] ?? 0) + 1;
            this.io.to(this.roomId).emit('tankDied', id, p.ownerId);
            setTimeout(() => this.respawn(id), GameConfig.RESPAWN_TIME);
          }
          break;
        }
      }

      if (dead || hit || wallHit || p.y < 0) {
        this.projectiles.splice(i, 1);
      }
    }

    this.state.projectiles = this.projectiles.map((p) => ({
      id: p.id,
      x: p.x,
      y: p.y,
      z: p.z,
      type: p.type
    }));

    this.io.to(this.roomId).emit('gameState', this.state);
  }
}
