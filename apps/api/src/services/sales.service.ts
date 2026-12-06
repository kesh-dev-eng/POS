import type { CreateSaleInput, RevenuePeriod } from '@pos/shared';
import { salesRepository } from '../repositories/sales.repository.js';
import { auditService } from './audit.service.js';
import { ServiceError } from './catalog.service.js';

function getPeriodRange(period: RevenuePeriod, now = new Date()): { start: Date; end: Date } {
  const end = new Date(now);
  const start = new Date(now);

  if (period === 'daily') {
    start.setHours(0, 0, 0, 0);
  } else if (period === 'weekly') {
    start.setDate(start.getDate() - 6);
    start.setHours(0, 0, 0, 0);
  } else if (period === 'monthly') {
    start.setDate(1);
    start.setHours(0, 0, 0, 0);
  } else {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
  }

  return { start, end };
}

function formatBucketLabel(date: Date, period: RevenuePeriod): string {
  if (period === 'daily') {
    return `${String(date.getHours()).padStart(2, '0')}:00`;
  }
  if (period === 'yearly') {
    return date.toLocaleString('en-US', { month: 'short' });
  }
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export const salesService = {
  async createSale(branchId: string, userId: string, input: CreateSaleInput, ipAddress?: string) {
    const existing = await salesRepository.findByIdempotencyKey(input.idempotencyKey);
    if (existing) {
      return {
        sale: existing,
        changeMinor: Math.max(0, input.tenderedMinor - existing.totalMinor),
      };
    }

    const result = await salesRepository.createSaleTransactional({
      branchId,
      userId,
      input,
      onError: (status, code, message) => {
        throw new ServiceError(status, code, message);
      },
    });

    await auditService.log({
      branchId,
      userId,
      action: 'SALE_COMPLETED',
      entityType: 'SALE',
      entityId: result.sale.id,
      after: {
        invoiceNumber: result.sale.invoiceNumber,
        totalMinor: result.sale.totalMinor,
        itemCount: result.sale.items.length,
      },
      ipAddress,
    });

    return result;
  },

  async getRevenueReport(branchId: string, period: RevenuePeriod) {
    const { start, end } = getPeriodRange(period);
    const { sales, users } = await salesRepository.getSalesInRange(branchId, start, end);

    const userMap = new Map(users.map((u) => [u.id, u]));

    let totalRevenueMinor = 0;
    let totalTaxMinor = 0;
    let totalDiscountMinor = 0;

    const byUserMap = new Map<
      string,
      {
        userId: string;
        username: string;
        fullName: string;
        roleName: string;
        saleCount: number;
        itemsSold: number;
        totalRevenueMinor: number;
      }
    >();

    // Seed all active users so Admin can see everyone, even with $0 in the period
    for (const u of users) {
      byUserMap.set(u.id, {
        userId: u.id,
        username: u.username,
        fullName: u.fullName,
        roleName: u.role.name,
        saleCount: 0,
        itemsSold: 0,
        totalRevenueMinor: 0,
      });
    }

    const trendMap = new Map<string, number>();

    for (const s of sales) {
      totalRevenueMinor += s.totalMinor;
      totalTaxMinor += s.taxMinor;
      totalDiscountMinor += s.discountMinor;

      const itemsQty = s.items.reduce((sum, it) => sum + Number(it.quantity), 0);

      const u = userMap.get(s.cashierId);
      const entry = byUserMap.get(s.cashierId) ?? {
        userId: s.cashierId,
        username: u?.username ?? 'unknown',
        fullName: u?.fullName ?? 'Unknown Staff',
        roleName: u?.role.name ?? 'Staff',
        saleCount: 0,
        itemsSold: 0,
        totalRevenueMinor: 0,
      };
      entry.saleCount += 1;
      entry.itemsSold += Number(itemsQty.toFixed(2));
      entry.totalRevenueMinor += s.totalMinor;
      byUserMap.set(s.cashierId, entry);

      const bucket = formatBucketLabel(s.createdAt, period);
      trendMap.set(bucket, (trendMap.get(bucket) ?? 0) + s.totalMinor);
    }

    const byUser = Array.from(byUserMap.values())
      .map((row) => ({
        ...row,
        sharePercent:
          totalRevenueMinor > 0
            ? Number(((row.totalRevenueMinor / totalRevenueMinor) * 100).toFixed(1))
            : 0,
      }))
      .sort((a, b) => b.totalRevenueMinor - a.totalRevenueMinor);

    const trend = Array.from(trendMap.entries()).map(([label, revenueMinor]) => ({
      label,
      revenueMinor,
    }));

    const recentSales = sales.slice(0, 25).map((s) => {
      const cashier = userMap.get(s.cashierId);
      return {
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        cashierName: cashier?.fullName ?? 'Unknown',
        cashierUsername: cashier?.username ?? 'unknown',
        customerName: s.customer?.name ?? 'Walk-in Customer',
        totalMinor: s.totalMinor,
        createdAt: s.createdAt.toISOString(),
      };
    });

    return {
      period,
      start: start.toISOString(),
      end: end.toISOString(),
      totalRevenueMinor,
      totalTaxMinor,
      totalDiscountMinor,
      saleCount: sales.length,
      averageSaleMinor: sales.length > 0 ? Math.round(totalRevenueMinor / sales.length) : 0,
      byUser,
      trend,
      recentSales,
    };
  },
};
