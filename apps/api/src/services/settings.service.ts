import type { StoreSettingsDto, StoreSettingsInput } from '@pos/shared';
import { settingsRepository } from '../repositories/settings.repository.js';
import { auditService } from './audit.service.js';

function toDto(row: NonNullable<Awaited<ReturnType<typeof settingsRepository.findByBranchId>>>): StoreSettingsDto {
  return {
    id: row.id,
    branchId: row.branchId,
    storeName: row.storeName,
    storeAddress: row.storeAddress,
    storePhone: row.storePhone,
    storeTaxNumber: row.storeTaxNumber,
    currency: row.currency,
    currencyDecimals: row.currencyDecimals,
    timezone: row.timezone,
    taxInclusive: row.taxInclusive,
    defaultTaxRatePercent: Number(row.defaultTaxRatePercent),
    cashierMaxDiscountPercent: Number(row.cashierMaxDiscountPercent),
    receiptHeader: row.receiptHeader,
    receiptFooter: row.receiptFooter,
    roundingMode: row.roundingMode,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const settingsService = {
  async getSettings(branchId: string): Promise<StoreSettingsDto> {
    const row = await settingsRepository.findByBranchId(branchId);
    if (!row) {
      throw new Error('Store settings not initialized');
    }
    return toDto(row);
  },

  async updateSettings(
    branchId: string,
    userId: string,
    input: StoreSettingsInput,
    ipAddress?: string
  ): Promise<StoreSettingsDto> {
    const before = await settingsRepository.findByBranchId(branchId);
    const updated = await settingsRepository.updateByBranchId(branchId, input);
    const afterDto = toDto(updated);

    await auditService.log({
      branchId,
      userId,
      action: 'SETTINGS_UPDATED',
      entityType: 'SETTING',
      entityId: updated.id,
      before: before ? toDto(before) : null,
      after: afterDto,
      ipAddress,
    });

    return afterDto;
  },
};
