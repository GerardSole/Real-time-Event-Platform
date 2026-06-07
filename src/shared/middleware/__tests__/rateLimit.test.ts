import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';

// ── mocks (hoisted) ───────────────────────────────────────────────────────────

vi.mock('../../../config/env', () => ({
  env: {
    NODE_ENV: 'test',
    JWT_SECRET: 'test-secret-at-least-16-chars',
    RATE_LIMIT_API: 5,
    RATE_LIMIT_API_WINDOW_MS: 60_000,
    RATE_LIMIT_MESSAGING: 3,
    RATE_LIMIT_MESSAGING_WINDOW_MS: 60_000,
  },
}));

const { mockIncr, mockExpire } = vi.hoisted(() => ({
  mockIncr: vi.fn<[string], Promise<number>>(),
  mockExpire: vi.fn<[string, number], Promise<number>>(),
}));

vi.mock('../../../config/redis', () => ({
  redis: { incr: mockIncr, expire: mockExpire },
  redisSub: {},
}));

// ── imports after mocks ───────────────────────────────────────────────────────

import { apiRateLimit, messagingRateLimit } from '../rateLimit';

// ── helpers ───────────────────────────────────────────────────────────────────

function makeReply() {
  const r = { header: vi.fn(), status: vi.fn(), send: vi.fn() };
  r.header.mockReturnValue(r);
  r.status.mockReturnValue(r);
  return r as unknown as FastifyReply;
}

function makeReq(user?: { id: string; role: string }): FastifyRequest {
  return {
    user,
    ip: '127.0.0.1',
    log: { warn: vi.fn(), error: vi.fn() },
  } as unknown as FastifyRequest;
}

// ── tests ──────────────────────────────────────────────────────────────────────

describe('apiRateLimit middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExpire.mockResolvedValue(1);
  });

  it('passes request through when under the limit', async () => {
    mockIncr.mockResolvedValue(3); // limit is 5

    const req = makeReq({ id: 'u1', role: 'user' });
    const reply = makeReply();

    await apiRateLimit(req, reply);

    expect(reply.status).not.toHaveBeenCalled();
    expect(reply.send).not.toHaveBeenCalled();
  });

  it('sets X-RateLimit-* headers on every request', async () => {
    mockIncr.mockResolvedValue(2);

    const req = makeReq({ id: 'u1', role: 'user' });
    const reply = makeReply();

    await apiRateLimit(req, reply);

    expect(reply.header).toHaveBeenCalledWith('X-RateLimit-Limit', '5');
    expect(reply.header).toHaveBeenCalledWith('X-RateLimit-Remaining', '3');
    expect(reply.header).toHaveBeenCalledWith(
      'X-RateLimit-Reset',
      expect.any(String),
    );
  });

  it('returns 429 when limit is exceeded', async () => {
    mockIncr.mockResolvedValue(6); // 6 > 5

    const req = makeReq({ id: 'u1', role: 'user' });
    const reply = makeReply();

    await apiRateLimit(req, reply);

    expect(reply.status).toHaveBeenCalledWith(429);
    expect(reply.send).toHaveBeenCalledWith(
      expect.objectContaining({ error: 'RATE_LIMIT_EXCEEDED' }),
    );
  });

  it('includes retryAfter in the 429 response body', async () => {
    mockIncr.mockResolvedValue(6);

    const req = makeReq({ id: 'u1', role: 'user' });
    const reply = makeReply();

    await apiRateLimit(req, reply);

    const body = (reply.send as ReturnType<typeof vi.fn>).mock.calls[0][0];
    expect(body).toHaveProperty('retryAfter');
    expect(typeof body.retryAfter).toBe('number');
    expect(body.retryAfter).toBeGreaterThanOrEqual(1);
  });

  it('sets Retry-After header when rate limit is exceeded', async () => {
    mockIncr.mockResolvedValue(6);

    const req = makeReq({ id: 'u1', role: 'user' });
    const reply = makeReply();

    await apiRateLimit(req, reply);

    expect(reply.header).toHaveBeenCalledWith('Retry-After', expect.any(String));
  });

  it('logs a warning when rate limit is exceeded', async () => {
    mockIncr.mockResolvedValue(6);

    const req = makeReq({ id: 'u1', role: 'user' });
    const reply = makeReply();

    await apiRateLimit(req, reply);

    expect((req.log as any).warn).toHaveBeenCalledOnce();
  });

  it('uses req.user.id as the rate-limit key when authenticated', async () => {
    mockIncr.mockResolvedValue(1);

    const req = makeReq({ id: 'user-abc', role: 'user' });
    const reply = makeReply();

    await apiRateLimit(req, reply);

    const redisKey = mockIncr.mock.calls[0][0];
    expect(redisKey).toContain('user-abc');
  });

  it('falls back to req.ip as the key when unauthenticated', async () => {
    mockIncr.mockResolvedValue(1);

    const req = makeReq(undefined); // no user
    const reply = makeReply();

    await apiRateLimit(req, reply);

    const redisKey = mockIncr.mock.calls[0][0];
    expect(redisKey).toContain('127.0.0.1');
  });

  it('fails open when Redis throws', async () => {
    mockIncr.mockRejectedValue(new Error('Redis connection refused'));

    const req = makeReq({ id: 'u1', role: 'user' });
    const reply = makeReply();

    await expect(apiRateLimit(req, reply)).resolves.toBeUndefined();
    expect(reply.status).not.toHaveBeenCalled();
    expect((req.log as any).error).toHaveBeenCalledOnce();
  });
});

describe('messagingRateLimit middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockExpire.mockResolvedValue(1);
  });

  it('uses a tighter limit (3) than apiRateLimit (5)', async () => {
    mockIncr.mockResolvedValue(4); // 4 > 3 (messaging limit), but 4 <= 5 (api limit)

    const req = makeReq({ id: 'u1', role: 'user' });
    const reply = makeReply();

    await messagingRateLimit(req, reply);

    expect(reply.status).toHaveBeenCalledWith(429);
  });

  it('uses the rl:msg key prefix', async () => {
    mockIncr.mockResolvedValue(1);

    const req = makeReq({ id: 'u1', role: 'user' });
    const reply = makeReply();

    await messagingRateLimit(req, reply);

    const redisKey = mockIncr.mock.calls[0][0];
    expect(redisKey).toMatch(/^rl:msg:/);
  });
});
