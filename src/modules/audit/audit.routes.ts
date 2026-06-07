import { FastifyPluginAsync } from 'fastify';
import { db } from '../../config/database';
import { authenticate } from '../../shared/middleware/authenticate';
import { apiRateLimit } from '../../shared/middleware/rateLimit';
import { requirePermission } from '../../shared/middleware/requirePermission';
import { Permission } from '../../shared/rbac/roles';
import { AuditLogController } from './audit.controller';
import { AuditLogRepository } from './audit.repository';
import { AuditLogService } from './audit.service';
import {
  auditLogQuerySchema,
  errorResponseSchema,
  pagedAuditLogsResponseSchema,
} from './audit.schema';
import { AuditEventType } from './audit.types';

export const auditRoutes: FastifyPluginAsync = async (app) => {
  const repo = new AuditLogRepository(db);
  const service = new AuditLogService(repo);
  const ctrl = new AuditLogController(service);

  const sec = { security: [{ bearerAuth: [] }] };

  app.get('/audit-logs', {
    preHandler: [authenticate, apiRateLimit, requirePermission(Permission.VIEW_AUDIT)],
    schema: {
      tags: ['Audit'],
      summary: 'Query audit logs (ADMIN only)',
      description:
        'Returns a paginated, chronologically descending list of audit log entries. ' +
        'Requires the `view:audit` permission (ADMIN role only).',
      querystring: auditLogQuerySchema,
      response: {
        200: pagedAuditLogsResponseSchema,
        401: errorResponseSchema,
        403: errorResponseSchema,
      },
      ...sec,
    },
    handler: ctrl.list,
  });
};
