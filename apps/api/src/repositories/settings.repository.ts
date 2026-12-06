import type { StoreSettingsInput } from '@pos/shared';
import { prisma } from '../lib/prisma.js';

export const settingsRepository = {
  async findByBranchId(branchId: string) {
    return prisma.setting.findFirst({
      where: { branchId, deletedAt: null },
    });
  },

  async updateByBranchId(branchId: string, data: StoreSettingsInput) {
    return prisma.setting.update({
      where: { branchId },
      data: {
        storeName: data.storeName,
        storeAddress: data.storeAddress,
        storePhone: data.storePhone,
        storeTaxNumber: data.storeTaxNumber,
        currency: data.currency,
        currencyDecimals: data.currencyDecimals,
        timezone: data.timezone,
        taxInclusive: data.taxInclusive,
        defaultTaxRatePercent: data.defaultTaxRatePercent,
        cashierMaxDiscountPercent: data.cashierMaxDiscountPercent,
        receiptHeader: data.receiptHeader,
        receiptFooter: data.receiptFooter,
        roundingMode: data.roundingMode,
      },
    });
  },
};
