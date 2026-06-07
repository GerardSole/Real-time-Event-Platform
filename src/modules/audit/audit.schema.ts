import { AuditEventType } from './audit.types';

const auditEventTypes = Object.values(AuditEventType);

export const auditLogQuerySchema = {
  type: 'object',
  properties: {
    eventType: { type: 'string', enum: auditEventTypes },
    actorId: { type: 'string', format: 'uuid' },
    channelId: { type: 'string', format: 'uuid' },
    from: { type: 'string', format: 'date-time' },
    to: { type: 'string', format: 'date-time' },
    limit: { type: 'integer', minimum: 1, maximum: 100, default: 50 },
    offset: { type: 'integer', minimum: 0, default: 0 },
  },
} as const;

export const auditLogResponseSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    eventType: { type: 'string' },
    actorId: { type: 'string', format: 'uuid' },
    actorUsername: { type: 'string' },
    channelId: { type: ['string', 'null'] },
    messageId: { type: ['string', 'null'] },
    metadata: {},
    createdAt: { type: 'string' },
  },
};

export const pagedAuditLogsResponseSchema = {
  type: 'object',
  properties: {
    logs: { type: 'array', items: auditLogResponseSchema },
    total: { type: 'integer' },
    limit: { type: 'integer' },
    offset: { type: 'integer' },
  },
};

export const errorResponseSchema = {
  type: 'object',
  properties: {
    error: { type: 'string' },
    message: { type: 'string' },
  },
};
