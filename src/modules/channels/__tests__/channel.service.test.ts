import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ChannelService } from '../channel.service';
import type { ChannelRepository } from '../channel.repository';
import { AppError } from '../../../shared/errors/AppError';
import { SystemRole } from '../../../shared/rbac/roles';
import type { Actor } from '../../../shared/types';
import type { ChannelRecord, ChannelWithStats, ChannelMemberRecord } from '../channel.types';

const ALICE: Actor = { id: 'user-uuid-1', username: 'alice' };
const BOB: Actor = { id: 'user-uuid-2', username: 'bob' };
const NON_MEMBER: Actor = { id: 'non-member-id', username: 'nomember' };
const ADMIN_ACTOR: Actor = { id: 'admin-user-id', username: 'admin' };

const fakeChannel: ChannelWithStats = {
  id: 'chan-uuid-1',
  name: 'general',
  description: null,
  ownerId: 'user-uuid-1',
  isPublic: true,
  memberCount: 1,
  isMember: true,
  createdAt: new Date(),
};

const fakeChannelRecord: ChannelRecord = {
  id: 'chan-uuid-1',
  name: 'general',
  description: null,
  owner_id: 'user-uuid-1',
  is_public: true,
  created_at: new Date(),
  updated_at: new Date(),
};

const fakeOwnerMember: ChannelMemberRecord = {
  channel_id: 'chan-uuid-1',
  user_id: 'user-uuid-1',
  role: 'owner',
  joined_at: new Date(),
};

const fakeRegularMember: ChannelMemberRecord = {
  channel_id: 'chan-uuid-1',
  user_id: 'user-uuid-2',
  role: 'member',
  joined_at: new Date(),
};

const makeRepo = (): ChannelRepository =>
  ({
    findByIdWithStats: vi.fn(),
    findAllWithStats: vi.fn(),
    createWithOwner: vi.fn(),
    findMember: vi.fn(),
    addMember: vi.fn(),
    removeMember: vi.fn(),
    countOwners: vi.fn(),
    deleteChannel: vi.fn(),
  }) as unknown as ChannelRepository;

describe('ChannelService.createChannel', () => {
  let repo: ChannelRepository;
  let service: ChannelService;

  beforeEach(() => {
    repo = makeRepo();
    service = new ChannelService(repo);
  });

  it('creates channel and returns stats view', async () => {
    vi.mocked(repo.createWithOwner).mockResolvedValue(fakeChannelRecord);
    vi.mocked(repo.findByIdWithStats).mockResolvedValue(fakeChannel);

    const result = await service.createChannel(ALICE, { name: 'general' });

    expect(vi.mocked(repo.createWithOwner)).toHaveBeenCalledWith({
      name: 'general',
      description: null,
      ownerId: 'user-uuid-1',
      isPublic: true,
    });
    expect(result).toEqual(fakeChannel);
  });

  it('defaults isPublic to true when not provided', async () => {
    vi.mocked(repo.createWithOwner).mockResolvedValue(fakeChannelRecord);
    vi.mocked(repo.findByIdWithStats).mockResolvedValue(fakeChannel);

    await service.createChannel(ALICE, { name: 'general', isPublic: false });

    expect(vi.mocked(repo.createWithOwner)).toHaveBeenCalledWith(
      expect.objectContaining({ isPublic: false }),
    );
  });
});

describe('ChannelService.getChannel', () => {
  let repo: ChannelRepository;
  let service: ChannelService;

  beforeEach(() => {
    repo = makeRepo();
    service = new ChannelService(repo);
  });

  it('throws 404 when channel does not exist', async () => {
    vi.mocked(repo.findByIdWithStats).mockResolvedValue(null);

    await expect(service.getChannel('bad-id', 'user-uuid-1')).rejects.toMatchObject({
      statusCode: 404,
      code: 'CHANNEL_NOT_FOUND',
    });
  });

  it('throws 403 when channel is private and user is not a member', async () => {
    vi.mocked(repo.findByIdWithStats).mockResolvedValue({
      ...fakeChannel,
      isPublic: false,
      isMember: false,
    });

    await expect(service.getChannel('chan-uuid-1', 'other-user')).rejects.toMatchObject({
      statusCode: 403,
      code: 'ACCESS_DENIED',
    });
  });

  it('returns channel when user is a member of a private channel', async () => {
    const privateChannel = { ...fakeChannel, isPublic: false, isMember: true };
    vi.mocked(repo.findByIdWithStats).mockResolvedValue(privateChannel);

    const result = await service.getChannel('chan-uuid-1', 'user-uuid-1');
    expect(result).toEqual(privateChannel);
  });
});

