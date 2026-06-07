import { Pool } from 'pg';
import { MessageWithAuthor, MessageWithContext, PagedMessages } from './message.types';

interface ChannelAccessRow {
  channel_id: string;
  member_role: string | null;
}

interface MessageRow {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  edited_at: Date | null;
  created_at: Date;
  author_username: string;
}

interface MessageContextRow extends MessageRow {
  viewer_role: string | null;
}

export class MessageRepository {
  constructor(private readonly db: Pool) {}

  /**
   * Single query that checks channel existence AND the caller's membership role.
   * Returns null when the channel does not exist.
   * Returns { memberRole: null } when channel exists but user is not a member.
   */
  async findChannelAccess(
    channelId: string,
    userId: string,
  ): Promise<{ channelId: string; memberRole: string | null } | null> {
    const result = await this.db.query<ChannelAccessRow>(
      `SELECT c.id AS channel_id, cm.role AS member_role
       FROM channels c
       LEFT JOIN channel_members cm ON cm.channel_id = c.id AND cm.user_id = $2
       WHERE c.id = $1`,
      [channelId, userId],
    );
    if (!result.rows[0]) return null;
    return { channelId: result.rows[0].channel_id, memberRole: result.rows[0].member_role };
  }

  async findAllInChannel(
    channelId: string,
    limit: number,
    offset: number,
  ): Promise<PagedMessages> {
    const [rows, countResult] = await Promise.all([
      this.db.query<MessageRow>(
        `SELECT m.id, m.channel_id, m.user_id, m.content, m.edited_at, m.created_at,
                u.username AS author_username
         FROM messages m
         JOIN users u ON u.id = m.user_id
         WHERE m.channel_id = $1
         ORDER BY m.created_at ASC
         LIMIT $2 OFFSET $3`,
        [channelId, limit, offset],
      ),
      this.db.query<{ total: number }>(
        'SELECT COUNT(*)::int AS total FROM messages WHERE channel_id = $1',
        [channelId],
      ),
    ]);

    return {
      messages: rows.rows.map((r) => this.mapToWithAuthor(r)),
      total: countResult.rows[0].total,
      limit,
      offset,
    };
  }

  async create(channelId: string, userId: string, content: string): Promise<MessageWithAuthor> {
    const result = await this.db.query<MessageRow>(
      `WITH inserted AS (
         INSERT INTO messages (channel_id, user_id, content)
         VALUES ($1, $2, $3)
         RETURNING *
       )
       SELECT i.id, i.channel_id, i.user_id, i.content, i.edited_at, i.created_at,
              u.username AS author_username
       FROM inserted i
       JOIN users u ON u.id = i.user_id`,
      [channelId, userId, content],
    );
    return this.mapToWithAuthor(result.rows[0]);
  }

  /**
   * Fetches the message with author details and the requesting user's channel role.
   * Used for edit/delete authorization in a single round-trip.
   */
  async findByIdWithContext(
    messageId: string,
    userId: string,
  ): Promise<MessageWithContext | null> {
    const result = await this.db.query<MessageContextRow>(
      `SELECT m.id, m.channel_id, m.user_id, m.content, m.edited_at, m.created_at,
              u.username AS author_username,
              cm.role    AS viewer_role
       FROM messages m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN channel_members cm ON cm.channel_id = m.channel_id AND cm.user_id = $2
       WHERE m.id = $1`,
      [messageId, userId],
    );
    if (!result.rows[0]) return null;
    return this.mapToWithContext(result.rows[0]);
  }

  async update(messageId: string, content: string): Promise<MessageWithAuthor> {
    const result = await this.db.query<MessageRow>(
      `WITH updated AS (
         UPDATE messages
         SET content = $2, edited_at = NOW(), updated_at = NOW()
         WHERE id = $1
         RETURNING *
       )
       SELECT u_msg.id, u_msg.channel_id, u_msg.user_id, u_msg.content,
              u_msg.edited_at, u_msg.created_at,
              u.username AS author_username
       FROM updated u_msg
       JOIN users u ON u.id = u_msg.user_id`,
      [messageId, content],
    );
    return this.mapToWithAuthor(result.rows[0]);
  }

  async delete(messageId: string): Promise<void> {
    await this.db.query('DELETE FROM messages WHERE id = $1', [messageId]);
  }

  private mapToWithAuthor(row: MessageRow): MessageWithAuthor {
    return {
      id: row.id,
      channelId: row.channel_id,
      content: row.content,
      editedAt: row.edited_at,
      createdAt: row.created_at,
      author: { id: row.user_id, username: row.author_username },
    };
  }

  private mapToWithContext(row: MessageContextRow): MessageWithContext {
    return {
      id: row.id,
      channelId: row.channel_id,
      authorId: row.user_id,
      authorUsername: row.author_username,
      content: row.content,
      editedAt: row.edited_at,
      createdAt: row.created_at,
      viewerRole: row.viewer_role,
    };
  }
}
