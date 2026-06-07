import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { FastifyInstance } from 'fastify';

// ── hoisted mocks ─────────────────────────────────────────────────────────────

const { mockRedis } = vi.hoisted(() => ({
  mockRedis: {
    scard: vi.fn(),
    sadd: vi.fn(),
    srem: vi.fn(),
    ping: vi.fn().mockResolvedValue('PONG'),
    disconnect: vi.fn(),
  },
}));

vi.mock('../../../config/env', () => ({
  env: {
    NODE_ENV: 'test',
    JWT_SECRET: 'test-secret-at-least-16-chars',
    PORT: 3000,
    HOST: '0.0.0.0',
    DATABASE_URL: 'postgresql://test:test@localhost/test',
    REDIS_URL: 'redis://localhost:6379',
    JWT_EXPIRES_IN: '7d',
    RATE_LIMIT_API: 100,
    RATE_LIMIT_API_WINDOW_MS: 60_000,
    RATE_LIMIT_MESSAGING: 30,
    RATE_LIMIT_MESSAGING_WINDOW_MS: 60_000,
  },
}));

vi.mock('../../../config/database', () => ({ db: {} }));

vi.mock('../../../config/redis', () => ({
  redis: mockRedis,
  redisSub: { disconnect: vi.fn() },
  checkRedisConnection: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../../../shared/middleware/rateLimit', () => ({
  apiRateLimit: vi.fn(async () => {}),
  messagingRateLimit: vi.fn(async () => {}),
}));

vi.mock('../../../gateway/connection.store', () => ({
  connectionStore: { get: vi.fn().mockReturnValue(3), increment: vi.fn(), decrement: vi.fn(), reset: vi.fn() },
}));

let mockUserRole = 'user';
vi.mock('../../../shared/middleware/authenticate', () => ({
  authenticate: vi.fn(async (req: { user?: unknown }) => {
    req.user = {
      id: 'user-uuid-1',
      email: 'alice@example.com',
      username: 'alice',
      role: mockUserRole,
    };
  }),
}));

const mockAdminRepo = {
  countUsers: vi.fn(),
  countChannels: vi.fn(),
  countMessages: vi.fn(),
  listUsers: vi.fn(),
  listChannels: vi.fn(),
};

vi.mock('../admin.repository', () => ({
  AdminRepository: vi.fn(() => mockAdminRepo),
}));

// ── imports ───────────────────────────────────────────────────────────────────

import { buildApp } from '../../../app';

// ── fixtures ──────────────────────────────────────────────────────────────────

const fakeUser = {
  id: 'user-uuid-1',
  email: 'alice@example.com',
  username: 'alice',
  role: 'user',
  createdAt: new Date().toISOString(),
};

const fakeChannel = {
  id: 'chan-uuid-1',
  name: 'general',
  description: null,
  ownerId: 'user-uuid-1',
  isPublic: true,
  memberCount: 5,
  messageCount: 100,
  createdAt: new Date().toISOString(),
};

// ── helpers ───────────────────────────────────────────────────────────────────

function asAdmin() { mockUserRole = 'admin'; }
function asUser() { mockUserRole = 'user'; }
function asModerator() { mockUserRole = 'moderator'; }

// ── test suite ────────────────────────────────────────────────────────────────

