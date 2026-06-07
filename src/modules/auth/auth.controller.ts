import { FastifyReply, FastifyRequest } from 'fastify';
import { AuthService } from './auth.service';
import { LoginInput, RegisterInput } from './auth.types';

export class AuthController {
  constructor(private readonly service: AuthService) {}

  register = async (req: FastifyRequest<{ Body: RegisterInput }>, reply: FastifyReply) => {
    const tokens = await this.service.register(req.body);
    return reply.status(201).send(tokens);
  };

  login = async (req: FastifyRequest<{ Body: LoginInput }>, reply: FastifyReply) => {
    const tokens = await this.service.login(req.body);
    return reply.send(tokens);
  };

  refresh = async (
    req: FastifyRequest<{ Body: { refreshToken: string } }>,
    reply: FastifyReply,
  ) => {
    const tokens = await this.service.refresh(req.body.refreshToken);
    return reply.send(tokens);
  };

  logout = async (
    req: FastifyRequest<{ Body: { refreshToken: string } }>,
    reply: FastifyReply,
  ) => {
    await this.service.logout(req.body.refreshToken);
    return reply.status(204).send();
  };

  me = async (req: FastifyRequest, reply: FastifyReply) => {
    const { id, email, username, role } = req.user!;
    return reply.send({ id, email, username, role });
  };
}
