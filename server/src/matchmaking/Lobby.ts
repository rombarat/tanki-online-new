import { Server, Socket } from 'socket.io';
import { GameRoom } from '../game/GameRoom.js';
import { TankType } from '../../../shared/tankTypes.js';

export class LobbyManager {
  private io: Server;
  private rooms: Map<string, GameRoom> = new Map();

  constructor(io: Server) {
    this.io = io;
    this.setupListeners();
  }

  private setupListeners() {
    this.io.on('connection', (socket) => {
      socket.on('join', (name: string, tankType: TankType, team: string, mode: string) => {
        const player = {
          name,
          tankType,
          team,
          isDead: false,
          hp: 100, // example base value
          maxHp: 100
        };
        // Find an open room or create one
        let targetRoomId = this.findOpenRoom(mode);
        
        if (!targetRoomId) {
          targetRoomId = `room_${Date.now()}`;
          const newRoom = new GameRoom(this.io, targetRoomId, mode);
          newRoom.start();
          this.rooms.set(targetRoomId, newRoom);
        }

        const room = this.rooms.get(targetRoomId);
        if (room) {
          room.addPlayer(socket, name, tankType, team);
        }
      });

      socket.on('disconnect', () => {
        // Remove from all rooms
        this.rooms.forEach((room, roomId) => {
          room.removePlayer(socket.id);
          if (room.getPlayerCount() === 0) {
            room.stop();
            this.rooms.delete(roomId);
          }
        });
      });
    });
  }

  private findOpenRoom(mode: string): string | null {
    for (const [roomId, room] of this.rooms.entries()) {
      // In MVP, we just join the first available room
      if (room.getPlayerCount() < 8) { // MAX_PLAYERS
        return roomId;
      }
    }
    return null;
  }
}
