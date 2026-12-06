import type { FastifyInstance, FastifyReply } from 'fastify';
import { z } from 'zod';
import {
  adjustStockSchema,
  createLookupNameSchema,
  PERMISSIONS,
  upsertCustomerSchema,
  upsertProductSchema,
} from '@pos/shared';
import { authenticate, requirePermission } from '../middleware/auth.js';
import { catalogRepository } from '../repositories/catalog.repository.js';
import { catalogService, ServiceError } from '../services/catalog.service.js';

const productQuerySchema = z.object({
  q: z.string().trim().optional(),
  categoryId: z.string().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(40),
});

const uuidParamSchema = z.object({
  id: z.string().uuid('Invalid resource ID'),
});

function handleServiceError(err: unknown, reply: FastifyReply) {
  if (err instanceof ServiceError) {
    return reply.code(err.statusCode).send({ error: err.errorCode, message: err.message });
  }
  throw err;
}

export async function catalogRoutes(app: FastifyInstance) {
  app.get('/dashboard/summary', { preHandler: [authenticate] }, async (request) => {
    return catalogService.getDashboardSummary(request.authUser!.branchId);
  });

  app.get(
    '/categories',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.PRODUCTS_READ)] },
    async (request) => catalogRepository.listCategories(request.authUser!.branchId)
  );

  app.post(
    '/categories',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.PRODUCTS_WRITE)] },
    async (request, reply) => {
      const parsed = createLookupNameSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      try {
        const created = await catalogService.createCategory(
          request.authUser!.branchId,
          request.authUser!.sub,
          parsed.data.name,
          request.ip
        );
        return reply.code(201).send(created);
      } catch (err) {
        return handleServiceError(err, reply);
      }
    }
  );

  app.get(
    '/brands',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.PRODUCTS_READ)] },
    async (request) => catalogRepository.listBrands(request.authUser!.branchId)
  );

  app.post(
    '/brands',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.PRODUCTS_WRITE)] },
    async (request, reply) => {
      const parsed = createLookupNameSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      try {
        const created = await catalogService.createBrand(
          request.authUser!.branchId,
          request.authUser!.sub,
          parsed.data.name,
          request.ip
        );
        return reply.code(201).send(created);
      } catch (err) {
        return handleServiceError(err, reply);
      }
    }
  );

  app.get(
    '/units',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.PRODUCTS_READ)] },
    async (request) => catalogRepository.listUnits(request.authUser!.branchId)
  );

  app.get(
    '/locations',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.INVENTORY_READ)] },
    async (request) => catalogRepository.listLocations(request.authUser!.branchId)
  );

  app.get(
    '/customer-groups',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.CUSTOMERS_READ)] },
    async (request) => catalogRepository.listCustomerGroups(request.authUser!.branchId)
  );

  app.get(
    '/products/scan',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.PRODUCTS_READ)] },
    async (request, reply) => {
      const { code } = request.query as { code?: string };
      const trimmed = (code ?? '').trim();
      if (!trimmed) {
        return reply.code(400).send({ error: 'ValidationError', message: 'Barcode or SKU is required' });
      }
      try {
        return await catalogService.scanProduct(request.authUser!.branchId, trimmed);
      } catch (err) {
        return handleServiceError(err, reply);
      }
    }
  );

  app.get(
    '/products',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.PRODUCTS_READ)] },
    async (request, reply) => {
      const parsed = productQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      return catalogService.listProducts({
        branchId: request.authUser!.branchId,
        ...parsed.data,
      });
    }
  );

  app.post(
    '/products',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.PRODUCTS_WRITE)] },
    async (request, reply) => {
      const parsed = upsertProductSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      try {
        const created = await catalogService.createProduct(
          request.authUser!.branchId,
          request.authUser!.sub,
          parsed.data,
          request.ip
        );
        return reply.code(201).send(created);
      } catch (err) {
        return handleServiceError(err, reply);
      }
    }
  );

  app.put(
    '/products/:id',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.PRODUCTS_WRITE)] },
    async (request, reply) => {
      const params = uuidParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ error: 'ValidationError', message: 'Invalid product ID' });
      }
      const parsed = upsertProductSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      try {
        return await catalogService.updateProduct(
          params.data.id,
          request.authUser!.branchId,
          request.authUser!.sub,
          parsed.data,
          request.ip
        );
      } catch (err) {
        return handleServiceError(err, reply);
      }
    }
  );

  app.post(
    '/inventory/adjust',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.INVENTORY_ADJUST)] },
    async (request, reply) => {
      const parsed = adjustStockSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      try {
        return await catalogService.adjustStock(
          request.authUser!.branchId,
          request.authUser!.sub,
          parsed.data,
          request.ip
        );
      } catch (err) {
        return handleServiceError(err, reply);
      }
    }
  );

  app.get(
    '/customers',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.CUSTOMERS_READ)] },
    async (request) => catalogService.listCustomers(request.authUser!.branchId)
  );

  app.post(
    '/customers',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.CUSTOMERS_WRITE)] },
    async (request, reply) => {
      const parsed = upsertCustomerSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      try {
        const created = await catalogService.createCustomer(
          request.authUser!.branchId,
          request.authUser!.sub,
          parsed.data,
          request.ip
        );
        return reply.code(201).send(created);
      } catch (err) {
        return handleServiceError(err, reply);
      }
    }
  );

  app.put(
    '/customers/:id',
    { preHandler: [authenticate, requirePermission(PERMISSIONS.CUSTOMERS_WRITE)] },
    async (request, reply) => {
      const params = uuidParamSchema.safeParse(request.params);
      if (!params.success) {
        return reply.code(400).send({ error: 'ValidationError', message: 'Invalid customer ID' });
      }
      const parsed = upsertCustomerSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'ValidationError', details: parsed.error.flatten() });
      }
      try {
        return await catalogService.updateCustomer(
          params.data.id,
          request.authUser!.branchId,
          request.authUser!.sub,
          parsed.data,
          request.ip
        );
      } catch (err) {
        return handleServiceError(err, reply);
      }
    }
  );
}
