import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MessageService } from '../message.service';
import type { MessageRepository } from '../message.repository';
import { AppError } from '../../../shared/errors/AppError';
import { SystemRole } from '../../../shared/rbac/roles';
import type { Actor } from '../../../shared/types';
import type { MessageWithAuthor, MessageWithContext } from '../message.types';

const CHANNEL_ID = 'c0000000-0000-0000-0000-000000000001';
const MESSAGE_ID = 'm0000000-0000-0000-0000-000000000001';
const AUTHOR_ID = 'u0000000-0000-0000-0000-000000000001';
const OTHER_ID = 'u0000000-0000-0000-0000-000000000002';

const AUTHOR: Actor = { id: AUTHOR_ID, username: 'alice' };
const OTHER: Actor = { id: OTHER_ID, username: 'bob' };

const fakeMessage: MessageWithAuthor = {
  id: MESSAGE_ID,
  channelId: CHANNEL_ID,
  content: 'Hello world',
  editedAt: null,
  createdAt: new Date(),
  author: { id: AUTHOR_ID, username: 'alice' },
};

const fakeContext: MessageWithContext = {
  id: MESSAGE_ID,
  channelId: CHANNEL_ID,
  authorId: AUTHOR_ID,
  authorUsername: 'alice',
  content: 'Hello world',
  editedAt: null,
  createdAt: new Date(),
  viewerRole: 'member',
};

const makeRepo = (): MessageRepository =>
  ({
    findChannelAccess: vi.fn(),
    findAllInChannel: vi.fn(),
    create: vi.fn(),
    findByIdWithContext: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  }) as unknown as MessageRepository;

// ── listMessages ─────────────────────────────────────────────────────────────

describe('MessageService.listMessages', () => {
  let repo: MessageRepository;
  let service: MessageService;

  beforeEach(() => {
    repo = makeRepo();
    service = new MessageService(repo);
  });

  it('throws 404 when channel does not exist', async () => {
    vi.mocked(repo.findChannelAccess).mockResolvedValue(null);

    await expect(
      service.listMessages(CHANNEL_ID, AUTHOR_ID, { limit: 50, offset: 0 }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'CHANNEL_NOT_FOUND' });
  });

  it('throws 403 when user is not a channel member', async () => {
    vi.mocked(repo.findChannelAccess).mockResolvedValue({ channelId: CHANNEL_ID, memberRole: null });

    await expect(
      service.listMessages(CHANNEL_ID, OTHER_ID, { limit: 50, offset: 0 }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'NOT_MEMBER' });
  });

  it('returns paged messages for a member', async () => {
    vi.mocked(repo.findChannelAccess).mockResolvedValue({ channelId: CHANNEL_ID, memberRole: 'member' });
    const pagedResult = { messages: [fakeMessage], total: 1, limit: 50, offset: 0 };
    vi.mocked(repo.findAllInChannel).mockResolvedValue(pagedResult);

    const result = await service.listMessages(CHANNEL_ID, AUTHOR_ID, { limit: 50, offset: 0 });

    expect(result).toEqual(pagedResult);
    expect(vi.mocked(repo.findAllInChannel)).toHaveBeenCalledWith(CHANNEL_ID, 50, 0);
  });
});

// ── sendMessage ───────────────────────────────────────────────────────────────

