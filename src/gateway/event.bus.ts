import EventEmitter from 'events';
import type {
  EventName,
  EventPayloadMap,
  MessageCreatedPayload,
  MessageUpdatedPayload,
  MessageDeletedPayload,
} from './socket.types';

export class EventBus extends EventEmitter {
  publish<E extends EventName>(event: E, payload: EventPayloadMap[E]): void {
    this.emit(event, payload);
  }

  on(event: 'message.created', listener: (payload: MessageCreatedPayload) => void): this;
  on(event: 'message.updated', listener: (payload: MessageUpdatedPayload) => void): this;
  on(event: 'message.deleted', listener: (payload: MessageDeletedPayload) => void): this;
  on(event: string, listener: (...args: any[]) => void): this {
    return super.on(event, listener);
  }
}

// Singleton — swap the body of publish() to redis.publish() for multi-instance scaling
export const eventBus = new EventBus();
