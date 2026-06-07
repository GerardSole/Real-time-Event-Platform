import { Server as HttpServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { redis } from '../config/redis';
import { EventBus } from './event.bus';
import { connectionStore } from './connection.store';
import { usersOnlineTotal } from '../config/metrics';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
  SocketUserData,
} from './socket.types';

const PRESENCE_KEY = 'presence:online';

type AppSocketServer = SocketServer<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketUserData>;

export function initSocketGateway(httpServer: HttpServer, bus: EventBus): AppSocketServer {
  const io: AppSocketServer = new SocketServer(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    path: '/socket.io',
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token as string | undefined;
    if (!token) {
      return next(new Error('UNAUTHORIZED'));
    }
    try {
      const payload = jwt.verify(token, env.JWT_SECRET) as {
        sub: string;
        email: string;
        username: string;
        role?: string;
      };
      socket.data.user = { id: payload.sub, email: payload.email, username: payload.username, role: payload.role ?? 'user' };
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    if (socket.data.user) {
      connectionStore.increment();
      redis.sadd(PRESENCE_KEY, socket.data.user.id)
        .then((added) => { if (added) usersOnlineTotal.inc(); })
        .catch(() => {});
    }

    socket.on('channel.join', (channelId) => {
      socket.join(channelId);
    });

    socket.on('channel.leave', (channelId) => {
      socket.leave(channelId);
    });

    socket.on('disconnect', () => {
      if (socket.data.user) {
        connectionStore.decrement();
        redis.srem(PRESENCE_KEY, socket.data.user.id)
          .then((removed) => { if (removed) usersOnlineTotal.dec(); })
          .catch(() => {});
      }
    });
  });

  bus.on('message.created', (payload) => {
    io.to(payload.channelId).emit('message.created', payload);
  });

  bus.on('message.updated', (payload) => {
    io.to(payload.channelId).emit('message.updated', payload);
  });

  bus.on('message.deleted', (payload) => {
    io.to(payload.channelId).emit('message.deleted', payload);
  });

  return io;
}
