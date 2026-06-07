import { FastifyPluginAsync } from 'fastify';
import { db } from '../../config/database';
import { authenticate } from '../../shared/middleware/authenticate';
import { apiRateLimit } from '../../shared/middleware/rateLimit';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';
import {
  errorResponseSchema,
  loginBodySchema,
  refreshBodySchema,
  registerBodySchema,
  tokenResponseSchema,
  userResponseSchema,
} from './auth.schema';
import { LoginInput, RegisterInput } from './auth.types';

export const authRoutes: FastifyPluginAsync = async (app) => {
  const repo = new AuthRepository(db);
  const service = new AuthService(repo);
  const ctrl = new AuthController(service);

  app.post<{ Body: RegisterInput }>('/register', {
    preHandler: [apiRateLimit],
    schema: {
      tags: ['Auth'],
      summary: 'Register a new user',
      body: registerBodySchema,
      response: { 201: tokenResponseSchema, 409: errorResponseSchema },
    },
    handler: ctrl.register,
  });

  app.post<{ Body: LoginInput }>('/login', {
    preHandler: [apiRateLimit],
    schema: {
      tags: ['Auth'],
      summary: 'Login with email and password',
      body: loginBodySchema,
      response: { 200: tokenResponseSchema, 401: errorResponseSchema },
    },
    handler: ctrl.login,
  });

  app.post<{ Body: { refreshToken: string } }>('/refresh', {
    preHandler: [apiRateLimit],
    schema: {
      tags: ['Auth'],
      summary: 'Rotate refresh token and issue new access token',
      body: refreshBodySchema,
      response: { 200: tokenResponseSchema, 401: errorResponseSchema },
    },
    handler: ctrl.refresh,
  });

  app.post<{ Body: { refreshToken: string } }>('/logout', {
    preHandler: [apiRateLimit],
    schema: {
      tags: ['Auth'],
      summary: 'Invalidate refresh token',
      body: refreshBodySchema,
      response: { 204: { type: 'null' }, 401: errorResponseSchema },
    },
    handler: ctrl.logout,
  });

  app.get('/me', {
    preHandler: [authenticate, apiRateLimit],
    schema: {
      tags: ['Auth'],
      summary: 'Get current authenticated user',
      security: [{ bearerAuth: [] }],
      response: { 200: userResponseSchema, 401: errorResponseSchema },
    },
    handler: ctrl.me,
  });
};
