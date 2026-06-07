import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { FastifyInstance } from 'fastify';

// ── mocks (hoisted before any imports) ────────────────────────────────────────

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

vi.mock('../../../gateway/event.bus', () => ({
  eventBus: { publish: vi.fn() },
}));

vi.mock('../../../shared/middleware/authenticate', () => ({
  authenticate: vi.fn(async (req: { user?: unknown }) => {
    req.user = { id: 'user-uuid-1', email: 'alice@example.com', username: 'alice', role: 'user' };
  }),
}));

const mockRepo = {
  findChannelAccess: vi.fn(),
  findAllInChannel: vi.fn(),
  create: vi.fn(),
  findByIdWithContext: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
};

vi.mock('../message.repository', () => ({
  MessageRepository: vi.fn(() => mockRepo),
}));

// ── imports ────────────────────────────────────────────────────────────────────

import { buildApp } from '../../../app';

// ── fixtures ───────────────────────────────────────────────────────────────────

const CHANNEL_ID = 'c0000000-0000-4000-8000-000000000001';
const MESSAGE_ID = 'a0000000-0000-4000-8000-000000000001';
const USER_ID = 'user-uuid-1';

const fakeMessage = {
  id: MESSAGE_ID,
  channelId: CHANNEL_ID,
  content: 'Hello world',
  editedAt: null,
  createdAt: new Date().toISOString(),
  author: { id: USER_ID, username: 'alice' },
};

const memberAccess = { channelId: CHANNEL_ID, memberRole: 'member' };
const ownerAccess = { channelId: CHANNEL_ID, memberRole: 'owner' };

const authorContext = {
  id: MESSAGE_ID,
  channelId: CHANNEL_ID,
  authorId: USER_ID,
  authorUsername: 'alice',
  content: 'Hello world',
  editedAt: null,
  createdAt: new Date(),
  viewerRole: 'member',
};

// ── tests ──────────────────────────────────────────────────────────────────────

