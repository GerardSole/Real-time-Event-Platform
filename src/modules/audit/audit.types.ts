export enum AuditEventType {
  CHANNEL_CREATED = 'channel.created',
  CHANNEL_DELETED = 'channel.deleted',
  USER_JOINED_CHANNEL = 'user.joined_channel',
  USER_LEFT_CHANNEL = 'user.left_channel',
  MESSAGE_CREATED = 'message.created',
  MESSAGE_EDITED = 'message.edited',
  MESSAGE_DELETED = 'message.deleted',
}

export interface AuditLog {
  id: string;
  eventType: AuditEventType;
  actorId: string;
  actorUsername: string;
  channelId: string | null;
  messageId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

export interface CreateAuditLogInput {
  eventType: AuditEventType;
  actorId: string;
  actorUsername: string;
  channelId?: string;
  messageId?: string;
  metadata?: Record<string, unknown>;
}

export interface AuditLogQuery {
  eventType?: AuditEventType;
  actorId?: string;
  channelId?: string;
  from?: string;
  to?: string;
  limit: number;
  offset: number;
}

export interface PagedAuditLogs {
  logs: AuditLog[];
  total: number;
  limit: number;
  offset: number;
}
