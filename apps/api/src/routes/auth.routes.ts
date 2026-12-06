import type { FastifyInstance } from 'fastify';
import { loginSchema, pinLoginSchema, refreshTokenSchema } from '@pos/shared';
import { authenticate } from '../middleware/auth.js';
import { AuthError, authService } from '../services/auth.service.js';

export async function authRoutes(app: FastifyInstance) {
  app.post(
    '/auth/login',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      const parsed = loginSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }

      try {
        const result = await authService.loginWithPassword(
          parsed.data.username,
          parsed.data.password,
          request.ip
        );
        return result;
      } catch (err) {
        if (err instanceof AuthError) {
          return reply.code(err.statusCode).send({ error: 'AuthError', message: err.message });
        }
        throw err;
      }
    }
  );

  app.post(
    '/auth/pin-login',
    {
      config: {
        rateLimit: {
          max: 10,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
      const parsed = pinLoginSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }

      try {
        const result = await authService.loginWithPin(
          parsed.data.username,
          parsed.data.pin,
          request.ip
        );
        return result;
      } catch (err) {
        if (err instanceof AuthError) {
          return reply.code(err.statusCode).send({ error: 'AuthError', message: err.message });
        }
        throw err;
      }
    }
  );

  app.post(
    '/auth/refresh',
    {
      config: {
        rateLimit: {
          max: 20,
          timeWindow: '1 minute',
        },
      },
    },
    async (request, reply) => {
    const parsed = refreshTokenSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
    }

    try {
      return await authService.refresh(parsed.data.refreshToken);
    } catch (err) {
      if (err instanceof AuthError) {
        return reply.code(err.statusCode).send({ error: 'AuthError', message: err.message });
      }
      throw err;
    }
  });

  app.post('/auth/logout', async (request, reply) => {
    const parsed = refreshTokenSchema.safeParse(request.body);
    if (parsed.success) {
      await authService.logout(parsed.data.refreshToken);
    }
    return reply.code(204).send();
  });

  app.get('/auth/me', { preHandler: [authenticate] }, async (request, reply) => {
    try {
      return await authService.getMe(request.authUser!.sub);
    } catch (err) {
      if (err instanceof AuthError) {
        return reply.code(err.statusCode).send({ error: 'AuthError', message: err.message });
      }
      throw err;
    }
  });
}
