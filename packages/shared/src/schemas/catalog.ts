import { z } from 'zod';

export const upsertProductSchema = z.object({
  sku: z.string().trim().min(1, 'SKU is required').max(64),
  name: z.string().trim().min(2, 'Product name is required').max(180),
  barcode: z.string().trim().max(64).optional().default(''),
  categoryId: z.string().optional().nullable(),
  brandId: z.string().optional().nullable(),
  baseUnitId: z.string().min(1, 'Base unit is required'),
  taxRatePercent: z.coerce.number().min(0).max(100).default(0),
  costMinor: z.coerce.number().int().min(0),
  retailPriceMinor: z.coerce.number().int().min(0),
  reorderLevel: z.coerce.number().min(0).default(0),
  initialStock: z.coerce.number().min(0).optional().default(0),
  isActive: z.boolean().default(true),
});

export type UpsertProductInput = z.infer<typeof upsertProductSchema>;

export const adjustStockSchema = z.object({
  productId: z.string().min(1),
  locationId: z.string().min(1),
  quantityDelta: z.coerce.number().refine((v) => v !== 0, 'Adjustment cannot be zero'),
  reason: z.string().trim().min(2, 'Reason is required').max(200),
});

export type AdjustStockInput = z.infer<typeof adjustStockSchema>;

export const upsertCustomerSchema = z.object({
  code: z.string().trim().min(2, 'Account code is required').max(40),
  name: z.string().trim().min(2, 'Customer name is required').max(120),
  phone: z.string().trim().max(40).optional().default(''),
  email: z.string().email('Invalid email').optional().or(z.literal('')),
  address: z.string().trim().max(250).optional().default(''),
  taxNumber: z.string().trim().max(60).optional().default(''),
  customerGroupId: z.string().optional().nullable(),
  creditLimitMinor: z.coerce.number().int().min(0).default(0),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(0),
});

export type UpsertCustomerInput = z.infer<typeof upsertCustomerSchema>;

export const createLookupNameSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(100),
});

export type CreateLookupNameInput = z.infer<typeof createLookupNameSchema>;
