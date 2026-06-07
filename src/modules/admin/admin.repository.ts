import { Pool } from 'pg';
import {
  AdminChannel,
  AdminUser,
  ListAdminChannelsQuery,
  ListAdminUsersQuery,
  PagedAdminChannels,
  PagedAdminUsers,
} from './admin.types';

interface AdminUserRow {
  id: string;
  email: string;
  username: string;
  role: string;
  created_at: Date;
  total: number;
}

interface AdminChannelRow {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  is_public: boolean;
  created_at: Date;
  member_count: number;
  message_count: number;
  total: number;
}

export class AdminRepository {
  constructor(private readonly db: Pool) {}

  async countUsers(): Promise<number> {
    const result = await this.db.query<{ total: number }>(
      'SELECT COUNT(*)::int AS total FROM users',
    );
    return result.rows[0].total;
  }

  async countChannels(): Promise<number> {
    const result = await this.db.query<{ total: number }>(
      'SELECT COUNT(*)::int AS total FROM channels',
    );
    return result.rows[0].total;
  }

  async countMessages(): Promise<number> {
    const result = await this.db.query<{ total: number }>(
      'SELECT COUNT(*)::int AS total FROM messages',
    );
    return result.rows[0].total;
  }

  async listUsers(query: ListAdminUsersQuery): Promise<PagedAdminUsers> {
    const params: unknown[] = [];
    let where = '';

    if (query.role != null) {
      params.push(query.role);
      where = `WHERE role = $${params.length}`;
    }

    const limitIdx = params.length + 1;
    const offsetIdx = params.length + 2;

    const [rows, countResult] = await Promise.all([
      this.db.query<AdminUserRow>(
        `SELECT id, email, username, role, created_at
         FROM users
         ${where}
         ORDER BY created_at DESC
         LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
        [...params, query.limit, query.offset],
      ),
      this.db.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total FROM users ${where}`,
        params,
      ),
    ]);

    return {
      users: rows.rows.map((r) => this.mapUser(r)),
      total: countResult.rows[0].total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  async listChannels(query: ListAdminChannelsQuery): Promise<PagedAdminChannels> {
    const [rows, countResult] = await Promise.all([
      this.db.query<AdminChannelRow>(
        `SELECT c.id, c.name, c.description, c.owner_id, c.is_public, c.created_at,
                COUNT(DISTINCT cm.user_id)::int AS member_count,
                COUNT(DISTINCT m.id)::int       AS message_count
         FROM channels c
         LEFT JOIN channel_members cm ON cm.channel_id = c.id
         LEFT JOIN messages m         ON m.channel_id  = c.id
         GROUP BY c.id
         ORDER BY c.created_at DESC
         LIMIT $1 OFFSET $2`,
        [query.limit, query.offset],
      ),
      this.db.query<{ total: number }>(
        'SELECT COUNT(*)::int AS total FROM channels',
      ),
    ]);

    return {
      channels: rows.rows.map((r) => this.mapChannel(r)),
      total: countResult.rows[0].total,
      limit: query.limit,
      offset: query.offset,
    };
  }

  private mapUser(row: AdminUserRow): AdminUser {
    return {
      id: row.id,
      email: row.email,
      username: row.username,
      role: row.role,
      createdAt: row.created_at,
    };
  }

  private mapChannel(row: AdminChannelRow): AdminChannel {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      ownerId: row.owner_id,
      isPublic: row.is_public,
      memberCount: row.member_count,
      messageCount: row.message_count,
      createdAt: row.created_at,
    };
  }
}
