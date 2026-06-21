import { io, Socket } from 'socket.io-client';
import { GameState, PlayerState } from '@shared/protocol.js';
import { TankType } from '@shared/tankTypes.js';

export class SocketClient {
  public socket: Socket;
  public state: GameState | null = null;

  public onStateUpdate?: (state: GameState) => void;
  public onPlayerJoined?: (player: PlayerState) => void;
  public onPlayerLeft?: (id: string) => void;
  public onRespawn?: (id: string, x: number, y: number, z: number) => void;
  public onTankDied?: (id: string, killerId: string) => void;
  public onProjectileFired?: (id: string, x: number, y: number, z: number, vel: any) => void;

  constructor(url: string) {
    this.socket = io(url);
    this.setupListeners();
  }

  private setupListeners() {
    this.socket.on('gameState', (state: GameState) => {
      this.state = state;
      this.onStateUpdate?.(state);
    });
    this.socket.on('playerJoined', (player: PlayerState) => this.onPlayerJoined?.(player));
    this.socket.on('playerLeft', (id: string) => this.onPlayerLeft?.(id));
    this.socket.on('tankRespawned', (id: string, x: number, y: number, z: number) =>
      this.onRespawn?.(id, x, y, z)
    );
    this.socket.on('tankDied', (id: string, killerId: string) => this.onTankDied?.(id, killerId));
    this.socket.on('projectileFired', (id: string, x: number, y: number, z: number, vel: any) =>
      this.onProjectileFired?.(id, x, y, z, vel)
    );
  }

  public join(name: string, tankType: TankType, team: string, mode: string) {
    this.socket.emit('join', name, tankType, team, mode);
  }

  public sendPosition(x: number, y: number, z: number, rotation: number) {
    this.socket.emit('updatePosition', { x, y, z, rotation });
  }

  public sendTurretRotation(rotation: number) {
    this.socket.emit('turret', rotation);
  }

  public sendFlame(active: boolean) {
    this.socket.emit('flame', active);
  }

  public get id() {
    return this.socket.id;
  }
}
