import { FastifyReply, FastifyRequest } from 'fastify';
import { hasPermission, Permission, SystemRole } from '../rbac/roles';

export function requirePermission(...permissions: Permission[]) {
  return async (req: FastifyRequest, reply: FastifyReply) => {
    const user = req.user;
    if (!user) {
      return reply.status(401).send({ error: 'UNAUTHORIZED', message: 'Authentication required' });
    }
    const role = user.role as SystemRole;
    const allowed = permissions.every((p) => hasPermission(role, p));
    if (!allowed) {
      return reply.status(403).send({ error: 'FORBIDDEN', message: 'Insufficient permissions' });
    }
  };
}