describe('ChannelService.joinChannel', () => {
  let repo: ChannelRepository;
  let service: ChannelService;

  beforeEach(() => {
    repo = makeRepo();
    service = new ChannelService(repo);
  });

  it('throws 404 when channel does not exist', async () => {
    vi.mocked(repo.findByIdWithStats).mockResolvedValue(null);

    await expect(service.joinChannel('bad-id', BOB)).rejects.toMatchObject({
      statusCode: 404,
    });
  });

  it('throws 403 when channel is private', async () => {
    vi.mocked(repo.findByIdWithStats).mockResolvedValue({
      ...fakeChannel,
      isPublic: false,
      isMember: false,
    });

    await expect(service.joinChannel('chan-uuid-1', BOB)).rejects.toMatchObject({
      statusCode: 403,
      code: 'ACCESS_DENIED',
    });
  });

  it('throws 409 when user is already a member', async () => {
    vi.mocked(repo.findByIdWithStats).mockResolvedValue({ ...fakeChannel, isMember: true });
    vi.mocked(repo.findMember).mockResolvedValue(fakeOwnerMember);

    await expect(service.joinChannel('chan-uuid-1', ALICE)).rejects.toMatchObject({
      statusCode: 409,
      code: 'ALREADY_MEMBER',
    });
  });

  it('adds member on success', async () => {
    vi.mocked(repo.findByIdWithStats).mockResolvedValue({ ...fakeChannel, isMember: false });
    vi.mocked(repo.findMember).mockResolvedValue(null);
    vi.mocked(repo.addMember).mockResolvedValue(undefined);

    await service.joinChannel('chan-uuid-1', BOB);

    expect(vi.mocked(repo.addMember)).toHaveBeenCalledWith('chan-uuid-1', 'user-uuid-2', 'member');
  });
});

describe('ChannelService.leaveChannel', () => {
  let repo: ChannelRepository;
  let service: ChannelService;

  beforeEach(() => {
    repo = makeRepo();
    service = new ChannelService(repo);
  });

  it('throws 404 when user is not a member', async () => {
    vi.mocked(repo.findMember).mockResolvedValue(null);

    await expect(service.leaveChannel('chan-uuid-1', BOB)).rejects.toMatchObject({
      statusCode: 404,
      code: 'NOT_MEMBER',
    });
  });

  it('throws 409 when sole owner tries to leave', async () => {
    vi.mocked(repo.findMember).mockResolvedValue(fakeOwnerMember);
    vi.mocked(repo.countOwners).mockResolvedValue(1);

    await expect(service.leaveChannel('chan-uuid-1', ALICE)).rejects.toMatchObject({
      statusCode: 409,
      code: 'SOLE_OWNER',
    });
  });

  it('allows owner to leave when there are other owners', async () => {
    vi.mocked(repo.findMember).mockResolvedValue(fakeOwnerMember);
    vi.mocked(repo.countOwners).mockResolvedValue(2);
    vi.mocked(repo.removeMember).mockResolvedValue(undefined);

    await service.leaveChannel('chan-uuid-1', ALICE);

    expect(vi.mocked(repo.removeMember)).toHaveBeenCalledWith('chan-uuid-1', 'user-uuid-1');
  });

  it('removes regular member without checking owner count', async () => {
    vi.mocked(repo.findMember).mockResolvedValue(fakeRegularMember);
    vi.mocked(repo.removeMember).mockResolvedValue(undefined);

    await service.leaveChannel('chan-uuid-1', BOB);

    expect(vi.mocked(repo.countOwners)).not.toHaveBeenCalled();
    expect(vi.mocked(repo.removeMember)).toHaveBeenCalledWith('chan-uuid-1', 'user-uuid-2');
  });
});

describe('ChannelService.deleteChannel', () => {
  let repo: ChannelRepository;
  let service: ChannelService;

  beforeEach(() => {
    repo = makeRepo();
    service = new ChannelService(repo);
  });

  it('throws 404 when user is not a member (channel not found from their perspective)', async () => {
    vi.mocked(repo.findMember).mockResolvedValue(null);

    await expect(
      service.deleteChannel('chan-uuid-1', BOB, SystemRole.USER),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws 403 when user is not the owner', async () => {
    vi.mocked(repo.findMember).mockResolvedValue(fakeRegularMember);

    await expect(
      service.deleteChannel('chan-uuid-1', BOB, SystemRole.USER),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('deletes the channel when user is owner', async () => {
    vi.mocked(repo.findMember).mockResolvedValue(fakeOwnerMember);
    vi.mocked(repo.findByIdWithStats).mockResolvedValue(fakeChannel);
    vi.mocked(repo.deleteChannel).mockResolvedValue(undefined);

    await service.deleteChannel('chan-uuid-1', ALICE, SystemRole.USER);

    expect(vi.mocked(repo.deleteChannel)).toHaveBeenCalledWith('chan-uuid-1');
  });

  it('MODERATOR can delete any channel without being a member', async () => {
    vi.mocked(repo.findByIdWithStats).mockResolvedValue(fakeChannel);
    vi.mocked(repo.deleteChannel).mockResolvedValue(undefined);

    await service.deleteChannel('chan-uuid-1', NON_MEMBER, SystemRole.MODERATOR);

    expect(vi.mocked(repo.findMember)).not.toHaveBeenCalled();
    expect(vi.mocked(repo.deleteChannel)).toHaveBeenCalledWith('chan-uuid-1');
  });

  it('MODERATOR: throws 404 when channel does not exist', async () => {
    vi.mocked(repo.findByIdWithStats).mockResolvedValue(null);

    await expect(
      service.deleteChannel('chan-uuid-1', NON_MEMBER, SystemRole.MODERATOR),
    ).rejects.toMatchObject({ statusCode: 404, code: 'CHANNEL_NOT_FOUND' });
  });

  it('ADMIN can delete any channel without being a member', async () => {
    vi.mocked(repo.findByIdWithStats).mockResolvedValue(fakeChannel);
    vi.mocked(repo.deleteChannel).mockResolvedValue(undefined);

    await service.deleteChannel('chan-uuid-1', ADMIN_ACTOR, SystemRole.ADMIN);

    expect(vi.mocked(repo.deleteChannel)).toHaveBeenCalledWith('chan-uuid-1');
  });
});
