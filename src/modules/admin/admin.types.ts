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
  createdAt: Date;
}

export interface AdminChannel {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  isPublic: boolean;
  memberCount: number;
  messageCount: number;
  createdAt: Date;
}

export interface ListAdminUsersQuery {
  limit: number;
  offset: number;
  role?: string;
}

export interface ListAdminChannelsQuery {
  limit: number;
  offset: number;
}

export interface PagedAdminUsers {
  users: AdminUser[];
  total: number;
  limit: number;
  offset: number;
}

export interface PagedAdminChannels {
  channels: AdminChannel[];
  total: number;
  limit: number;
  offset: number;
}
