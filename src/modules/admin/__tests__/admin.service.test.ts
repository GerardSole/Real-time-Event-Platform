import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AdminService } from '../admin.service';
import type { AdminRepository } from '../admin.repository';
import type { PagedAdminChannels, PagedAdminUsers } from '../admin.types';

// Mock the connection store so tests are deterministic
vi.mock('../../../gateway/connection.store', () => ({
  connectionStore: { get: vi.fn().mockReturnValue(7) },
}));

const makeRepo = (): AdminRepository =>
  ({
    countUsers: vi.fn(),
    countChannels: vi.fn(),
    countMessages: vi.fn(),
    listUsers: vi.fn(),
    listChannels: vi.fn(),
  }) as unknown as AdminRepository;

const makeRedis = () => ({
  scard: vi.fn(),
});

// ── getStats ──────────────────────────────────────────────────────────────────

describe('AdminService.getStats', () => {
  let repo: AdminRepository;
  let redis: ReturnType<typeof makeRedis>;
  let service: AdminService;

  beforeEach(() => {
    repo = makeRepo();
    redis = makeRedis();
    service = new AdminService(repo, redis as any);
  });

  it('aggregates counts from repo and Redis', async () => {
    vi.mocked(repo.countUsers).mockResolvedValue(42);
    vi.mocked(repo.countChannels).mockResolvedValue(10);
    vi.mocked(repo.countMessages).mockResolvedValue(500);
    redis.scard.mockResolvedValue(5);

    const stats = await service.getStats();

    expect(stats).toEqual({
      totalUsers: 42,
      onlineUsers: 5,
      totalChannels: 10,
      totalMessages: 500,
      activeWsConnections: 7,
    });
  });

  it('calls all repo count methods in parallel', async () => {
    vi.mocked(repo.countUsers).mockResolvedValue(1);
    vi.mocked(repo.countChannels).mockResolvedValue(2);
    vi.mocked(repo.countMessages).mockResolvedValue(3);
    redis.scard.mockResolvedValue(0);

    await service.getStats();

    expect(vi.mocked(repo.countUsers)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(repo.countChannels)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(repo.countMessages)).toHaveBeenCalledTimes(1);
    expect(redis.scard).toHaveBeenCalledWith('presence:online');
  });

  it('falls back to 0 online users when Redis fails', async () => {
    vi.mocked(repo.countUsers).mockResolvedValue(1);
    vi.mocked(repo.countChannels).mockResolvedValue(1);
    vi.mocked(repo.countMessages).mockResolvedValue(1);
    redis.scard.mockRejectedValue(new Error('Redis down'));

    const stats = await service.getStats();

    expect(stats.onlineUsers).toBe(0);
  });

  it('reads WS connection count from connectionStore', async () => {
    vi.mocked(repo.countUsers).mockResolvedValue(0);
    vi.mocked(repo.countChannels).mockResolvedValue(0);
    vi.mocked(repo.countMessages).mockResolvedValue(0);
    redis.scard.mockResolvedValue(0);

    const { connectionStore } = await import('../../../gateway/connection.store');
    vi.mocked(connectionStore.get).mockReturnValue(99);

    const stats = await service.getStats();
    expect(stats.activeWsConnections).toBe(99);
  });
});

// ── listUsers ─────────────────────────────────────────────────────────────────

describe('AdminService.listUsers', () => {
  let repo: AdminRepository;
  let service: AdminService;

  beforeEach(() => {
    repo = makeRepo();
    service = new AdminService(repo, makeRedis() as any);
  });

  it('delegates to repo.listUsers and returns result', async () => {
    const paged: PagedAdminUsers = {
      users: [{ id: 'u-1', email: 'a@b.com', username: 'alice', role: 'user', createdAt: new Date() }],
      total: 1,
      limit: 20,
      offset: 0,
    };
    vi.mocked(repo.listUsers).mockResolvedValue(paged);

    const query = { limit: 20, offset: 0 };
    const result = await service.listUsers(query);

    expect(vi.mocked(repo.listUsers)).toHaveBeenCalledWith(query);
    expect(result).toEqual(paged);
  });

  it('forwards role filter to repo', async () => {
    vi.mocked(repo.listUsers).mockResolvedValue({ users: [], total: 0, limit: 20, offset: 0 });

    const query = { limit: 20, offset: 0, role: 'admin' };
    await service.listUsers(query);

    expect(vi.mocked(repo.listUsers)).toHaveBeenCalledWith(query);
  });
});

// ── listChannels ──────────────────────────────────────────────────────────────

describe('AdminService.listChannels', () => {
  let repo: AdminRepository;
  let service: AdminService;

  beforeEach(() => {
    repo = makeRepo();
    service = new AdminService(repo, makeRedis() as any);
  });

  it('delegates to repo.listChannels and returns result', async () => {
    const paged: PagedAdminChannels = {
      channels: [
        {
          id: 'c-1',
          name: 'general',
          description: null,
          ownerId: 'u-1',
          isPublic: true,
          memberCount: 5,
          messageCount: 100,
          createdAt: new Date(),
        },
      ],
      total: 1,
      limit: 20,
      offset: 0,
    };
    vi.mocked(repo.listChannels).mockResolvedValue(paged);

    const query = { limit: 20, offset: 0 };
    const result = await service.listChannels(query);

    expect(vi.mocked(repo.listChannels)).toHaveBeenCalledWith(query);
    expect(result).toEqual(paged);
  });
});
