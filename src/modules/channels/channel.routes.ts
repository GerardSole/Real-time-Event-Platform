import { FastifyPluginAsync } from 'fastify';
import { db } from '../../config/database';
import { AuditLogRepository } from '../audit/audit.repository';
import { AuditLogService } from '../audit/audit.service';
import { authenticate } from '../../shared/middleware/authenticate';
import { apiRateLimit } from '../../shared/middleware/rateLimit';
import { requirePermission } from '../../shared/middleware/requirePermission';
import { Permission } from '../../shared/rbac/roles';
import { ChannelController } from './channel.controller';
import { ChannelRepository } from './channel.repository';
import { ChannelService } from './channel.service';
import {
  channelParamsSchema,
  channelResponseSchema,
  createChannelBodySchema,
  errorResponseSchema,
  listChannelsQuerySchema,
  pagedChannelsResponseSchema,
} from './channel.schema';
import { CreateChannelInput, ListChannelsQuery } from './channel.types';

export const channelRoutes: FastifyPluginAsync = async (app) => {
  const auditRepo = new AuditLogRepository(db);
  const auditService = new AuditLogService(auditRepo);
  const repo = new ChannelRepository(db);
  const service = new ChannelService(repo, auditService);
  const ctrl = new ChannelController(service);

  const auth = { preHandler: [authenticate, apiRateLimit] };
  const sec = { security: [{ bearerAuth: [] }] };

  app.get<{ Querystring: ListChannelsQuery }>('/', {
    ...auth,
    schema: {
      tags: ['Channels'],
      summary: 'List all accessible channels',
      querystring: listChannelsQuerySchema,
      response: { 200: pagedChannelsResponseSchema, 401: errorResponseSchema },
      ...sec,
    },
    handler: ctrl.list,
  });

  app.post<{ Body: CreateChannelInput }>('/', {
    ...auth,
    schema: {
      tags: ['Channels'],
      summary: 'Create a new channel',
      body: createChannelBodySchema,
      response: { 201: channelResponseSchema, 400: errorResponseSchema },
      ...sec,
    },
    handler: ctrl.create,
  });

  app.get<{ Params: { id: string } }>('/:id', {
    ...auth,
    schema: {
      tags: ['Channels'],
      summary: 'Get channel by ID',
      params: channelParamsSchema,
      response: { 200: channelResponseSchema, 404: errorResponseSchema },
      ...sec,
    },
    handler: ctrl.getOne,
  });

  app.post<{ Params: { id: string } }>('/:id/join', {
    preHandler: [authenticate, apiRateLimit, requirePermission(Permission.JOIN_CHANNEL)],
    schema: {
      tags: ['Channels'],
      summary: 'Join a public channel',
      description: 'Requires `join:channel` permission (USER+)',
      params: channelParamsSchema,
      response: {
        204: { type: 'null' },
        403: errorResponseSchema,
        404: errorResponseSchema,
        409: errorResponseSchema,
      },
      ...sec,
    },
    handler: ctrl.join,
  });

  app.delete<{ Params: { id: string } }>('/:id/members/me', {
    ...auth,
    schema: {
      tags: ['Channels'],
      summary: 'Leave a channel',
      params: channelParamsSchema,
      response: { 204: { type: 'null' }, 404: errorResponseSchema, 409: errorResponseSchema },
      ...sec,
    },
    handler: ctrl.leave,
  });

  app.delete<{ Params: { id: string } }>('/:id', {
    ...auth,
    schema: {
      tags: ['Channels'],
      summary: 'Delete a channel (owner, or MODERATOR/ADMIN via platform role)',
      params: channelParamsSchema,
      response: { 204: { type: 'null' }, 403: errorResponseSchema, 404: errorResponseSchema },
      ...sec,
    },
    handler: ctrl.remove,
  });
};
