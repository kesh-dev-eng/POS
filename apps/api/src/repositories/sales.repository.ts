import { calculateLineTotals, type CreateSaleInput } from '@pos/shared';
import { prisma } from '../lib/prisma.js';

export const salesRepository = {
  findByIdempotencyKey(idempotencyKey: string) {
    return prisma.sale.findUnique({
      where: { idempotencyKey },
      include: { items: true, payments: true },
    });
  },

  async createSaleTransactional(params: {
    branchId: string;
    userId: string;
    input: CreateSaleInput;
    onError: (status: number, code: string, message: string) => never;
  }) {
    const { branchId, userId, input, onError } = params;

    return prisma.$transaction(async (tx) => {
      const settings = await tx.setting.findFirst({ where: { branchId, deletedAt: null } });
      const taxInclusive = settings?.taxInclusive ?? false;

      const defaultLoc = await tx.location.findFirst({
        where: { branchId, deletedAt: null },
        orderBy: { isDefault: 'desc' },
      });
      if (!defaultLoc) {
        return onError(500, 'ConfigError', 'No default inventory location configured');
      }

      // Lock/increment INVOICE number sequence
      const seq = await tx.numberSequence.findUnique({
        where: { branchId_key: { branchId, key: 'INVOICE' } },
      });
      const nextVal = seq?.nextValue ?? 1;
      const prefix = seq?.prefix ?? 'INV-';
      const padLength = seq?.padLength ?? 6;
      const invoiceNumber = `${prefix}${String(nextVal).padStart(padLength, '0')}`;

      if (seq) {
        await tx.numberSequence.update({
          where: { id: seq.id },
          data: { nextValue: nextVal + 1 },
        });
      }

      let subtotalMinor = 0;
      let taxMinor = 0;
      let totalMinor = 0;

      const saleItemsData: Array<{
        branchId: string;
        productId: string;
        quantity: number;
        unitPriceMinor: number;
        discountMinor: number;
        taxMinor: number;
        totalMinor: number;
      }> = [];

      const stockMovementsData: Array<{
        branchId: string;
        productId: string;
        locationId: string;
        type: 'SALE';
        quantityDelta: number;
        unitCostMinor: number;
        reason: string;
        createdById: string;
      }> = [];

      for (const item of input.items) {
        const product = await tx.product.findFirst({
          where: { id: item.productId, branchId, deletedAt: null, isActive: true },
        });
        if (!product) {
          return onError(404, 'NotFound', `Product not found: ${item.productId}`);
        }

        const level = await tx.stockLevel.findUnique({
          where: {
            productId_locationId: { productId: product.id, locationId: defaultLoc.id },
          },
        });
        const currentQty = level ? Number(level.quantity) : 0;
        if (currentQty < item.quantity) {
          onError(
            409,
            'InsufficientStock',
            `Insufficient stock for "${product.name}": only ${currentQty} left`
          );
        }

        const calc = calculateLineTotals({
          quantity: item.quantity,
          unitPriceMinor: product.retailPriceMinor,
          taxRatePercent: Number(product.taxRatePercent),
          taxInclusive,
        });

        subtotalMinor += calc.netMinor;
        taxMinor += calc.taxMinor;
        totalMinor += calc.totalMinor;

        saleItemsData.push({
          branchId,
          productId: product.id,
          quantity: item.quantity,
          unitPriceMinor: product.retailPriceMinor,
          discountMinor: calc.discountMinor,
          taxMinor: calc.taxMinor,
          totalMinor: calc.totalMinor,
        });

        await tx.stockLevel.update({
          where: { id: level!.id },
          data: { quantity: currentQty - item.quantity },
        });

        stockMovementsData.push({
          branchId,
          productId: product.id,
          locationId: defaultLoc.id,
          type: 'SALE',
          quantityDelta: -item.quantity,
          unitCostMinor: product.costMinor,
          reason: `Sale ${invoiceNumber}`,
          createdById: userId,
        });
      }

      if (input.tenderedMinor < totalMinor && input.paymentMethod === 'CASH') {
        onError(400, 'PaymentError', 'Cash tendered is less than total amount due');
      }

      const paidMinor = Math.min(totalMinor, input.tenderedMinor);

      const sale = await tx.sale.create({
        data: {
          branchId,
          idempotencyKey: input.idempotencyKey,
          invoiceNumber,
          customerId: input.customerId || null,
          cashierId: userId,
          status: 'COMPLETED',
          subtotalMinor,
          discountMinor: 0,
          taxMinor,
          totalMinor,
          paidMinor,
          notes: input.notes || null,
          items: { create: saleItemsData },
          payments: {
            create: {
              branchId,
              method: input.paymentMethod,
              amountMinor: paidMinor,
            },
          },
        },
        include: { items: true, payments: true },
      });

      await tx.stockMovement.createMany({
        data: stockMovementsData.map((m) => ({
          ...m,
          referenceType: 'SALE',
          referenceId: sale.id,
        })),
      });

      return {
        sale,
        changeMinor: Math.max(0, input.tenderedMinor - totalMinor),
      };
    });
  },

  async getSalesInRange(branchId: string, start: Date, end: Date) {
    const [sales, users] = await Promise.all([
      prisma.sale.findMany({
        where: {
          branchId,
          deletedAt: null,
          status: { in: ['COMPLETED', 'PARTIALLY_REFUNDED'] },
          createdAt: { gte: start, lte: end },
        },
        include: {
          items: { select: { quantity: true } },
          customer: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.findMany({
        where: { branchId, deletedAt: null },
        include: { role: { select: { code: true, name: true } } },
      }),
    ]);

    return { sales, users };
  },
};
