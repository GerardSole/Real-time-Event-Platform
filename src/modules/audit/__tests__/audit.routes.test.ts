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
    RATE_LIMIT_API: 100,
    RATE_LIMIT_API_WINDOW_MS: 60_000,
    RATE_LIMIT_MESSAGING: 30,
    RATE_LIMIT_MESSAGING_WINDOW_MS: 60_000,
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

const mockRepo = {
  create: vi.fn(),
  findAll: vi.fn(),
};

vi.mock('../audit.repository', () => ({
  AuditLogRepository: vi.fn(() => mockRepo),
}));

// --- imports ---

import { buildApp } from '../../../app';
import { AuditEventType } from '../audit.types';

// ---

const fakeLog = {
  id: 'log-uuid-1',
  eventType: AuditEventType.CHANNEL_CREATED,
  actorId: 'user-uuid-1',
  actorUsername: 'alice',
  channelId: 'chan-uuid-1',
  messageId: null,
  metadata: { channelName: 'general' },
  createdAt: new Date().toISOString(),
};

describe('GET /api/v1/admin/audit-logs', () => {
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
  });

  it('returns 403 when authenticated as a non-admin user', async () => {
    mockUserRole = 'user';

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit-logs',
    });

    expect(res.statusCode).toBe(403);
    const body = res.json();
    expect(body).toMatchObject({ error: 'FORBIDDEN' });
  });

  it('returns 403 when authenticated as moderator', async () => {
    mockUserRole = 'moderator';

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit-logs',
    });

    expect(res.statusCode).toBe(403);
  });

  it('returns 200 with paginated logs when authenticated as admin', async () => {
    mockUserRole = 'admin';
    mockRepo.findAll.mockResolvedValue({
      logs: [fakeLog],
      total: 1,
      limit: 20,
      offset: 0,
    });

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit-logs',
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body).toMatchObject({ total: 1, limit: 20, offset: 0 });
    expect(body.logs).toHaveLength(1);
    expect(body.logs[0]).toMatchObject({
      eventType: AuditEventType.CHANNEL_CREATED,
      actorUsername: 'alice',
    });
  });

  it('forwards eventType query param to repo.findAll', async () => {
    mockUserRole = 'admin';
    mockRepo.findAll.mockResolvedValue({ logs: [], total: 0, limit: 20, offset: 0 });

    await app.inject({
      method: 'GET',
      url: `/api/v1/admin/audit-logs?eventType=${AuditEventType.MESSAGE_DELETED}`,
    });

    expect(mockRepo.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: AuditEventType.MESSAGE_DELETED }),
    );
  });

  it('forwards channelId and actorId query params', async () => {
    mockUserRole = 'admin';
    mockRepo.findAll.mockResolvedValue({ logs: [], total: 0, limit: 20, offset: 0 });

    const channelId = 'c1234567-0000-0000-0000-000000000001';
    const actorId = 'a1234567-0000-0000-0000-000000000001';

    await app.inject({
      method: 'GET',
      url: `/api/v1/admin/audit-logs?channelId=${channelId}&actorId=${actorId}`,
    });

    expect(mockRepo.findAll).toHaveBeenCalledWith(
      expect.objectContaining({ channelId, actorId }),
    );
  });

  it('returns empty list when no logs match', async () => {
    mockUserRole = 'admin';
    mockRepo.findAll.mockResolvedValue({ logs: [], total: 0, limit: 20, offset: 0 });

    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/audit-logs',
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.logs).toEqual([]);
    expect(body.total).toBe(0);
  });
});
