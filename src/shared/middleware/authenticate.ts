import jwt from 'jsonwebtoken';
import { FastifyReply, FastifyRequest } from 'fastify';
import { env } from '../../config/env';
import { AppError } from '../errors/AppError';
import type { JwtPayload } from '../../modules/auth/auth.types';

export async function authenticate(req: FastifyRequest, reply: FastifyReply) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Missing bearer token' });
  }

  try {
    const payload = jwt.verify(authHeader.slice(7), env.JWT_SECRET) as JwtPayload;
    req.user = { id: payload.sub, email: payload.email, username: payload.username, role: payload.role ?? 'user' };
  } catch {
    throw new AppError(401, 'Invalid or expired token', 'INVALID_TOKEN');
  }
}
