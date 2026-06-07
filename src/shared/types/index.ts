export interface PaginationQuery {
  limit?: number;
  offset?: number;
}

export interface ApiResponse<T> {
  data: T;
  meta?: Record<string, unknown>;
}

export interface Actor {
  id: string;
  username: string;
}

export interface AuthenticatedUser extends Actor {
  email: string;
  role: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    user?: AuthenticatedUser;
  }
}
