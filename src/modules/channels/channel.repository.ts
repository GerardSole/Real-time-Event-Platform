import { Pool } from 'pg';
import {
  ChannelMemberRecord,
  ChannelRecord,
  ChannelWithStats,
  MemberRole,
  PagedChannels,
} from './channel.types';

interface ChannelStatsRow {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  is_public: boolean;
  created_at: Date;
  member_count: number;
  is_member: boolean;
}

export class ChannelRepository {
  constructor(private readonly db: Pool) {}

  async findByIdWithStats(channelId: string, userId: string): Promise<ChannelWithStats | null> {
    const result = await this.db.query<ChannelStatsRow>(
      `SELECT c.id, c.name, c.description, c.owner_id, c.is_public, c.created_at,
              COUNT(cm.user_id)::int          AS member_count,
              COALESCE(BOOL_OR(cm.user_id = $2), false) AS is_member
       FROM channels c
       LEFT JOIN channel_members cm ON c.id = cm.channel_id
       WHERE c.id = $1
       GROUP BY c.id`,
      [channelId, userId],
    );
    return result.rows[0] ? this.mapRow(result.rows[0]) : null;
  }

  async findAllWithStats(userId: string, limit: number, offset: number): Promise<PagedChannels> {
    const [rows, countRow] = await Promise.all([
      this.db.query<ChannelStatsRow>(
        `SELECT c.id, c.name, c.description, c.owner_id, c.is_public, c.created_at,
                COUNT(cm.user_id)::int          AS member_count,
                COALESCE(BOOL_OR(cm.user_id = $1), false) AS is_member
         FROM channels c
         LEFT JOIN channel_members cm ON c.id = cm.channel_id
         WHERE c.is_public = true
            OR EXISTS (SELECT 1 FROM channel_members x WHERE x.channel_id = c.id AND x.user_id = $1)
         GROUP BY c.id
         ORDER BY c.created_at DESC
         LIMIT $2 OFFSET $3`,
        [userId, limit, offset],
      ),
      this.db.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM channels c
         WHERE c.is_public = true
            OR EXISTS (SELECT 1 FROM channel_members x WHERE x.channel_id = c.id AND x.user_id = $1)`,
        [userId],
      ),
    ]);

    return {
      channels: rows.rows.map((r) => this.mapRow(r)),
      total: countRow.rows[0].total,
      limit,
      offset,
    };
  }

  async createWithOwner(data: {
    name: string;
    description: string | null;
    ownerId: string;
    isPublic: boolean;
  }): Promise<ChannelRecord> {
    const client = await this.db.connect();
    try {
      await client.query('BEGIN');

      const channelResult = await client.query<ChannelRecord>(
        `INSERT INTO channels (name, description, owner_id, is_public)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [data.name, data.description, data.ownerId, data.isPublic],
      );
      const channel = channelResult.rows[0];

      await client.query(
        `INSERT INTO channel_members (channel_id, user_id, role)
         VALUES ($1, $2, 'owner')`,
        [channel.id, data.ownerId],
      );

      await client.query('COMMIT');
      return channel;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async findMember(channelId: string, userId: string): Promise<ChannelMemberRecord | null> {
    const result = await this.db.query<ChannelMemberRecord>(
      'SELECT * FROM channel_members WHERE channel_id = $1 AND user_id = $2',
      [channelId, userId],
    );
    return result.rows[0] ?? null;
  }

  async addMember(channelId: string, userId: string, role: MemberRole = 'member'): Promise<void> {
    await this.db.query(
      `INSERT INTO channel_members (channel_id, user_id, role)
       VALUES ($1, $2, $3)`,
      [channelId, userId, role],
    );
  }

  async removeMember(channelId: string, userId: string): Promise<void> {
    await this.db.query(
      'DELETE FROM channel_members WHERE channel_id = $1 AND user_id = $2',
      [channelId, userId],
    );
  }

  async countOwners(channelId: string): Promise<number> {
    const result = await this.db.query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM channel_members
       WHERE channel_id = $1 AND role = 'owner'`,
      [channelId],
    );
    return result.rows[0].count;
  }

  async deleteChannel(channelId: string): Promise<void> {
    await this.db.query('DELETE FROM channels WHERE id = $1', [channelId]);
  }

  private mapRow(row: ChannelStatsRow): ChannelWithStats {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
      ownerId: row.owner_id,
      isPublic: row.is_public,
      memberCount: row.member_count,
      isMember: row.is_member,
      createdAt: row.created_at,
    };
  }
}
