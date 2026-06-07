import type { Redis } from 'ioredis';
import { connectionStore } from '../../gateway/connection.store';
import { AdminRepository } from './admin.repository';
import {
  AdminStats,
  ListAdminChannelsQuery,
  ListAdminUsersQuery,
  PagedAdminChannels,
  PagedAdminUsers,
} from './admin.types';

const PRESENCE_KEY = 'presence:online';

export class AdminService {
  constructor(
    private readonly repo: AdminRepository,
    private readonly redis: Redis,
  ) {}

  async getStats(): Promise<AdminStats> {
    const [totalUsers, totalChannels, totalMessages, onlineUsers] = await Promise.all([
      this.repo.countUsers(),
      this.repo.countChannels(),
      this.repo.countMessages(),
      this.redis.scard(PRESENCE_KEY).catch(() => 0),
    ]);

    return {
      totalUsers,
      onlineUsers,
      totalChannels,
      totalMessages,
      activeWsConnections: connectionStore.get(),
    };
  }

  async listUsers(query: ListAdminUsersQuery): Promise<PagedAdminUsers> {
    return this.repo.listUsers(query);
  }

  async listChannels(query: ListAdminChannelsQuery): Promise<PagedAdminChannels> {
    return this.repo.listChannels(query);
  }
}
