import { FastifyPluginAsync } from 'fastify';
import { registry } from '../../config/metrics';

export const metricsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/metrics', {
    schema: {
      hide: true, // exclude from OpenAPI — Prometheus scrapes this, not humans
    },
    handler: async (_req, reply) => {
      const output = await registry.metrics();
      return reply.header('Content-Type', registry.contentType).send(output);
    },
  });
};
