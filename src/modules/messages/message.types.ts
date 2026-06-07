export interface MessageRecord {
  id: string;
  channel_id: string;
  user_id: string;
  content: string;
  edited_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface MessageWithAuthor {
  id: string;
  channelId: string;
  content: string;
  editedAt: Date | null;
  createdAt: Date;
  author: {
    id: string;
    username: string;
  };
}

/** Internal enriched row used for authorization decisions */
export interface MessageWithContext {
  id: string;
  channelId: string;
  authorId: string;
  authorUsername: string;
  content: string;
  editedAt: Date | null;
  createdAt: Date;
  /** Role of the requesting user in this channel; null = not a member */
  viewerRole: string | null;
}

export interface SendMessageInput {
  content: string;
}

export interface EditMessageInput {
  content: string;
}

export interface ListMessagesQuery {
  limit: number;
  offset: number;
}

export interface PagedMessages {
  messages: MessageWithAuthor[];
  total: number;
  limit: number;
  offset: number;
}
