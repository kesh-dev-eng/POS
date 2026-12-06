import type { FastifyInstance } from 'fastify';
import { createSaleSchema, PERMISSIONS, revenuePeriodSchema } from '@pos/shared';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { ServiceError } from '../services/catalog.service.js';
import { salesService } from '../services/sales.service.js';

export async function salesRoutes(app: FastifyInstance) {
  app.post(
    '/sales',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.POS_CHECKOUT)] },
    async (request, reply) => {
      const parsed = createSaleSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      try {
        const result = await salesService.createSale(
          request.authUser!.branchId,
          request.authUser!.sub,
          parsed.data,
          request.ip
        );
        return reply.code(201).send(result);
      } catch (err) {
        if (err instanceof ServiceError) {
          return reply.code(err.statusCode).send({ error: err.errorCode, message: err.message });
        }
        throw err;
      }
    }
  );

  app.get(
    '/reports/revenue',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.REPORTS_VIEW)] },
    async (request, reply) => {
      const { period } = request.query as { period?: string };
      const parsed = revenuePeriodSchema.safeParse(period);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', message: 'Invalid period (daily, weekly, monthly, yearly)' });
      }

      return salesService.getRevenueReport(request.authUser!.branchId, parsed.data);
    }
  );
}
