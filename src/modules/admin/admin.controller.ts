import { FastifyReply, FastifyRequest } from 'fastify';
import { AdminService } from './admin.service';
import { ListAdminChannelsQuery, ListAdminUsersQuery } from './admin.types';

export class AdminController {
  constructor(private readonly service: AdminService) {}

  stats = async (_req: FastifyRequest, reply: FastifyReply) => {
    const stats = await this.service.getStats();
    return reply.send(stats);
  };

  listUsers = async (
    req: FastifyRequest<{ Querystring: ListAdminUsersQuery }>,
    reply: FastifyReply,
  ) => {
    const result = await this.service.listUsers(req.query);
    return reply.send(result);
  };

  listChannels = async (
    req: FastifyRequest<{ Querystring: ListAdminChannelsQuery }>,
    reply: FastifyReply,
  ) => {
    const result = await this.service.listChannels(req.query);
    return reply.send(result);
  };
}
