import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { LobbyManager } from './matchmaking/Lobby.js';

const app = express();
app.use(cors());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const lobbyManager = new LobbyManager(io);

const PORT = process.env.PORT || 10000;
httpServer.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
