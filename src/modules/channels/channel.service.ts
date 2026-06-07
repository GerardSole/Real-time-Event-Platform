import { AppError } from '../../shared/errors/AppError';
import { Actor } from '../../shared/types';
import { hasPermission, Permission, SystemRole } from '../../shared/rbac/roles';
import { AuditEventType } from '../audit/audit.types';
import type { AuditLogService } from '../audit/audit.service';
import { ChannelRepository } from './channel.repository';
import {
  ChannelWithStats,
  CreateChannelInput,
  ListChannelsQuery,
  PagedChannels,
} from './channel.types';

export class ChannelService {
  constructor(
    private readonly repo: ChannelRepository,
    private readonly auditService?: AuditLogService,
  ) {}

  async createChannel(actor: Actor, input: CreateChannelInput): Promise<ChannelWithStats> {
    const channel = await this.repo.createWithOwner({
      name: input.name,
      description: input.description ?? null,
      ownerId: actor.id,
      isPublic: input.isPublic ?? true,
    });

    const withStats = await this.repo.findByIdWithStats(channel.id, actor.id);

    void this.auditService?.log({
      eventType: AuditEventType.CHANNEL_CREATED,
      actorId: actor.id,
      actorUsername: actor.username,
      channelId: channel.id,
      metadata: { channelName: input.name, isPublic: input.isPublic ?? true },
    });

    return withStats!;
  }

  async listChannels(userId: string, query: ListChannelsQuery): Promise<PagedChannels> {
    return this.repo.findAllWithStats(userId, query.limit, query.offset);
  }

  async getChannel(channelId: string, userId: string): Promise<ChannelWithStats> {
    const channel = await this.repo.findByIdWithStats(channelId, userId);
    if (!channel) throw new AppError(404, 'Channel not found', 'CHANNEL_NOT_FOUND');

    if (!channel.isPublic && !channel.isMember) {
      throw new AppError(403, 'Access to private channel denied', 'ACCESS_DENIED');
    }

    return channel;
  }

  async joinChannel(channelId: string, actor: Actor): Promise<void> {
    const channel = await this.repo.findByIdWithStats(channelId, actor.id);
    if (!channel) throw new AppError(404, 'Channel not found', 'CHANNEL_NOT_FOUND');
    if (!channel.isPublic) throw new AppError(403, 'Cannot join a private channel', 'ACCESS_DENIED');

    const existing = await this.repo.findMember(channelId, actor.id);
    if (existing) throw new AppError(409, 'Already a member of this channel', 'ALREADY_MEMBER');

    await this.repo.addMember(channelId, actor.id, 'member');

    void this.auditService?.log({
      eventType: AuditEventType.USER_JOINED_CHANNEL,
      actorId: actor.id,
      actorUsername: actor.username,
      channelId,
      metadata: { channelName: channel.name },
    });
  }

  async leaveChannel(channelId: string, actor: Actor): Promise<void> {
    const member = await this.repo.findMember(channelId, actor.id);
    if (!member) throw new AppError(404, 'Not a member of this channel', 'NOT_MEMBER');

    if (member.role === 'owner') {
      const ownerCount = await this.repo.countOwners(channelId);
      if (ownerCount <= 1) {
        throw new AppError(
          409,
          'Cannot leave: you are the sole owner. Transfer ownership or delete the channel.',
          'SOLE_OWNER',
        );
      }
    }

    await this.repo.removeMember(channelId, actor.id);

    void this.auditService?.log({
      eventType: AuditEventType.USER_LEFT_CHANNEL,
      actorId: actor.id,
      actorUsername: actor.username,
      channelId,
    });
  }

  async deleteChannel(channelId: string, actor: Actor, systemRole: SystemRole): Promise<void> {
    let channelName: string | undefined;

    if (hasPermission(systemRole, Permission.MODERATE_CHANNEL)) {
      const channel = await this.repo.findByIdWithStats(channelId, actor.id);
      if (!channel) throw new AppError(404, 'Channel not found', 'CHANNEL_NOT_FOUND');
      channelName = channel.name;
    } else {
      const member = await this.repo.findMember(channelId, actor.id);
      if (!member) throw new AppError(404, 'Channel not found', 'CHANNEL_NOT_FOUND');
      if (member.role !== 'owner') throw new AppError(403, 'Only the owner can delete the channel', 'FORBIDDEN');
      // Fetch name for audit record before the row is gone
      const channel = await this.repo.findByIdWithStats(channelId, actor.id);
      channelName = channel?.name;
    }

    await this.repo.deleteChannel(channelId);

    void this.auditService?.log({
      eventType: AuditEventType.CHANNEL_DELETED,
      actorId: actor.id,
      actorUsername: actor.username,
      channelId,
      metadata: channelName != null ? { channelName } : undefined,
    });
  }
}
