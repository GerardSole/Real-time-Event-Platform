import type Redis from 'ioredis';

export interface RateLimitOptions {
  limit: number;
  windowMs: number;
  keyPrefix: string;
}

export interface RateLimitResult {
  allowed: boolean;
  limit: number;
  remaining: number;
  /** Unix timestamp (seconds) when the current window resets */
  resetAt: number;
}

export class RateLimiter {
  constructor(private readonly redis: Redis) {}

  async check(key: string, options: RateLimitOptions): Promise<RateLimitResult> {
    const { limit, windowMs, keyPrefix } = options;
    const windowSeconds = Math.ceil(windowMs / 1000);
    const window = Math.floor(Date.now() / windowMs);
    const redisKey = `${keyPrefix}:${key}:${window}`;
    const resetAt = Math.ceil(((window + 1) * windowMs) / 1000);

    const count = await this.redis.incr(redisKey);
    if (count === 1) {
      // First request in this window — set TTL so the key is cleaned up automatically.
      // +1 second buffer to avoid edge-case expiry races.
      await this.redis.expire(redisKey, windowSeconds + 1);
    }

    return {
      allowed: count <= limit,
      limit,
      remaining: Math.max(0, limit - count),
      resetAt,
    };
  }
}