describe('Admin Dashboard routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUserRole = 'user';
    mockRedis.scard.mockResolvedValue(5);
  });

  // ── GET /api/v1/admin/stats ─────────────────────────────────────────────────

  describe('GET /api/v1/admin/stats', () => {
    it('returns 403 for user role', async () => {
      asUser();
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/stats' });
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ error: 'FORBIDDEN' });
    });

    it('returns 403 for moderator role', async () => {
      asModerator();
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/stats' });
      expect(res.statusCode).toBe(403);
    });

    it('returns 200 with stats for admin', async () => {
      asAdmin();
      mockAdminRepo.countUsers.mockResolvedValue(42);
      mockAdminRepo.countChannels.mockResolvedValue(10);
      mockAdminRepo.countMessages.mockResolvedValue(500);
      mockRedis.scard.mockResolvedValue(5);

      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/stats' });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body).toMatchObject({
        totalUsers: 42,
        onlineUsers: 5,
        totalChannels: 10,
        totalMessages: 500,
        activeWsConnections: 3,
      });
    });

    it('returns onlineUsers: 0 when Redis fails', async () => {
      asAdmin();
      mockAdminRepo.countUsers.mockResolvedValue(1);
      mockAdminRepo.countChannels.mockResolvedValue(1);
      mockAdminRepo.countMessages.mockResolvedValue(1);
      mockRedis.scard.mockRejectedValue(new Error('Redis down'));

      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/stats' });

      expect(res.statusCode).toBe(200);
      expect(res.json().onlineUsers).toBe(0);
    });
  });

  // ── GET /api/v1/admin/users ─────────────────────────────────────────────────

  describe('GET /api/v1/admin/users', () => {
    it('returns 403 for user role', async () => {
      asUser();
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/users' });
      expect(res.statusCode).toBe(403);
    });

    it('returns 403 for moderator role', async () => {
      asModerator();
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/users' });
      expect(res.statusCode).toBe(403);
    });

    it('returns 200 with paginated users for admin', async () => {
      asAdmin();
      mockAdminRepo.listUsers.mockResolvedValue({
        users: [fakeUser],
        total: 1,
        limit: 20,
        offset: 0,
      });

      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/users' });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body).toMatchObject({ total: 1, limit: 20, offset: 0 });
      expect(body.users).toHaveLength(1);
      expect(body.users[0]).toMatchObject({ username: 'alice', role: 'user' });
    });

    it('forwards role filter to repo', async () => {
      asAdmin();
      mockAdminRepo.listUsers.mockResolvedValue({ users: [], total: 0, limit: 20, offset: 0 });

      await app.inject({ method: 'GET', url: '/api/v1/admin/users?role=admin' });

      expect(mockAdminRepo.listUsers).toHaveBeenCalledWith(
        expect.objectContaining({ role: 'admin' }),
      );
    });

    it('forwards limit and offset query params', async () => {
      asAdmin();
      mockAdminRepo.listUsers.mockResolvedValue({ users: [], total: 0, limit: 5, offset: 10 });

      await app.inject({ method: 'GET', url: '/api/v1/admin/users?limit=5&offset=10' });

      expect(mockAdminRepo.listUsers).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 5, offset: 10 }),
      );
    });

    it('returns 400 for invalid role value', async () => {
      asAdmin();
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/users?role=superuser' });
      expect(res.statusCode).toBe(400);
    });
  });

  // ── GET /api/v1/admin/channels ──────────────────────────────────────────────

  describe('GET /api/v1/admin/channels', () => {
    it('returns 403 for user role', async () => {
      asUser();
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/channels' });
      expect(res.statusCode).toBe(403);
    });

    it('returns 403 for moderator role', async () => {
      asModerator();
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/channels' });
      expect(res.statusCode).toBe(403);
    });

    it('returns 200 with paginated channels for admin', async () => {
      asAdmin();
      mockAdminRepo.listChannels.mockResolvedValue({
        channels: [fakeChannel],
        total: 1,
        limit: 20,
        offset: 0,
      });

      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/channels' });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body).toMatchObject({ total: 1, limit: 20, offset: 0 });
      expect(body.channels).toHaveLength(1);
      expect(body.channels[0]).toMatchObject({
        name: 'general',
        memberCount: 5,
        messageCount: 100,
      });
    });

    it('includes private channels (not filtered by membership)', async () => {
      asAdmin();
      const privateChannel = { ...fakeChannel, id: 'chan-uuid-2', name: 'secret', isPublic: false };
      mockAdminRepo.listChannels.mockResolvedValue({
        channels: [fakeChannel, privateChannel],
        total: 2,
        limit: 20,
        offset: 0,
      });

      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/channels' });

      expect(res.statusCode).toBe(200);
      expect(res.json().channels).toHaveLength(2);
    });

    it('forwards limit and offset query params', async () => {
      asAdmin();
      mockAdminRepo.listChannels.mockResolvedValue({ channels: [], total: 0, limit: 5, offset: 10 });

      await app.inject({ method: 'GET', url: '/api/v1/admin/channels?limit=5&offset=10' });

      expect(mockAdminRepo.listChannels).toHaveBeenCalledWith(
        expect.objectContaining({ limit: 5, offset: 10 }),
      );
    });

    it('returns 400 for limit exceeding maximum', async () => {
      asAdmin();
      const res = await app.inject({ method: 'GET', url: '/api/v1/admin/channels?limit=999' });
      expect(res.statusCode).toBe(400);
    });
  });
});
