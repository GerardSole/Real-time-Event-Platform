import { FastifyPluginAsync } from 'fastify';
import { db } from '../../config/database';
import { eventBus } from '../../gateway/event.bus';
import { AuditLogRepository } from '../audit/audit.repository';
import { AuditLogService } from '../audit/audit.service';
import { authenticate } from '../../shared/middleware/authenticate';
import { apiRateLimit, messagingRateLimit } from '../../shared/middleware/rateLimit';
import { requirePermission } from '../../shared/middleware/requirePermission';
import { Permission } from '../../shared/rbac/roles';
import { MessageController } from './message.controller';
import { MessageRepository } from './message.repository';
import { MessageService } from './message.service';
import {
  channelParamsSchema,
  editMessageBodySchema,
  errorResponseSchema,
  listMessagesQuerySchema,
  messageParamsSchema,
  messageResponseSchema,
  pagedMessagesResponseSchema,
  sendMessageBodySchema,
} from './message.schema';
import { EditMessageInput, ListMessagesQuery, SendMessageInput } from './message.types';

export const messageRoutes: FastifyPluginAsync = async (app) => {
  const auditRepo = new AuditLogRepository(db);
  const auditService = new AuditLogService(auditRepo);
  const repo = new MessageRepository(db);
  const service = new MessageService(repo, eventBus, auditService);
  const ctrl = new MessageController(service);

  const auth = { preHandler: [authenticate, apiRateLimit] };
  const sec = { security: [{ bearerAuth: [] }] };

  // ── /channels/:channelId/messages ─────────────────────────────────────────

  app.get<{ Params: { channelId: string }; Querystring: ListMessagesQuery }>(
    '/channels/:channelId/messages',
    {
      ...auth,
      schema: {
        tags: ['Messages'],
        summary: 'List messages in a channel',
        params: channelParamsSchema,
        querystring: listMessagesQuerySchema,
        response: { 200: pagedMessagesResponseSchema, 403: errorResponseSchema, 404: errorResponseSchema },
        ...sec,
      },
      handler: ctrl.list,
    },
  );

  app.post<{ Params: { channelId: string }; Body: SendMessageInput }>(
    '/channels/:channelId/messages',
    {
      preHandler: [authenticate, apiRateLimit, requirePermission(Permission.SEND_MESSAGE), messagingRateLimit],
      schema: {
        tags: ['Messages'],
        summary: 'Send a message to a channel',
        description: 'Requires `send:message` permission (USER+)',
        params: channelParamsSchema,
        body: sendMessageBodySchema,
        response: { 201: messageResponseSchema, 403: errorResponseSchema, 404: errorResponseSchema },
        ...sec,
      },
      handler: ctrl.send,
    },
  );

  // ── /messages/:id ──────────────────────────────────────────────────────────

  app.patch<{ Params: { id: string }; Body: EditMessageInput }>(
    '/messages/:id',
    {
      ...auth,
      schema: {
        tags: ['Messages'],
        summary: 'Edit a message (author only)',
        params: messageParamsSchema,
        body: editMessageBodySchema,
        response: { 200: messageResponseSchema, 403: errorResponseSchema, 404: errorResponseSchema },
        ...sec,
      },
      handler: ctrl.edit,
    },
  );

  app.delete<{ Params: { id: string } }>(
    '/messages/:id',
    {
      ...auth,
      schema: {
        tags: ['Messages'],
        summary: 'Delete a message (author, channel admin/owner, or MODERATOR/ADMIN platform role)',
        params: messageParamsSchema,
        response: { 204: { type: 'null' }, 403: errorResponseSchema, 404: errorResponseSchema },
        ...sec,
      },
      handler: ctrl.remove,
    },
  );
};
