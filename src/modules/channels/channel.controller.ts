import { FastifyReply, FastifyRequest } from 'fastify';
import { SystemRole } from '../../shared/rbac/roles';
import { ChannelService } from './channel.service';
import { CreateChannelInput, ListChannelsQuery } from './channel.types';

export class ChannelController {
  constructor(private readonly service: ChannelService) {}

  list = async (
    req: FastifyRequest<{ Querystring: ListChannelsQuery }>,
    reply: FastifyReply,
  ) => {
    const result = await this.service.listChannels(req.user!.id, req.query);
    return reply.send(result);
  };

  create = async (
    req: FastifyRequest<{ Body: CreateChannelInput }>,
    reply: FastifyReply,
  ) => {
    const channel = await this.service.createChannel(req.user!, req.body);
    return reply.status(201).send(channel);
  };

  getOne = async (
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) => {
    const channel = await this.service.getChannel(req.params.id, req.user!.id);
    return reply.send(channel);
  };

  join = async (
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) => {
    await this.service.joinChannel(req.params.id, req.user!);
    return reply.status(204).send();
  };

  leave = async (
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) => {
    await this.service.leaveChannel(req.params.id, req.user!);
    return reply.status(204).send();
  };

  remove = async (
    req: FastifyRequest<{ Params: { id: string } }>,
    reply: FastifyReply,
  ) => {
    await this.service.deleteChannel(req.params.id, req.user!, req.user!.role as SystemRole);
    return reply.status(204).send();
  };
}
