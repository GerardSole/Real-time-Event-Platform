import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { FastifyInstance } from 'fastify';

// --- mocks (hoisted) ---

vi.mock('../../../config/env', () => ({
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

vi.mock('../../../config/database', () => ({ db: {} }));
vi.mock('../../../config/redis', () => ({
  redis: { ping: vi.fn().mockResolvedValue('PONG'), disconnect: vi.fn() },
  redisSub: { disconnect: vi.fn() },
  checkRedisConnection: vi.fn().mockResolvedValue(undefined),
}));
vi.mock('../../../shared/middleware/rateLimit', () => ({
  apiRateLimit: vi.fn(async () => {}),
  messagingRateLimit: vi.fn(async () => {}),
}));

// Bypass JWT verification — sets a deterministic req.user for every request
vi.mock('../../../shared/middleware/authenticate', () => ({
  authenticate: vi.fn(async (req: { user?: unknown }) => {
    req.user = { id: 'user-uuid-1', email: 'alice@example.com', username: 'alice', role: 'user' };
  }),
}));

const mockRepo = {
  findByIdWithStats: vi.fn(),
  findAllWithStats: vi.fn(),
  createWithOwner: vi.fn(),
  findMember: vi.fn(),
  addMember: vi.fn(),
  removeMember: vi.fn(),
  countOwners: vi.fn(),
  deleteChannel: vi.fn(),
};

vi.mock('../channel.repository', () => ({
  ChannelRepository: vi.fn(() => mockRepo),
}));

// --- imports ---

import { buildApp } from '../../../app';

// ---

const CHANNEL_ID = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';
const USER_ID = 'user-0000-0000-0000-000000000001';

const fakeChannel = {
  id: CHANNEL_ID,
  name: 'general',
  description: null,
  ownerId: USER_ID,
  isPublic: true,
  memberCount: 1,
  isMember: true,
  createdAt: new Date().toISOString(),
};

const fakeChannelRecord = {
  id: CHANNEL_ID,
  name: 'general',
  description: null,
  owner_id: USER_ID,
  is_public: true,
  created_at: new Date(),
  updated_at: new Date(),
};

describe('Channel routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });

  afterAll(() => app.close());

  beforeEach(() => { vi.clearAllMocks(); });

  // ── GET /api/v1/channels ───────────────────────────────────────────────────

  describe('GET /api/v1/channels', () => {
    it('returns 200 with paginated channel list', async () => {
      mockRepo.findAllWithStats.mockResolvedValue({
        channels: [fakeChannel],
        total: 1,
        limit: 20,
        offset: 0,
      });

      const res = await app.inject({ method: 'GET', url: '/api/v1/channels' });

      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.channels).toHaveLength(1);
      expect(body.total).toBe(1);
    });

    it('passes limit and offset from query string', async () => {
      mockRepo.findAllWithStats.mockResolvedValue({ channels: [], total: 0, limit: 5, offset: 10 });

      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/channels?limit=5&offset=10',
      });

      expect(res.statusCode).toBe(200);
      expect(mockRepo.findAllWithStats).toHaveBeenCalledWith('user-uuid-1', 5, 10);
    });

    it('returns 400 for limit exceeding maximum', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/channels?limit=9999',
      });
      expect(res.statusCode).toBe(400);
    });
  });

  // ── POST /api/v1/channels ──────────────────────────────────────────────────

  describe('POST /api/v1/channels', () => {
    it('returns 400 when name is missing', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/channels',
        payload: { description: 'no name' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 400 when name is too short', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/channels',
        payload: { name: 'x' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 201 with created channel', async () => {
      mockRepo.createWithOwner.mockResolvedValue(fakeChannelRecord);
      mockRepo.findByIdWithStats.mockResolvedValue(fakeChannel);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/channels',
        payload: { name: 'general', description: 'The main channel' },
      });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.id).toBe('a1b2c3d4-e5f6-7890-abcd-ef1234567890');
      expect(body.name).toBe('general');
    });
  });

  // ── GET /api/v1/channels/:id ───────────────────────────────────────────────

  describe('GET /api/v1/channels/:id', () => {
    it('returns 404 when channel does not exist', async () => {
      mockRepo.findByIdWithStats.mockResolvedValue(null);

      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/channels/00000000-0000-0000-0000-000000000000',
      });

      expect(res.statusCode).toBe(404);
    });

    it('returns 200 with channel data', async () => {
      mockRepo.findByIdWithStats.mockResolvedValue(fakeChannel);

      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/channels/a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      });

      expect(res.statusCode).toBe(200);
      expect(res.json().name).toBe('general');
    });
  });

  // ── POST /api/v1/channels/:id/join ────────────────────────────────────────

  describe('POST /api/v1/channels/:id/join', () => {
    it('returns 409 when already a member', async () => {
      mockRepo.findByIdWithStats.mockResolvedValue({ ...fakeChannel, isMember: true });
      mockRepo.findMember.mockResolvedValue({ role: 'member' });

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/channels/a1b2c3d4-e5f6-7890-abcd-ef1234567890/join',
      });

      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ error: 'ALREADY_MEMBER' });
    });

    it('returns 204 when joining successfully', async () => {
      mockRepo.findByIdWithStats.mockResolvedValue({ ...fakeChannel, isMember: false });
      mockRepo.findMember.mockResolvedValue(null);
      mockRepo.addMember.mockResolvedValue(undefined);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/channels/a1b2c3d4-e5f6-7890-abcd-ef1234567890/join',
      });

      expect(res.statusCode).toBe(204);
    });
  });

  // ── DELETE /api/v1/channels/:id/members/me ────────────────────────────────

  describe('DELETE /api/v1/channels/:id/members/me', () => {
    it('returns 404 when user is not a member', async () => {
      mockRepo.findMember.mockResolvedValue(null);

      const res = await app.inject({
        method: 'DELETE',
        url: '/api/v1/channels/a1b2c3d4-e5f6-7890-abcd-ef1234567890/members/me',
      });

      expect(res.statusCode).toBe(404);
    });

    it('returns 409 when sole owner tries to leave', async () => {
      mockRepo.findMember.mockResolvedValue({ role: 'owner', channel_id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', user_id: 'user-uuid-1' });
      mockRepo.countOwners.mockResolvedValue(1);

      const res = await app.inject({
        method: 'DELETE',
        url: '/api/v1/channels/a1b2c3d4-e5f6-7890-abcd-ef1234567890/members/me',
      });

      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ error: 'SOLE_OWNER' });
    });

    it('returns 204 on successful leave', async () => {
      mockRepo.findMember.mockResolvedValue({ role: 'member', channel_id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', user_id: 'user-uuid-1' });
      mockRepo.removeMember.mockResolvedValue(undefined);

      const res = await app.inject({
        method: 'DELETE',
        url: '/api/v1/channels/a1b2c3d4-e5f6-7890-abcd-ef1234567890/members/me',
      });

      expect(res.statusCode).toBe(204);
    });
  });

  // ── DELETE /api/v1/channels/:id ───────────────────────────────────────────

  describe('DELETE /api/v1/channels/:id', () => {
    it('returns 403 when user is not the owner', async () => {
      mockRepo.findMember.mockResolvedValue({ role: 'member', channel_id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', user_id: 'user-uuid-1' });

      const res = await app.inject({
        method: 'DELETE',
        url: '/api/v1/channels/a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      });

      expect(res.statusCode).toBe(403);
    });

    it('returns 204 when owner deletes the channel', async () => {
      mockRepo.findMember.mockResolvedValue({ role: 'owner', channel_id: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', user_id: 'user-uuid-1' });
      mockRepo.deleteChannel.mockResolvedValue(undefined);

      const res = await app.inject({
        method: 'DELETE',
        url: '/api/v1/channels/a1b2c3d4-e5f6-7890-abcd-ef1234567890',
      });

      expect(res.statusCode).toBe(204);
    });
  });
});
