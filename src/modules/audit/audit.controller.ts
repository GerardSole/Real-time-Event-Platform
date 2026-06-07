import { FastifyReply, FastifyRequest } from 'fastify';
import { AuditLogService } from './audit.service';
import { AuditEventType, AuditLogQuery } from './audit.types';

interface AuditQuerystring {
  eventType?: AuditEventType;
  actorId?: string;
  channelId?: string;
  from?: string;
  to?: string;
  limit: number;
  offset: number;
}

export class AuditLogController {
  constructor(private readonly service: AuditLogService) {}

  list = async (
    req: FastifyRequest<{ Querystring: AuditQuerystring }>,
    reply: FastifyReply,
  ) => {
    const result = await this.service.query(req.query as AuditLogQuery);
    return reply.send(result);
  };
}
