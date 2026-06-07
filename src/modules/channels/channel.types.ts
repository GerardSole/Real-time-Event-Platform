export type MemberRole = 'owner' | 'admin' | 'member';

export interface ChannelRecord {
  id: string;
  name: string;
  description: string | null;
  owner_id: string;
  is_public: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface ChannelMemberRecord {
  channel_id: string;
  user_id: string;
  role: MemberRole;
  joined_at: Date;
}

export interface ChannelWithStats {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  isPublic: boolean;
  memberCount: number;
  isMember: boolean;
  createdAt: Date;
}

export interface CreateChannelInput {
  name: string;
  description?: string;
  isPublic?: boolean;
}

export interface ListChannelsQuery {
  limit: number;
  offset: number;
}

export interface PagedChannels {
  channels: ChannelWithStats[];
  total: number;
  limit: number;
  offset: number;
}
