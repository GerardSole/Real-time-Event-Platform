import { FastifyPluginAsync } from 'fastify';
import { db } from '../../config/database';
import { redis } from '../../config/redis';
import { authenticate } from '../../shared/middleware/authenticate';
import { apiRateLimit } from '../../shared/middleware/rateLimit';
import { requirePermission } from '../../shared/middleware/requirePermission';
import { Permission } from '../../shared/rbac/roles';
import { AdminController } from './admin.controller';
import { AdminRepository } from './admin.repository';
import { AdminService } from './admin.service';
import {
  adminStatsResponseSchema,
  errorResponseSchema,
  listQuerySchema,
  listUsersQuerySchema,
  pagedAdminChannelsResponseSchema,
  pagedAdminUsersResponseSchema,
} from './admin.schema';
import { ListAdminChannelsQuery, ListAdminUsersQuery } from './admin.types';

export const adminRoutes: FastifyPluginAsync = async (app) => {
  const repo = new AdminRepository(db);
  const service = new AdminService(repo, redis);
  const ctrl = new AdminController(service);

  const auth = { preHandler: [authenticate, apiRateLimit, requirePermission(Permission.VIEW_ADMIN)] };
  const sec = { security: [{ bearerAuth: [] }] };

  app.get('/stats', {
    ...auth,
    schema: {
      tags: ['Admin'],
      summary: 'Platform statistics (ADMIN only)',
      description: 'Returns live counts of users, channels, messages, and active connections.',
      response: {
        200: adminStatsResponseSchema,
        401: errorResponseSchema,
        403: errorResponseSchema,
      },
      ...sec,
    },
    handler: ctrl.stats,
  });

  app.get<{ Querystring: ListAdminUsersQuery }>('/users', {
    ...auth,
    schema: {
      tags: ['Admin'],
      summary: 'List all users (ADMIN only)',
      querystring: listUsersQuerySchema,
      response: {
        200: pagedAdminUsersResponseSchema,
        401: errorResponseSchema,
        403: errorResponseSchema,
      },
      ...sec,
    },
    handler: ctrl.listUsers,
  });

  app.get<{ Querystring: ListAdminChannelsQuery }>('/channels', {
    ...auth,
    schema: {
      tags: ['Admin'],
      summary: 'List all channels (ADMIN only)',
      description: 'Returns all channels (public and private) with member and message counts.',
      querystring: listQuerySchema,
      response: {
        200: pagedAdminChannelsResponseSchema,
        401: errorResponseSchema,
        403: errorResponseSchema,
      },
      ...sec,
    },
    handler: ctrl.listChannels,
  });
};
