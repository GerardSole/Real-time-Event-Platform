import { FastifyPluginAsync } from 'fastify';
import { db } from '../../config/database';
import { redis } from '../../config/redis';

const healthSchema = {
  response: {
    200: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['ok', 'degraded'] },
        timestamp: { type: 'string' },
        uptime: { type: 'number' },
        services: {
          type: 'object',
          properties: {
            database: { type: 'string' },
            redis: { type: 'string' },
          },
        },
      },
    },
  },
  tags: ['Health'],
  summary: 'Health check',
};

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/health', { schema: healthSchema }, async (_req, reply) => {
    const services: Record<string, string> = { database: 'ok', redis: 'ok' };

    try {
      const client = await db.connect();
      await client.query('SELECT 1');
      client.release();
    } catch {
      services.database = 'error';
    }

    try {
      await redis.ping();
    } catch {
      services.redis = 'error';
    }

    const allOk = Object.values(services).every((s) => s === 'ok');

    return reply.send({
      status: allOk ? 'ok' : 'degraded',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      services,
    });
  });
};
