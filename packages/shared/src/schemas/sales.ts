import { z } from 'zod';

export const createSaleItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
});

export const createSaleSchema = z.object({
  idempotencyKey: z.string().uuid(),
  customerId: z.string().uuid().optional().nullable(),
  paymentMethod: z.enum(['CASH', 'CARD', 'BANK_TRANSFER', 'CHEQUE', 'STORE_CREDIT', 'CUSTOMER_ACCOUNT']).default('CASH'),
  tenderedMinor: z.coerce.number().int().min(0),
  notes: z.string().max(300).optional(),
  items: z.array(createSaleItemSchema).min(1, 'Cart cannot be empty'),
});

export type CreateSaleInput = z.infer<typeof createSaleSchema>;

export const revenuePeriodSchema = z.enum(['daily', 'weekly', 'monthly', 'yearly']).default('daily');
export type RevenuePeriod = z.infer<typeof revenuePeriodSchema>;
