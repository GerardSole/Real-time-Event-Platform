import { randomUUID } from 'crypto';
import Fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { env } from './config/env';
import { AppError } from './shared/errors/AppError';
import { healthRoutes } from './modules/health/health.routes';
import { authRoutes } from './modules/auth';
import { channelRoutes } from './modules/channels';
import { messageRoutes } from './modules/messages';
import { auditRoutes } from './modules/audit';
import { adminRoutes } from './modules/admin';
import { metricsRoutes } from './modules/metrics';
import { httpRequestsTotal, httpRequestDuration } from './config/metrics';
import './shared/types'; // apply FastifyRequest.user augmentation

export function buildApp(): FastifyInstance {
  const app = Fastify({
    genReqId: () => randomUUID(),
    logger: {
      level: env.NODE_ENV === 'test' ? 'silent' : 'info',
      ...(env.NODE_ENV === 'development' && {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true, translateTime: 'HH:MM:ss' },
        },
      }),
    },
  });

  app.register(helmet);
  app.register(cors, { origin: env.NODE_ENV !== 'production' });

  app.addHook('onResponse', (req, reply, done) => {
    const route = (req.routeOptions as { url?: string })?.url ?? 'unmatched';
    const labels = {
      method: req.method,
      route,
      status_code: String(reply.statusCode),
    };
    httpRequestsTotal.inc(labels);
    httpRequestDuration.observe(labels, reply.elapsedTime / 1000);
    done();
  });

  app.register(swagger, {
    openapi: {
      openapi: '3.0.0',
      info: {
        title: 'RTEP API',
        description: 'Real-Time Event Platform',
        version: '0.1.0',
      },
      tags: [
        { name: 'Health', description: 'Health check' },
        { name: 'Auth', description: 'Authentication' },
        { name: 'Channels', description: 'Channel management' },
        { name: 'Messages', description: 'Messaging' },
        { name: 'Audit', description: 'Audit log (admin only)' },
        { name: 'Admin', description: 'Admin dashboard (admin only)' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
    },
  });

  app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: { docExpansion: 'list' },
  });

  app.setErrorHandler((error, _req, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({ error: error.code, message: error.message });
    }
    if (error.validation) {
      return reply.status(400).send({ error: 'VALIDATION_ERROR', message: error.message });
    }
    app.log.error(error);
    return reply.status(500).send({ error: 'INTERNAL_ERROR', message: 'Internal server error' });
  });

  app.register(metricsRoutes);
  app.register(healthRoutes, { prefix: '/api/v1' });
  app.register(authRoutes, { prefix: '/api/v1/auth' });
  app.register(channelRoutes, { prefix: '/api/v1/channels' });
  app.register(messageRoutes, { prefix: '/api/v1' });
  app.register(auditRoutes, { prefix: '/api/v1/admin' });
  app.register(adminRoutes, { prefix: '/api/v1/admin' });

  return app;
}
