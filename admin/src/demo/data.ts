import type { AdminStats, AdminUser, AdminChannel, AuditLog, UsersResponse, ChannelsResponse, AuditLogsResponse } from '../types';
import type { LiveMetrics } from '../api/prometheus';

export const isDemoMode = (): boolean => localStorage.getItem('rtep_demo') === 'true';
export const enterDemo  = (): void   => localStorage.setItem('rtep_demo', 'true');
export const exitDemo   = (): void   => localStorage.removeItem('rtep_demo');

// ── Static data ────────────────────────────────────────────────────────────────

const USERS: AdminUser[] = [
  { id: '1', email: 'alice@acme.dev',  username: 'alice',  role: 'admin',     createdAt: '2025-01-15T10:00:00Z' },
  { id: '2', email: 'bob@acme.dev',    username: 'bob',    role: 'moderator', createdAt: '2025-02-20T14:30:00Z' },
  { id: '3', email: 'carol@acme.dev',  username: 'carol',  role: 'moderator', createdAt: '2025-03-05T09:15:00Z' },
  { id: '4', email: 'dave@acme.dev',   username: 'dave',   role: 'user',      createdAt: '2025-03-10T16:45:00Z' },
  { id: '5', email: 'eve@acme.dev',    username: 'eve',    role: 'user',      createdAt: '2025-03-15T11:20:00Z' },
  { id: '6', email: 'frank@acme.dev',  username: 'frank',  role: 'user',      createdAt: '2025-04-01T08:00:00Z' },
  { id: '7', email: 'grace@acme.dev',  username: 'grace',  role: 'user',      createdAt: '2025-04-10T13:00:00Z' },
  { id: '8', email: 'henry@acme.dev',  username: 'henry',  role: 'user',      createdAt: '2025-04-20T17:30:00Z' },
  { id: '9', email: 'iris@acme.dev',   username: 'iris',   role: 'user',      createdAt: '2025-05-01T10:10:00Z' },
  { id: '10', email: 'jack@acme.dev',  username: 'jack',   role: 'user',      createdAt: '2025-05-15T12:00:00Z' },
];

const CHANNELS: AdminChannel[] = [
  { id: '1', name: 'general',       description: 'General discussion',        ownerId: '1', isPublic: true,  memberCount: 10, messageCount: 2841, createdAt: '2025-01-15T10:05:00Z' },
  { id: '2', name: 'announcements', description: 'Platform announcements',    ownerId: '1', isPublic: true,  memberCount: 10, messageCount: 128,  createdAt: '2025-01-15T10:10:00Z' },
  { id: '3', name: 'engineering',   description: 'Engineering team',          ownerId: '2', isPublic: true,  memberCount: 6,  messageCount: 1437, createdAt: '2025-02-01T09:00:00Z' },
  { id: '4', name: 'design',        description: 'Design and UX',             ownerId: '3', isPublic: true,  memberCount: 4,  messageCount: 893,  createdAt: '2025-02-15T14:00:00Z' },
  { id: '5', name: 'random',        description: 'Off-topic and fun',         ownerId: '1', isPublic: true,  memberCount: 9,  messageCount: 3214, createdAt: '2025-03-01T10:00:00Z' },
  { id: '6', name: 'ops-alerts',    description: 'Operations alerts',         ownerId: '2', isPublic: false, memberCount: 3,  messageCount: 412,  createdAt: '2025-03-10T08:00:00Z' },
  { id: '7', name: 'hiring',        description: 'Recruiting pipeline',       ownerId: '1', isPublic: false, memberCount: 2,  messageCount: 97,   createdAt: '2025-04-01T09:30:00Z' },
  { id: '8', name: 'backend',       description: 'Backend architecture',      ownerId: '2', isPublic: true,  memberCount: 5,  messageCount: 756,  createdAt: '2025-04-15T11:00:00Z' },
];

const EVENT_TYPES = [
  'message.created', 'message.created', 'message.created',
  'message.edited', 'message.deleted',
  'user.joined_channel', 'user.left_channel',
  'channel.created', 'channel.deleted',
] as const;

const ACTORS = [
  { id: '1', username: 'alice' },
  { id: '2', username: 'bob' },
  { id: '3', username: 'carol' },
  { id: '4', username: 'dave' },
];

const AUDIT_LOGS: AuditLog[] = Array.from({ length: 24 }, (_, i) => {
  const actor     = ACTORS[i % ACTORS.length];
  const eventType = EVENT_TYPES[i % EVENT_TYPES.length];
  const channel   = CHANNELS[i % CHANNELS.length];
  const isMsg     = eventType.startsWith('message.');
  return {
    id:            String(i + 1),
    eventType,
    actorId:       actor.id,
    actorUsername: actor.username,
    channelId:     channel.id,
    messageId:     isMsg ? String(1000 + i) : null,
    metadata:      null,
    createdAt:     new Date(Date.now() - i * 8 * 60 * 1000).toISOString(),
  };
});

// ── Mock query functions ───────────────────────────────────────────────────────

export function mockStats(): AdminStats {
  return { totalUsers: 10, onlineUsers: 3, totalChannels: 8, totalMessages: 9778, activeWsConnections: 3 };
}

export function mockUsers(params: { limit: number; offset: number; role?: string }): UsersResponse {
  const rows = params.role ? USERS.filter((u) => u.role === params.role) : USERS;
  return { users: rows.slice(params.offset, params.offset + params.limit), total: rows.length, limit: params.limit, offset: params.offset };
}

export function mockChannels(params: { limit: number; offset: number }): ChannelsResponse {
  return { channels: CHANNELS.slice(params.offset, params.offset + params.limit), total: CHANNELS.length, limit: params.limit, offset: params.offset };
}

export function mockAuditLogs(params: { limit: number; offset: number; eventType?: string }): AuditLogsResponse {
  const rows = params.eventType ? AUDIT_LOGS.filter((l) => l.eventType === params.eventType) : AUDIT_LOGS;
  return { logs: rows.slice(params.offset, params.offset + params.limit), total: rows.length, limit: params.limit, offset: params.offset };
}

export function mockLiveMetrics(): LiveMetrics {
  const jitter = (base: number, pct: number) => base + base * (Math.random() - 0.5) * pct;
  return {
    requestRate:  jitter(14.3,  0.3),
    p95Latency:   jitter(0.042, 0.4),
    errorRate:    jitter(0.18,  0.5),
    messageRate:  jitter(0.9,   0.6),
  };
}
