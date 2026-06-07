import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AuditLogService } from '../audit.service';
import type { AuditLogRepository } from '../audit.repository';
import { AuditEventType } from '../audit.types';
import type { AuditLog, CreateAuditLogInput, PagedAuditLogs } from '../audit.types';

const makeRepo = (): AuditLogRepository =>
  ({
    create: vi.fn(),
    findAll: vi.fn(),
  }) as unknown as AuditLogRepository;

const baseInput: CreateAuditLogInput = {
  eventType: AuditEventType.CHANNEL_CREATED,
  actorId: 'u-001',
  actorUsername: 'alice',
  channelId: 'c-001',
  metadata: { channelName: 'general' },
};

const fakeLog: AuditLog = {
  id: 'log-001',
  eventType: AuditEventType.CHANNEL_CREATED,
  actorId: 'u-001',
  actorUsername: 'alice',
  channelId: 'c-001',
  messageId: null,
  metadata: { channelName: 'general' },
  createdAt: new Date(),
};

describe('AuditLogService.log', () => {
  let repo: AuditLogRepository;
  let service: AuditLogService;

  beforeEach(() => {
    repo = makeRepo();
    service = new AuditLogService(repo);
  });

  it('calls repo.create with the provided input', async () => {
    vi.mocked(repo.create).mockResolvedValue(fakeLog);

    await service.log(baseInput);

    expect(vi.mocked(repo.create)).toHaveBeenCalledWith(baseInput);
  });

  it('does not throw when repo.create rejects (non-fatal)', async () => {
    vi.mocked(repo.create).mockRejectedValue(new Error('DB down'));

    await expect(service.log(baseInput)).resolves.toBeUndefined();
  });

  it('swallows the error silently — repo.create called once', async () => {
    vi.mocked(repo.create).mockRejectedValue(new Error('network error'));

    await service.log(baseInput);

    expect(vi.mocked(repo.create)).toHaveBeenCalledTimes(1);
  });
});

describe('AuditLogService.query', () => {
  let repo: AuditLogRepository;
  let service: AuditLogService;

  beforeEach(() => {
    repo = makeRepo();
    service = new AuditLogService(repo);
  });

  it('delegates to repo.findAll and returns the result', async () => {
    const pagedResult: PagedAuditLogs = {
      logs: [fakeLog],
      total: 1,
      limit: 20,
      offset: 0,
    };
    vi.mocked(repo.findAll).mockResolvedValue(pagedResult);

    const query = { limit: 20, offset: 0 };
    const result = await service.query(query);

    expect(vi.mocked(repo.findAll)).toHaveBeenCalledWith(query);
    expect(result).toEqual(pagedResult);
  });

  it('passes filters through to repo.findAll', async () => {
    vi.mocked(repo.findAll).mockResolvedValue({ logs: [], total: 0, limit: 10, offset: 5 });

    const query = {
      eventType: AuditEventType.MESSAGE_DELETED,
      actorId: 'u-001',
      channelId: 'c-001',
      from: '2024-01-01T00:00:00Z',
      to: '2024-12-31T23:59:59Z',
      limit: 10,
      offset: 5,
    };
    await service.query(query);

    expect(vi.mocked(repo.findAll)).toHaveBeenCalledWith(query);
  });
});
