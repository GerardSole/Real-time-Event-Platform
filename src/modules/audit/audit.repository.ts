import { Pool } from 'pg';
import { AuditEventType, AuditLog, AuditLogQuery, CreateAuditLogInput, PagedAuditLogs } from './audit.types';

interface AuditLogRow {
  id: string;
  event_type: string;
  actor_id: string;
  actor_username: string;
  channel_id: string | null;
  message_id: string | null;
  metadata: Record<string, unknown> | null;
  created_at: Date;
}

export class AuditLogRepository {
  constructor(private readonly db: Pool) {}

  async create(input: CreateAuditLogInput): Promise<AuditLog> {
    const result = await this.db.query<AuditLogRow>(
      `INSERT INTO audit_logs (event_type, actor_id, actor_username, channel_id, message_id, metadata)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [
        input.eventType,
        input.actorId,
        input.actorUsername,
        input.channelId ?? null,
        input.messageId ?? null,
        input.metadata != null ? JSON.stringify(input.metadata) : null,
      ],
    );
    return this.mapRow(result.rows[0]);
  }

  async findAll(query: AuditLogQuery): Promise<PagedAuditLogs> {
    const conditions: string[] = [];
    const params: unknown[] = [];

    if (query.eventType != null) {
      params.push(query.eventType);
      conditions.push(`event_type = $${params.length}`);
    }
    if (query.actorId != null) {
      params.push(query.actorId);
      conditions.push(`actor_id = $${params.length}`);
    }
    if (query.channelId != null) {
      params.push(query.channelId);
      conditions.push(`channel_id = $${params.length}`);
    }
    if (query.from != null) {
      params.push(query.from);
      conditions.push(`created_at >= $${params.length}`);
    }
    if (query.to != null) {
      params.push(query.to);
      conditions.push(`created_at <= $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const baseParams = [...params];
    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const [rows, countResult] = await Promise.all([
      this.db.query<AuditLogRow>(
        `SELECT * FROM audit_logs ${where} ORDER BY created_at DESC LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...baseParams, query.limit, query.offset],
      ),
      this.db.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total FROM audit_logs ${where}`,
        baseParams,
      ),
    ]);

    return {
      logs: rows.rows.map((r) => this.mapRow(r)),
      total: countResult.rows[0].total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  private mapRow(row: AuditLogRow): AuditLog {
    return {
      id: row.id,
      eventType: row.event_type as AuditEventType,
      actorId: row.actor_id,
      actorUsername: row.actor_username,
      channelId: row.channel_id,
      messageId: row.message_id,
      metadata: row.metadata,
      createdAt: row.created_at,
    };
  }
}