describe('Message routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });

  afterAll(() => app.close());

  beforeEach(() => { vi.clearAllMocks(); });

  // ── GET /channels/:channelId/messages ──────────────────────────────────────

  describe('GET /api/v1/channels/:channelId/messages', () => {
    const url = `/api/v1/channels/${CHANNEL_ID}/messages`;

    it('returns 404 when channel does not exist', async () => {
      mockRepo.findChannelAccess.mockResolvedValue(null);

      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(404);
    });

    it('returns 403 when user is not a member', async () => {
      mockRepo.findChannelAccess.mockResolvedValue({ channelId: CHANNEL_ID, memberRole: null });

      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ error: 'NOT_MEMBER' });
    });

    it('returns 400 for invalid limit (exceeds max)', async () => {
      const res = await app.inject({ method: 'GET', url: `${url}?limit=9999` });
      expect(res.statusCode).toBe(400);
    });

    it('returns 200 with paginated messages', async () => {
      mockRepo.findChannelAccess.mockResolvedValue(memberAccess);
      mockRepo.findAllInChannel.mockResolvedValue({
        messages: [fakeMessage],
        total: 1,
        limit: 50,
        offset: 0,
      });

      const res = await app.inject({ method: 'GET', url });
      expect(res.statusCode).toBe(200);
      const body = res.json();
      expect(body.messages).toHaveLength(1);
      expect(body.total).toBe(1);
    });

    it('passes limit and offset to the repository', async () => {
      mockRepo.findChannelAccess.mockResolvedValue(memberAccess);
      mockRepo.findAllInChannel.mockResolvedValue({ messages: [], total: 0, limit: 10, offset: 20 });

      await app.inject({ method: 'GET', url: `${url}?limit=10&offset=20` });

      expect(mockRepo.findAllInChannel).toHaveBeenCalledWith(CHANNEL_ID, 10, 20);
    });
  });

  // ── POST /channels/:channelId/messages ─────────────────────────────────────

  describe('POST /api/v1/channels/:channelId/messages', () => {
    const url = `/api/v1/channels/${CHANNEL_ID}/messages`;

    it('returns 400 when content is missing', async () => {
      const res = await app.inject({ method: 'POST', url, payload: {} });
      expect(res.statusCode).toBe(400);
    });

    it('returns 400 when content is empty string', async () => {
      const res = await app.inject({ method: 'POST', url, payload: { content: '' } });
      expect(res.statusCode).toBe(400);
    });

    it('returns 404 when channel does not exist', async () => {
      mockRepo.findChannelAccess.mockResolvedValue(null);

      const res = await app.inject({ method: 'POST', url, payload: { content: 'hi' } });
      expect(res.statusCode).toBe(404);
    });

    it('returns 403 when user is not a channel member', async () => {
      mockRepo.findChannelAccess.mockResolvedValue({ channelId: CHANNEL_ID, memberRole: null });

      const res = await app.inject({ method: 'POST', url, payload: { content: 'hi' } });
      expect(res.statusCode).toBe(403);
    });

    it('returns 201 with the created message on success', async () => {
      mockRepo.findChannelAccess.mockResolvedValue(memberAccess);
      mockRepo.create.mockResolvedValue(fakeMessage);

      const res = await app.inject({ method: 'POST', url, payload: { content: 'Hello world' } });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body.content).toBe('Hello world');
      expect(body.author.username).toBe('alice');
    });
  });

  // ── PATCH /messages/:id ────────────────────────────────────────────────────

  describe('PATCH /api/v1/messages/:id', () => {
    const url = `/api/v1/messages/${MESSAGE_ID}`;

    it('returns 400 when content is missing', async () => {
      const res = await app.inject({ method: 'PATCH', url, payload: {} });
      expect(res.statusCode).toBe(400);
    });

    it('returns 404 when message does not exist', async () => {
      mockRepo.findByIdWithContext.mockResolvedValue(null);

      const res = await app.inject({ method: 'PATCH', url, payload: { content: 'updated' } });
      expect(res.statusCode).toBe(404);
    });

    it('returns 403 when editor is not the author', async () => {
      mockRepo.findByIdWithContext.mockResolvedValue({
        ...authorContext,
        authorId: 'someone-else-entirely',
      });

      const res = await app.inject({ method: 'PATCH', url, payload: { content: 'updated' } });
      expect(res.statusCode).toBe(403);
      expect(res.json()).toMatchObject({ error: 'FORBIDDEN' });
    });

    it('returns 200 with updated message when author edits', async () => {
      mockRepo.findByIdWithContext.mockResolvedValue({ ...authorContext, authorId: USER_ID });
      mockRepo.update.mockResolvedValue({ ...fakeMessage, content: 'updated', editedAt: new Date() });

      const res = await app.inject({ method: 'PATCH', url, payload: { content: 'updated' } });

      expect(res.statusCode).toBe(200);
      expect(res.json().content).toBe('updated');
    });
  });

  // ── DELETE /messages/:id ───────────────────────────────────────────────────

  describe('DELETE /api/v1/messages/:id', () => {
    const url = `/api/v1/messages/${MESSAGE_ID}`;

    it('returns 404 when message does not exist', async () => {
      mockRepo.findByIdWithContext.mockResolvedValue(null);

      const res = await app.inject({ method: 'DELETE', url });
      expect(res.statusCode).toBe(404);
    });

    it('returns 403 when user is not author or moderator', async () => {
      mockRepo.findByIdWithContext.mockResolvedValue({
        ...authorContext,
        authorId: 'different-user-id',
        viewerRole: 'member',
      });

      const res = await app.inject({ method: 'DELETE', url });
      expect(res.statusCode).toBe(403);
    });

    it('returns 204 when author deletes their own message', async () => {
      mockRepo.findByIdWithContext.mockResolvedValue({ ...authorContext, authorId: USER_ID });
      mockRepo.delete.mockResolvedValue(undefined);

      const res = await app.inject({ method: 'DELETE', url });
      expect(res.statusCode).toBe(204);
    });

    it('returns 204 when channel owner deletes any message', async () => {
      mockRepo.findByIdWithContext.mockResolvedValue({
        ...authorContext,
        authorId: 'someone-else',
        viewerRole: 'owner',
      });
      mockRepo.delete.mockResolvedValue(undefined);

      const res = await app.inject({ method: 'DELETE', url });
      expect(res.statusCode).toBe(204);
    });
  });
});
