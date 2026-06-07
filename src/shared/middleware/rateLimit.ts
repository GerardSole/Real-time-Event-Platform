import { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../../config/env';
import { redis } from '../../config/redis';
import { RateLimiter, RateLimitOptions } from '../rate-limit/rate-limiter';

const limiter = new RateLimiter(redis);

function makeHandler(options: RateLimitOptions) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const key = req.user?.id ?? req.ip;

    let result: Awaited<ReturnType<typeof limiter.check>>;
    try {
      result = await limiter.check(key, options);
    } catch (err) {
      // Fail open: if Redis is unavailable, allow the request through.
      req.log.error({ err }, 'Rate limiter unavailable, allowing request');
      return;
    }

    reply.header('X-RateLimit-Limit', String(result.limit));
    reply.header('X-RateLimit-Remaining', String(result.remaining));
    reply.header('X-RateLimit-Reset', String(result.resetAt));

    if (!result.allowed) {
      const retryAfter = Math.max(1, result.resetAt - Math.floor(Date.now() / 1000));
      req.log.warn(
        { userId: req.user?.id, ip: req.ip, keyPrefix: options.keyPrefix },
        'Rate limit exceeded',
      );
      reply.header('Retry-After', String(retryAfter));
      return reply.status(429).send({
        error: 'RATE_LIMIT_EXCEEDED',
        message: `Too many requests. Retry after ${retryAfter} seconds.`,
        retryAfter,
      });
    }
  };
}

export const apiRateLimit = makeHandler({
  limit: env.RATE_LIMIT_API,
  windowMs: env.RATE_LIMIT_API_WINDOW_MS,
  keyPrefix: 'rl:api',
});

export const messagingRateLimit = makeHandler({
  limit: env.RATE_LIMIT_MESSAGING,
  windowMs: env.RATE_LIMIT_MESSAGING_WINDOW_MS,
  keyPrefix: 'rl:msg',
});
