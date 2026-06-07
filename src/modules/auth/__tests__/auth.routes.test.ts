import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from 'vitest';
import { FastifyInstance } from 'fastify';

// --- module mocks (hoisted before any imports) ---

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

const mockRepo = {
  findByEmail: vi.fn(),
  findByUsername: vi.fn(),
  createUser: vi.fn(),
  saveRefreshToken: vi.fn(),
  findRefreshToken: vi.fn(),
  deleteRefreshToken: vi.fn(),
  findById: vi.fn(),
  deleteUserRefreshTokens: vi.fn(),
};

vi.mock('../auth.repository', () => ({
  AuthRepository: vi.fn(() => mockRepo),
}));

// --- imports after mocks ---

import { buildApp } from '../../../app';

// ---

const fakeUser = {
  id: 'user-uuid-1',
  email: 'alice@example.com',
  username: 'alice',
  password_hash: '',
  role: 'user',
  created_at: new Date(),
  updated_at: new Date(),
};

describe('Auth routes', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = buildApp();
    await app.ready();
  });

  afterAll(() => app.close());

  beforeEach(() => {
    vi.clearAllMocks();
  });

  // ── POST /api/v1/auth/register ─────────────────────────────────────────────

  describe('POST /api/v1/auth/register', () => {
    it('returns 400 when body is missing required fields', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { email: 'bad' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 400 for invalid email format', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { email: 'not-an-email', username: 'alice', password: 'Password1!' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 400 when username is too short', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { email: 'a@b.com', username: 'ab', password: 'Password1!' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 201 with token pair on success', async () => {
      mockRepo.findByEmail.mockResolvedValue(null);
      mockRepo.findByUsername.mockResolvedValue(null);
      mockRepo.createUser.mockResolvedValue(fakeUser);
      mockRepo.saveRefreshToken.mockResolvedValue(undefined);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { email: 'alice@example.com', username: 'alice', password: 'Password1!' },
      });

      expect(res.statusCode).toBe(201);
      const body = res.json();
      expect(body).toHaveProperty('accessToken');
      expect(body).toHaveProperty('refreshToken');
    });

    it('returns 409 when email is already taken', async () => {
      mockRepo.findByEmail.mockResolvedValue(fakeUser);
      mockRepo.findByUsername.mockResolvedValue(null);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/register',
        payload: { email: 'alice@example.com', username: 'alice', password: 'Password1!' },
      });

      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ error: 'EMAIL_TAKEN' });
    });
  });

  // ── POST /api/v1/auth/login ────────────────────────────────────────────────

  describe('POST /api/v1/auth/login', () => {
    it('returns 400 when body is missing password', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: 'alice@example.com' },
      });
      expect(res.statusCode).toBe(400);
    });

    it('returns 401 when user does not exist', async () => {
      mockRepo.findByEmail.mockResolvedValue(null);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: { email: 'nobody@example.com', password: 'Password1!' },
      });

      expect(res.statusCode).toBe(401);
    });
  });

  // ── GET /api/v1/auth/me ────────────────────────────────────────────────────

  describe('GET /api/v1/auth/me', () => {
    it('returns 401 when Authorization header is missing', async () => {
      const res = await app.inject({ method: 'GET', url: '/api/v1/auth/me' });
      expect(res.statusCode).toBe(401);
    });

    it('returns 401 for a malformed token', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { authorization: 'Bearer garbage.token.here' },
      });
      expect(res.statusCode).toBe(401);
    });
  });

  // ── POST /api/v1/auth/logout ───────────────────────────────────────────────

  describe('POST /api/v1/auth/logout', () => {
    it('returns 204 and calls deleteRefreshToken', async () => {
      mockRepo.deleteRefreshToken.mockResolvedValue(undefined);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
        payload: { refreshToken: 'some-opaque-token' },
      });

      expect(res.statusCode).toBe(204);
      expect(mockRepo.deleteRefreshToken).toHaveBeenCalledOnce();
    });
  });
});