describe('MessageService.sendMessage', () => {
  let repo: MessageRepository;
  let service: MessageService;

  beforeEach(() => {
    repo = makeRepo();
    service = new MessageService(repo);
  });

  it('throws 404 when channel does not exist', async () => {
    vi.mocked(repo.findChannelAccess).mockResolvedValue(null);

    await expect(
      service.sendMessage(CHANNEL_ID, AUTHOR, { content: 'hi' }),
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws 403 when sender is not a channel member', async () => {
    vi.mocked(repo.findChannelAccess).mockResolvedValue({ channelId: CHANNEL_ID, memberRole: null });

    await expect(
      service.sendMessage(CHANNEL_ID, OTHER, { content: 'hi' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'NOT_MEMBER' });
  });

  it('creates and returns the message on success', async () => {
    vi.mocked(repo.findChannelAccess).mockResolvedValue({ channelId: CHANNEL_ID, memberRole: 'member' });
    vi.mocked(repo.create).mockResolvedValue(fakeMessage);

    const result = await service.sendMessage(CHANNEL_ID, AUTHOR, { content: 'Hello world' });

    expect(vi.mocked(repo.create)).toHaveBeenCalledWith(CHANNEL_ID, AUTHOR_ID, 'Hello world');
    expect(result).toEqual(fakeMessage);
  });
});

// ── editMessage ───────────────────────────────────────────────────────────────

describe('MessageService.editMessage', () => {
  let repo: MessageRepository;
  let service: MessageService;

  beforeEach(() => {
    repo = makeRepo();
    service = new MessageService(repo);
  });

  it('throws 404 when message does not exist', async () => {
    vi.mocked(repo.findByIdWithContext).mockResolvedValue(null);

    await expect(
      service.editMessage(MESSAGE_ID, AUTHOR, { content: 'updated' }),
    ).rejects.toMatchObject({ statusCode: 404, code: 'MESSAGE_NOT_FOUND' });
  });

  it('throws 403 when editor is not the author', async () => {
    vi.mocked(repo.findByIdWithContext).mockResolvedValue({ ...fakeContext, viewerRole: 'member' });

    await expect(
      service.editMessage(MESSAGE_ID, OTHER, { content: 'updated' }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('updates and returns the message when editor is the author', async () => {
    const updated = { ...fakeMessage, content: 'updated', editedAt: new Date() };
    vi.mocked(repo.findByIdWithContext).mockResolvedValue({ ...fakeContext, authorId: AUTHOR_ID });
    vi.mocked(repo.update).mockResolvedValue(updated);

    const result = await service.editMessage(MESSAGE_ID, AUTHOR, { content: 'updated' });

    expect(vi.mocked(repo.update)).toHaveBeenCalledWith(MESSAGE_ID, 'updated');
    expect(result.content).toBe('updated');
  });
});

// ── deleteMessage ─────────────────────────────────────────────────────────────

describe('MessageService.deleteMessage', () => {
  let repo: MessageRepository;
  let service: MessageService;

  beforeEach(() => {
    repo = makeRepo();
    service = new MessageService(repo);
  });

  it('throws 404 when message does not exist', async () => {
    vi.mocked(repo.findByIdWithContext).mockResolvedValue(null);

    await expect(
      service.deleteMessage(MESSAGE_ID, AUTHOR, SystemRole.USER),
    ).rejects.toMatchObject({ statusCode: 404, code: 'MESSAGE_NOT_FOUND' });
  });

  it('throws 403 when user is neither the author nor a moderator', async () => {
    vi.mocked(repo.findByIdWithContext).mockResolvedValue({
      ...fakeContext,
      authorId: AUTHOR_ID,
      viewerRole: 'member',
    });

    await expect(
      service.deleteMessage(MESSAGE_ID, OTHER, SystemRole.USER),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('allows the author to delete their own message', async () => {
    vi.mocked(repo.findByIdWithContext).mockResolvedValue({ ...fakeContext, authorId: AUTHOR_ID, viewerRole: 'member' });
    vi.mocked(repo.delete).mockResolvedValue(undefined);

    await service.deleteMessage(MESSAGE_ID, AUTHOR, SystemRole.USER);

    expect(vi.mocked(repo.delete)).toHaveBeenCalledWith(MESSAGE_ID);
  });

  it('allows a channel owner to delete any message', async () => {
    vi.mocked(repo.findByIdWithContext).mockResolvedValue({ ...fakeContext, authorId: AUTHOR_ID, viewerRole: 'owner' });
    vi.mocked(repo.delete).mockResolvedValue(undefined);

    await service.deleteMessage(MESSAGE_ID, OTHER, SystemRole.USER);

    expect(vi.mocked(repo.delete)).toHaveBeenCalledWith(MESSAGE_ID);
  });

  it('allows a channel admin to delete any message', async () => {
    vi.mocked(repo.findByIdWithContext).mockResolvedValue({ ...fakeContext, authorId: AUTHOR_ID, viewerRole: 'admin' });
    vi.mocked(repo.delete).mockResolvedValue(undefined);

    await service.deleteMessage(MESSAGE_ID, OTHER, SystemRole.USER);

    expect(vi.mocked(repo.delete)).toHaveBeenCalledWith(MESSAGE_ID);
  });

  it('MODERATOR can delete any message (not author, not channel mod)', async () => {
    vi.mocked(repo.findByIdWithContext).mockResolvedValue({
      ...fakeContext,
      authorId: AUTHOR_ID,
      viewerRole: 'member',
    });
    vi.mocked(repo.delete).mockResolvedValue(undefined);

    await service.deleteMessage(MESSAGE_ID, OTHER, SystemRole.MODERATOR);

    expect(vi.mocked(repo.delete)).toHaveBeenCalledWith(MESSAGE_ID);
  });

  it('ADMIN can delete any message', async () => {
    vi.mocked(repo.findByIdWithContext).mockResolvedValue({
      ...fakeContext,
      authorId: AUTHOR_ID,
      viewerRole: 'member',
    });
    vi.mocked(repo.delete).mockResolvedValue(undefined);

    await service.deleteMessage(MESSAGE_ID, OTHER, SystemRole.ADMIN);

    expect(vi.mocked(repo.delete)).toHaveBeenCalledWith(MESSAGE_ID);
  });
});
