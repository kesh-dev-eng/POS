import { z } from 'zod';

export const storeSettingsSchema = z.object({
  storeName: z.string().trim().min(1, 'Store name is required').max(120),
  storeAddress: z.string().max(300).optional().default(''),
  storePhone: z.string().max(40).optional().default(''),
  storeTaxNumber: z.string().max(60).optional().default(''),
  currency: z.string().trim().min(3).max(3).default('LKR'),
  currencyDecimals: z.number().int().min(0).max(3).default(2),
  timezone: z.string().trim().min(1).default('UTC'),
  taxInclusive: z.boolean().default(false),
  defaultTaxRatePercent: z.number().min(0).max(100).default(0),
  cashierMaxDiscountPercent: z.number().min(0).max(100).default(5),
  receiptHeader: z.string().max(500).optional().default(''),
  receiptFooter: z.string().max(500).optional().default('Thank you for your business!'),
  roundingMode: z.enum(['NONE', 'NEAREST_5', 'NEAREST_10']).default('NONE'),
});

export type StoreSettingsInput = z.infer<typeof storeSettingsSchema>;

export interface StoreSettingsDto extends StoreSettingsInput {
  id: string;
  branchId: string;
  updatedAt: string;
}

export const auditLogQuerySchema = z.object({
  action: z.string().optional(),
  entityType: z.string().optional(),
  userId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
