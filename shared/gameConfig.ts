export const GameConfig = {
  TICK_RATE: 20, // 20 Hz tick rate
  MAP_SIZE: 200,
  WALLS: [
    // format: { x, y, z, w, h, d }
    // Border walls
    { x: 0, y: 0, z: 100, w: 200, h: 4, d: 1 },
    { x: 0, y: 0, z: -100, w: 200, h: 4, d: 1 },
    { x: 100, y: 0, z: 0, w: 1, h: 4, d: 200 },
    { x: -100, y: 0, z: 0, w: 1, h: 4, d: 200 },
    // Center block
    { x: 0, y: 0, z: 0, w: 20, h: 3, d: 4 },
    { x: 20, y: 0, z: 10, w: 2, h: 3, d: 15 },
    { x: -20, y: 0, z: -10, w: 2, h: 3, d: 15 },
    { x: -15, y: 0, z: 20, w: 15, h: 3, d: 2 },
    { x: 15, y: 0, z: -20, w: 15, h: 3, d: 2 },
    // Bases (Using as walls for now, maybe flat)
    { x: 0, y: 0, z: 40, w: 10, h: 1, d: 10 }, // Red
    { x: 0, y: 0, z: -40, w: 10, h: 1, d: 10 }  // Blue
  ],
  MAX_PLAYERS: 8,
  TEAM_RED: 'Red',
  TEAM_BLUE: 'Blue',
  TEAM_FFA: 'FFA', // Free for all
  MODE_TEAM: 'TEAM',
  MODE_FFA: 'FFA',
  MODE_CTF: 'CTF',
  SPAWN_PROTECTION_TIME: 3000,
  RESPAWN_TIME: 5000,
};
