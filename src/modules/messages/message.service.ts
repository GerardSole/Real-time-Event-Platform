import { AppError } from '../../shared/errors/AppError';
import { Actor } from '../../shared/types';
import { MessageRepository } from './message.repository';
import {
  EditMessageInput,
  ListMessagesQuery,
  MessageWithAuthor,
  PagedMessages,
  SendMessageInput,
} from './message.types';
import type { EventBus } from '../../gateway/event.bus';
import { hasPermission, Permission, SystemRole } from '../../shared/rbac/roles';
import { AuditEventType } from '../audit/audit.types';
import type { AuditLogService } from '../audit/audit.service';
import { messagesSentTotal } from '../../config/metrics';

export class MessageService {
  constructor(
    private readonly repo: MessageRepository,
    private readonly eventBus?: EventBus,
    private readonly auditService?: AuditLogService,
  ) {}

  async listMessages(
    channelId: string,
    userId: string,
    query: ListMessagesQuery,
  ): Promise<PagedMessages> {
    const access = await this.repo.findChannelAccess(channelId, userId);
    if (!access) throw new AppError(404, 'Channel not found', 'CHANNEL_NOT_FOUND');
    if (!access.memberRole) throw new AppError(403, 'Must be a channel member to view messages', 'NOT_MEMBER');

    return this.repo.findAllInChannel(channelId, query.limit, query.offset);
  }

  async sendMessage(
    channelId: string,
    actor: Actor,
    input: SendMessageInput,
  ): Promise<MessageWithAuthor> {
    const access = await this.repo.findChannelAccess(channelId, actor.id);
    if (!access) throw new AppError(404, 'Channel not found', 'CHANNEL_NOT_FOUND');
    if (!access.memberRole) throw new AppError(403, 'Must be a channel member to send messages', 'NOT_MEMBER');

    const message = await this.repo.create(channelId, actor.id, input.content);
    messagesSentTotal.inc();

    this.eventBus?.publish('message.created', {
      id: message.id,
      channelId: message.channelId,
      content: message.content,
      editedAt: message.editedAt instanceof Date ? message.editedAt.toISOString() : message.editedAt,
      createdAt: message.createdAt instanceof Date ? message.createdAt.toISOString() : String(message.createdAt),
      author: message.author,
    });

    void this.auditService?.log({
      eventType: AuditEventType.MESSAGE_CREATED,
      actorId: actor.id,
      actorUsername: actor.username,
      channelId,
      messageId: message.id,
    });

    return message;
  }

  async editMessage(
    messageId: string,
    actor: Actor,
    input: EditMessageInput,
  ): Promise<MessageWithAuthor> {
    const msg = await this.repo.findByIdWithContext(messageId, actor.id);
    if (!msg) throw new AppError(404, 'Message not found', 'MESSAGE_NOT_FOUND');
    if (msg.authorId !== actor.id) throw new AppError(403, 'Only the author can edit this message', 'FORBIDDEN');

    const updated = await this.repo.update(messageId, input.content);

    this.eventBus?.publish('message.updated', {
      id: updated.id,
      channelId: updated.channelId,
      content: updated.content,
      editedAt: updated.editedAt instanceof Date
        ? updated.editedAt.toISOString()
        : updated.editedAt ?? new Date().toISOString(),
    });

    void this.auditService?.log({
      eventType: AuditEventType.MESSAGE_EDITED,
      actorId: actor.id,
      actorUsername: actor.username,
      channelId: msg.channelId,
      messageId,
    });

    return updated;
  }

  async deleteMessage(messageId: string, actor: Actor, systemRole: SystemRole): Promise<void> {
    const msg = await this.repo.findByIdWithContext(messageId, actor.id);
    if (!msg) throw new AppError(404, 'Message not found', 'MESSAGE_NOT_FOUND');

    const isAuthor = msg.authorId === actor.id;
    const isChannelModerator = msg.viewerRole === 'owner' || msg.viewerRole === 'admin';
    const hasPlatformPermission = hasPermission(systemRole, Permission.DELETE_MESSAGE);

    if (!isAuthor && !isChannelModerator && !hasPlatformPermission) {
      throw new AppError(403, 'Cannot delete this message', 'FORBIDDEN');
    }

    await this.repo.delete(messageId);

    this.eventBus?.publish('message.deleted', {
      id: messageId,
      channelId: msg.channelId,
    });

    void this.auditService?.log({
      eventType: AuditEventType.MESSAGE_DELETED,
      actorId: actor.id,
      actorUsername: actor.username,
      channelId: msg.channelId,
      messageId,
    });
  }
}
