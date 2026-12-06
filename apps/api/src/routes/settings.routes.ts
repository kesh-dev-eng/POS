import type { FastifyInstance } from 'fastify';
import { PERMISSIONS, storeSettingsSchema } from '@pos/shared';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { settingsService } from '../services/settings.service.js';

export async function settingsRoutes(app: FastifyInstance) {
  app.get(
    '/settings',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.SETTINGS_READ)] },
    async (request) => {
      return settingsService.getSettings(request.authUser!.branchId);
    }
  );

  app.put(
    '/settings',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.SETTINGS_MANAGE)] },
    async (request, reply) => {
      const parsed = storeSettingsSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }

      return settingsService.updateSettings(
        request.authUser!.branchId,
        request.authUser!.sub,
        parsed.data,
        request.ip
      );
    }
  );
}
