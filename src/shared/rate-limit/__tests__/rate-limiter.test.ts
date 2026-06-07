import { describe, it, expect, vi, beforeEach } from 'vitest';
import { RateLimiter } from '../rate-limiter';
import type { RateLimitOptions } from '../rate-limiter';

const mockRedis = {
  incr: vi.fn<[string], Promise<number>>(),
  expire: vi.fn<[string, number], Promise<number>>(),
};

const opts: RateLimitOptions = { limit: 5, windowMs: 60_000, keyPrefix: 'rl:test' };

describe('RateLimiter', () => {
  let limiter: RateLimiter;

  beforeEach(() => {
    vi.clearAllMocks();
    limiter = new RateLimiter(mockRedis as any);
  });

  // ── allowed / denied ──────────────────────────────────────────────────────────

  it('allows request when count is below the limit', async () => {
    mockRedis.incr.mockResolvedValue(3);

    const result = await limiter.check('user-1', opts);

    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(2);
    expect(result.limit).toBe(5);
  });

  it('allows request when count exactly equals the limit', async () => {
    mockRedis.incr.mockResolvedValue(5);

    const result = await limiter.check('user-1', opts);

    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(0);
  });

  it('denies request when count exceeds the limit', async () => {
    mockRedis.incr.mockResolvedValue(6);

    const result = await limiter.check('user-1', opts);

    expect(result.allowed).toBe(false);
    expect(result.remaining).toBe(0);
  });

  // ── TTL management ────────────────────────────────────────────────────────────

  it('sets TTL on the first request in a window (count === 1)', async () => {
    mockRedis.incr.mockResolvedValue(1);
    mockRedis.expire.mockResolvedValue(1);

    await limiter.check('user-1', opts);

    expect(mockRedis.expire).toHaveBeenCalledOnce();
    const [, ttl] = mockRedis.expire.mock.calls[0];
    expect(ttl).toBe(61); // windowSeconds(60) + 1
  });

  it('does not set TTL on subsequent requests in the same window', async () => {
    mockRedis.incr.mockResolvedValue(3);

    await limiter.check('user-1', opts);

    expect(mockRedis.expire).not.toHaveBeenCalled();
  });

  // ── Redis key format ──────────────────────────────────────────────────────────

  it('uses correct key format: {prefix}:{key}:{window}', async () => {
    mockRedis.incr.mockResolvedValue(1);
    mockRedis.expire.mockResolvedValue(1);

    await limiter.check('user-abc', opts);

    const redisKey = mockRedis.incr.mock.calls[0][0];
    expect(redisKey).toMatch(/^rl:test:user-abc:\d+$/);
  });

  it('uses the same window bucket for requests within the same interval', async () => {
    mockRedis.incr.mockResolvedValue(1);
    mockRedis.expire.mockResolvedValue(1);

    await limiter.check('user-1', opts);
    await limiter.check('user-1', opts);

    const key1 = mockRedis.incr.mock.calls[0][0];
    const key2 = mockRedis.incr.mock.calls[1][0];
    expect(key1).toBe(key2);
  });

  // ── resetAt ───────────────────────────────────────────────────────────────────

  it('returns a resetAt in the future (within one window)', async () => {
    mockRedis.incr.mockResolvedValue(1);
    mockRedis.expire.mockResolvedValue(1);

    const before = Math.floor(Date.now() / 1000);
    const result = await limiter.check('user-1', opts);

    expect(result.resetAt).toBeGreaterThan(before);
    expect(result.resetAt).toBeLessThanOrEqual(before + 60 + 1);
  });

  // ── different keys ────────────────────────────────────────────────────────────

  it('uses separate buckets for different keys', async () => {
    mockRedis.incr.mockResolvedValue(1);
    mockRedis.expire.mockResolvedValue(1);

    await limiter.check('user-A', opts);
    await limiter.check('user-B', opts);

    const keyA = mockRedis.incr.mock.calls[0][0];
    const keyB = mockRedis.incr.mock.calls[1][0];
    expect(keyA).not.toBe(keyB);
    expect(keyA).toContain('user-A');
    expect(keyB).toContain('user-B');
  });
});
