export interface AdminStats {
  totalUsers: number;
  onlineUsers: number;
  totalChannels: number;
  totalMessages: number;
  activeWsConnections: number;
}

export interface AdminUser {
  id: string;
  email: string;
  username: string;
  role: string;
  createdAt: string;
}

export interface AdminChannel {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  isPublic: boolean;
  memberCount: number;
  messageCount: number;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  eventType: string;
  actorId: string;
  actorUsername: string;
  channelId: string | null;
  messageId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface UsersResponse {
  users: AdminUser[];
  total: number;
  limit: number;
  offset: number;
}

export interface ChannelsResponse {
  channels: AdminChannel[];
  total: number;
  limit: number;
  offset: number;
}

export interface AuditLogsResponse {
  logs: AuditLog[];
  total: number;
  limit: number;
  offset: number;
}
