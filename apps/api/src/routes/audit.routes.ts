import type { FastifyInstance } from 'fastify';
import { auditLogQuerySchema, PERMISSIONS } from '@pos/shared';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { auditService } from '../services/audit.service.js';

export async function auditRoutes(app: FastifyInstance) {
  app.get(
    '/audit-logs',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.AUDIT_VIEW)] },
    async (request, reply) => {
      const parsed = auditLogQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }

      return auditService.list({
        branchId: request.authUser!.branchId,
        ...parsed.data,
      });
    }
  );
}
