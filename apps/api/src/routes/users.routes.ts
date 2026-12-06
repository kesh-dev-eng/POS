import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createUserSchema, PERMISSIONS, updateUserSchema } from '@pos/shared';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { ServiceError } from '../services/catalog.service.js';
import { userService } from '../services/user.service.js';

const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid user ID'),
});

export async function usersRoutes(app: FastifyInstance) {
  app.get(
    '/roles',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.USERS_READ)] },
    async (request) => userService.listRoles(request.authUser!.branchId)
  );

  app.get(
    '/permissions',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.USERS_READ)] },
    async (request) => userService.listPermissions(request.authUser!.branchId)
  );

  app.get(
    '/users',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.USERS_READ)] },
    async (request) => userService.listUsers(request.authUser!.branchId)
  );

  app.post(
    '/users',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.USERS_MANAGE)] },
    async (request, reply) => {
      const parsed = createUserSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      try {
        const created = await userService.createUser(
          request.authUser!.branchId,
          request.authUser!.sub,
          parsed.data,
          request.ip
        );
        return reply.code(201).send(created);
      } catch (err) {
        if (err instanceof ServiceError) {
          return reply.code(err.statusCode).send({ error: err.errorCode, message: err.message });
        }
        throw err;
      }
    }
  );

  app.put(
    '/users/:id',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.USERS_MANAGE)] },
    async (request, reply) => {
      const params = uuidParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ error: 'ValidationError', message: 'Invalid user ID' });
      }
      const parsed = updateUserSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      try {
        return await userService.updateUser(
          params.data.id,
          request.authUser!.branchId,
          request.authUser!.sub,
          parsed.data,
          request.ip
        );
      } catch (err) {
        if (err instanceof ServiceError) {
          return reply.code(err.statusCode).send({ error: err.errorCode, message: err.message });
        }
        throw err;
      }
    }
  );

  app.delete(
    '/users/:id',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.USERS_MANAGE)] },
    async (request, reply) => {
      const params = uuidParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ error: 'ValidationError', message: 'Invalid user ID' });
      }
      try {
        await userService.deleteUser(
          params.data.id,
          request.authUser!.branchId,
          request.authUser!.sub,
          request.ip
        );
        return reply.code(204).send();
      } catch (err) {
        if (err instanceof ServiceError) {
          return reply.code(err.statusCode).send({ error: err.errorCode, message: err.message });
        }
        throw err;
      }
    }
  );
}
