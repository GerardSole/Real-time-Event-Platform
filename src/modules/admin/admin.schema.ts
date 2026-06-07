import { SystemRole } from '../../shared/rbac/roles';

const systemRoles = Object.values(SystemRole);

export const listQuerySchema = {
  type: 'object',
  properties: {
    limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
    offset: { type: 'integer', minimum: 0, default: 0 },
  },
} as const;

export const listUsersQuerySchema = {
  type: 'object',
  properties: {
    limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
    offset: { type: 'integer', minimum: 0, default: 0 },
    role: { type: 'string', enum: systemRoles },
  },
} as const;

export const adminStatsResponseSchema = {
  type: 'object',
  properties: {
    totalUsers: { type: 'integer', description: 'Total registered users' },
    onlineUsers: { type: 'integer', description: 'Users with an active WebSocket session' },
    totalChannels: { type: 'integer', description: 'Total channels' },
    totalMessages: { type: 'integer', description: 'Total messages across all channels' },
    activeWsConnections: { type: 'integer', description: 'Active WebSocket connections on this instance' },
  },
  required: ['totalUsers', 'onlineUsers', 'totalChannels', 'totalMessages', 'activeWsConnections'],
};

export const adminUserResponseSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    email: { type: 'string', format: 'email' },
    username: { type: 'string' },
    role: { type: 'string' },
    createdAt: { type: 'string' },
  },
};

export const pagedAdminUsersResponseSchema = {
  type: 'object',
  properties: {
    users: { type: 'array', items: adminUserResponseSchema },
    total: { type: 'integer' },
    limit: { type: 'integer' },
    offset: { type: 'integer' },
  },
};

export const adminChannelResponseSchema = {
  type: 'object',
  properties: {
    id: { type: 'string', format: 'uuid' },
    name: { type: 'string' },
    description: { type: ['string', 'null'] },
    ownerId: { type: 'string', format: 'uuid' },
    isPublic: { type: 'boolean' },
    memberCount: { type: 'integer' },
    messageCount: { type: 'integer' },
    createdAt: { type: 'string' },
  },
};

export const pagedAdminChannelsResponseSchema = {
  type: 'object',
  properties: {
    channels: { type: 'array', items: adminChannelResponseSchema },
    total: { type: 'integer' },
    limit: { type: 'integer' },
    offset: { type: 'integer' },
  },
};

export const errorResponseSchema = {
  type: 'object',
  properties: {
    error: { type: 'string' },
    message: { type: 'string' },
  },
};
