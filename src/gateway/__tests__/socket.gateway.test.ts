import { describe, it, expect, vi, beforeEach } from 'vitest';
import jwt from 'jsonwebtoken';

// ── hoisted mocks ──────────────────────────────────────────────────────────────

const { mockEmit, mockTo, mockIo } = vi.hoisted(() => {
  const mockEmit = vi.fn();
  const mockTo = vi.fn(() => ({ emit: mockEmit }));
  const mockIo = {
    use: vi.fn(),
    on: vi.fn(),
    to: mockTo,
  };
  return { mockEmit, mockTo, mockIo };
});

vi.mock('socket.io', () => ({
  Server: vi.fn(() => mockIo),
}));

vi.mock('../../config/env', () => ({
  env: {
    NODE_ENV: 'test',
    JWT_SECRET: 'test-secret-at-least-16-chars',
    PORT: 3000,
    HOST: '0.0.0.0',
    DATABASE_URL: 'postgresql://test:test@localhost/test',
    REDIS_URL: 'redis://localhost:6379',
    JWT_EXPIRES_IN: '7d',
  },
}));

vi.mock('../../config/redis', () => ({
  redis: { sadd: vi.fn().mockResolvedValue(1), srem: vi.fn().mockResolvedValue(1) },
  redisSub: {},
}));

// ── imports (after mocks) ──────────────────────────────────────────────────────

import { EventBus } from '../event.bus';
import { initSocketGateway } from '../socket.gateway';

// ── helpers ────────────────────────────────────────────────────────────────────

const SECRET = 'test-secret-at-least-16-chars';
const CHANNEL_ID = 'c0000000-0000-4000-8000-000000000001';

function makeValidToken(overrides: object = {}): string {
  return jwt.sign(
    { sub: 'user-id-1', email: 'alice@test.com', username: 'alice', role: 'user', ...overrides },
    SECRET,
    { expiresIn: '1h' },
  );
}

function getAuthMiddleware() {
  return mockIo.use.mock.calls[0][0] as (socket: any, next: any) => void;
}

function getConnectionHandler() {
  const call = (mockIo.on.mock.calls as any[]).find(([event]) => event === 'connection');
  return call[1] as (socket: any) => void;
}

// ── tests ──────────────────────────────────────────────────────────────────────

describe('SocketGateway', () => {
  let bus: EventBus;

  beforeEach(() => {
    vi.clearAllMocks();
    bus = new EventBus();
    initSocketGateway({} as any, bus);
  });

  // ── event bus broadcasting ──────────────────────────────────────────────────

  describe('event bus → socket broadcast', () => {
    it('broadcasts message.created to the channel room', () => {
      const payload = {
        id: 'msg-1',
        channelId: CHANNEL_ID,
        content: 'Hello',
        editedAt: null,
        createdAt: new Date().toISOString(),
        author: { id: 'user-1', username: 'alice' },
      };

      bus.publish('message.created', payload);

      expect(mockTo).toHaveBeenCalledWith(CHANNEL_ID);
      expect(mockEmit).toHaveBeenCalledWith('message.created', payload);
    });

    it('broadcasts message.updated to the channel room', () => {
      const payload = {
        id: 'msg-1',
        channelId: CHANNEL_ID,
        content: 'Updated',
        editedAt: new Date().toISOString(),
      };

      bus.publish('message.updated', payload);

      expect(mockTo).toHaveBeenCalledWith(CHANNEL_ID);
      expect(mockEmit).toHaveBeenCalledWith('message.updated', payload);
    });

    it('broadcasts message.deleted to the channel room', () => {
      const payload = { id: 'msg-1', channelId: CHANNEL_ID };

      bus.publish('message.deleted', payload);

      expect(mockTo).toHaveBeenCalledWith(CHANNEL_ID);
      expect(mockEmit).toHaveBeenCalledWith('message.deleted', payload);
    });
  });

  // ── JWT auth middleware ─────────────────────────────────────────────────────

  describe('JWT auth middleware', () => {
    it('calls next() without error for a valid token', () => {
      const token = makeValidToken();
      const socket = { handshake: { auth: { token } }, data: {} as Record<string, unknown> };
      const next = vi.fn();

      getAuthMiddleware()(socket, next);

      expect(next).toHaveBeenCalledWith();
      expect(next).toHaveBeenCalledTimes(1);
      expect(socket.data.user).toMatchObject({
        id: 'user-id-1',
        email: 'alice@test.com',
        username: 'alice',
        role: 'user',
      });
    });

    it('calls next(Error) when token is missing', () => {
      const socket = { handshake: { auth: {} }, data: {} };
      const next = vi.fn();

      getAuthMiddleware()(socket, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
      const err = next.mock.calls[0][0] as Error;
      expect(err.message).toBe('UNAUTHORIZED');
    });

    it('calls next(Error) when token is invalid', () => {
      const socket = { handshake: { auth: { token: 'bad.token.here' } }, data: {} };
      const next = vi.fn();

      getAuthMiddleware()(socket, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });

    it('calls next(Error) when token is expired', () => {
      const expired = jwt.sign({ sub: 'u1', email: 'x@x.com', username: 'x' }, SECRET, {
        expiresIn: -1,
      });
      const socket = { handshake: { auth: { token: expired } }, data: {} };
      const next = vi.fn();

      getAuthMiddleware()(socket, next);

      expect(next).toHaveBeenCalledWith(expect.any(Error));
    });
  });

  // ── channel room handlers ───────────────────────────────────────────────────

  describe('connection handler', () => {
    function makeSocket() {
      const handlers: Record<string, (arg: string) => void> = {};
      return {
        on: vi.fn((event: string, handler: (arg: string) => void) => {
          handlers[event] = handler;
        }),
        join: vi.fn(),
        leave: vi.fn(),
        data: {},
        _trigger: (event: string, arg: string) => handlers[event]?.(arg),
      };
    }

    it('joins the channel room on channel.join', () => {
      const socket = makeSocket();
      getConnectionHandler()(socket);

      socket._trigger('channel.join', CHANNEL_ID);

      expect(socket.join).toHaveBeenCalledWith(CHANNEL_ID);
    });

    it('leaves the channel room on channel.leave', () => {
      const socket = makeSocket();
      getConnectionHandler()(socket);

      socket._trigger('channel.leave', CHANNEL_ID);

      expect(socket.leave).toHaveBeenCalledWith(CHANNEL_ID);
    });
  });
});
