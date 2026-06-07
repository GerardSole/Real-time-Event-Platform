import { describe, it, expect, vi } from 'vitest';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { Permission } from '../../rbac/roles';
import { requirePermission } from '../requirePermission';

function makeReply() {
  const reply = { status: vi.fn(), send: vi.fn() };
  reply.status.mockReturnValue(reply);
  return reply as unknown as FastifyReply;
}

function makeReq(role: string): FastifyRequest {
  return {
    user: { id: 'u1', email: 'a@a.com', username: 'alice', role },
  } as unknown as FastifyRequest;
}

function makeUnauthReq(): FastifyRequest {
  return { user: undefined } as unknown as FastifyRequest;
}

describe('requirePermission middleware', () => {
  // ── unauthenticated ──────────────────────────────────────────────────────────

  it('returns 401 when req.user is not set', async () => {
    const reply = makeReply();
    await requirePermission(Permission.SEND_MESSAGE)(makeUnauthReq(), reply);
    expect(reply.status).toHaveBeenCalledWith(401);
    expect(reply.send).toHaveBeenCalledWith(expect.objectContaining({ error: 'UNAUTHORIZED' }));
  });

  // ── USER ──────────────────────────────────────────────────────────────────────

  it('passes for USER with send:message', async () => {
    const reply = makeReply();
    await requirePermission(Permission.SEND_MESSAGE)(makeReq('user'), reply);
    expect(reply.status).not.toHaveBeenCalled();
    expect(reply.send).not.toHaveBeenCalled();
  });

  it('passes for USER with join:channel', async () => {
    const reply = makeReply();
    await requirePermission(Permission.JOIN_CHANNEL)(makeReq('user'), reply);
    expect(reply.status).not.toHaveBeenCalled();
  });

  it('returns 403 for USER with delete:message', async () => {
    const reply = makeReply();
    await requirePermission(Permission.DELETE_MESSAGE)(makeReq('user'), reply);
    expect(reply.status).toHaveBeenCalledWith(403);
    expect(reply.send).toHaveBeenCalledWith(expect.objectContaining({ error: 'FORBIDDEN' }));
  });

  it('returns 403 for USER with moderate:channel', async () => {
    const reply = makeReply();
    await requirePermission(Permission.MODERATE_CHANNEL)(makeReq('user'), reply);
    expect(reply.status).toHaveBeenCalledWith(403);
  });

  // ── MODERATOR ─────────────────────────────────────────────────────────────────

  it('passes for MODERATOR with delete:message', async () => {
    const reply = makeReply();
    await requirePermission(Permission.DELETE_MESSAGE)(makeReq('moderator'), reply);
    expect(reply.status).not.toHaveBeenCalled();
  });

  it('passes for MODERATOR with moderate:channel', async () => {
    const reply = makeReply();
    await requirePermission(Permission.MODERATE_CHANNEL)(makeReq('moderator'), reply);
    expect(reply.status).not.toHaveBeenCalled();
  });

  // ── ADMIN ─────────────────────────────────────────────────────────────────────

  it('passes for ADMIN with any permission', async () => {
    for (const perm of Object.values(Permission)) {
      const reply = makeReply();
      await requirePermission(perm)(makeReq('admin'), reply);
      expect(reply.status).not.toHaveBeenCalled();
    }
  });

  // ── multiple permissions ───────────────────────────────────────────────────────

  it('passes when user has all required permissions', async () => {
    const reply = makeReply();
    await requirePermission(Permission.SEND_MESSAGE, Permission.JOIN_CHANNEL)(makeReq('user'), reply);
    expect(reply.status).not.toHaveBeenCalled();
  });

  it('returns 403 when user is missing any required permission', async () => {
    const reply = makeReply();
    await requirePermission(Permission.SEND_MESSAGE, Permission.DELETE_MESSAGE)(makeReq('user'), reply);
    expect(reply.status).toHaveBeenCalledWith(403);
  });
});
