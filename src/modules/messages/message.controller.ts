import { FastifyReply, FastifyRequest } from 'fastify';
import { SystemRole } from '../../shared/rbac/roles';
import { MessageService } from './message.service';
import { EditMessageInput, ListMessagesQuery, SendMessageInput } from './message.types';

export class MessageController {
  constructor(private readonly service: MessageService) {}

  list = async (
    req: FastifyRequest<{ Params: { channelId: string }; Querystring: ListMessagesQuery }>,
    reply: FastifyReply,
  ) => {
    const result = await this.service.listMessages(req.params.channelId, req.user!.id, req.query);
    return reply.send(result);
  };

  send = async (
    req: FastifyRequest<{ Params: { channelId: string }; Body: SendMessageInput }>,
    reply: FastifyReply,
  ) => {
    const message = await this.service.sendMessage(req.params.channelId, req.user!, req.body);
    return reply.status(201).send(message);
  };

  edit = async (
    req: FastifyRequest<{ Params: { id: string }; Body: EditMessageInput }>,
    reply: FastifyReply,
  ) => {
    const message = await this.service.editMessage(req.params.id, req.user!, req.body);
    return reply.send(message);
  };

  remove = async (
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) => {
    await this.service.deleteMessage(req.params.id, req.user!, req.user!.role as SystemRole);
    return reply.status(204).send();
  };
}
