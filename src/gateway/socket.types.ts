export interface MessageCreatedPayload {
  id: string;
  channelId: string;
  content: string;
  editedAt: string | null;
  createdAt: string;
  author: { id: string; username: string };
}

export interface MessageUpdatedPayload {
  id: string;
  channelId: string;
  content: string;
  editedAt: string;
}

export interface MessageDeletedPayload {
  id: string;
  channelId: string;
}

export type EventPayloadMap = {
  'message.created': MessageCreatedPayload;
  'message.updated': MessageUpdatedPayload;
  'message.deleted': MessageDeletedPayload;
};

export type EventName = keyof EventPayloadMap;

export interface ClientToServerEvents {
  'channel.join': (channelId: string) => void;
  'channel.leave': (channelId: string) => void;
}

export interface ServerToClientEvents {
  'message.created': (payload: MessageCreatedPayload) => void;
  'message.updated': (payload: MessageUpdatedPayload) => void;
  'message.deleted': (payload: MessageDeletedPayload) => void;
}

export interface SocketUserData {
  user: { id: string; email: string; username: string; role: string };
}
