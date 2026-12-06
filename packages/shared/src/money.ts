/**
 * Integer minor-unit money utilities.
 * Money is always stored and computed in integer minor units (e.g., cents/paise).
 * Quantities may be fractional (e.g. 2.5 meters), so quantity * unitPrice uses
 * explicit rounding at the minor-unit boundary.
 */

export type DiscountType = 'PERCENT' | 'FIXED';

export function toMinorUnits(majorAmount: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round((majorAmount + Number.EPSILON) * factor);
}

export function fromMinorUnits(minorAmount: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return minorAmount / factor;
}

export function formatMoney(
  minorAmount: number,
  currency = 'LKR',
  decimals = 2,
  locale = 'en-US'
): string {
  const major = fromMinorUnits(minorAmount, decimals);
  const code = currency.trim().toUpperCase();
  if (code === 'LKR' || code === 'RS' || code === 'USD') {
    const formatted = new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(Math.abs(major));
    return `${major < 0 ? '-' : ''}Rs. ${formatted}`;
  }
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: code,
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(major);
}

/**
 * Multiplies a fractional or integer quantity by a minor-unit price.
 * Uses integer scaling for quantity (up to 4 decimal places) to minimize float drift.
 */
export function multiplyQtyByPrice(quantity: number, unitPriceMinor: number): number {
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error('Quantity must be a non-negative finite number');
  }
  if (!Number.isInteger(unitPriceMinor)) {
    throw new Error('unitPriceMinor must be an integer');
  }
  const qtyScaled = Math.round(quantity * 10000);
  return Math.round((qtyScaled * unitPriceMinor) / 10000);
}

/**
 * Calculates discount in minor units given a base amount (minor units).
 * Percentage is expressed in basis points or percent (e.g., 10 for 10%).
 */
export function calculateDiscount(
  baseMinor: number,
  discountType: DiscountType,
  discountValue: number
): number {
  if (baseMinor <= 0 || discountValue <= 0) return 0;

  if (discountType === 'FIXED') {
    if (!Number.isInteger(discountValue)) {
      throw new Error('Fixed discount value must be an integer in minor units');
    }
    return Math.min(baseMinor, discountValue);
  }

  // PERCENT: discountValue is 0..100 (e.g. 12.5 means 12.5%)
  const clampedPct = Math.min(100, Math.max(0, discountValue));
  const basisPoints = Math.round(clampedPct * 100);
  return Math.min(baseMinor, Math.round((baseMinor * basisPoints) / 10000));
}

/**
 * Calculates tax in minor units.
 * taxRatePercent: e.g. 18 for 18%.
 */
export function calculateTax(
  amountMinor: number,
  taxRatePercent: number,
  taxInclusive: boolean
): { netMinor: number; taxMinor: number; grossMinor: number } {
  if (amountMinor <= 0 || taxRatePercent <= 0) {
    return { netMinor: amountMinor, taxMinor: 0, grossMinor: amountMinor };
  }

  const rate = taxRatePercent / 100;
  if (taxInclusive) {
    const netMinor = Math.round(amountMinor / (1 + rate));
    const taxMinor = amountMinor - netMinor;
    return { netMinor, taxMinor, grossMinor: amountMinor };
  }

  const taxMinor = Math.round(amountMinor * rate);
  return {
    netMinor: amountMinor,
    taxMinor,
    grossMinor: amountMinor + taxMinor,
  };
}

export interface LineCalcInput {
  quantity: number;
  unitPriceMinor: number;
  discountType?: DiscountType;
  discountValue?: number;
  taxRatePercent: number;
  taxInclusive: boolean;
}

export interface LineCalcResult {
  subtotalMinor: number;
  discountMinor: number;
  netMinor: number;
  taxMinor: number;
  totalMinor: number;
}

export function calculateLineTotals(input: LineCalcInput): LineCalcResult {
  const subtotalMinor = multiplyQtyByPrice(input.quantity, input.unitPriceMinor);
  const discountMinor = input.discountType && input.discountValue
    ? calculateDiscount(subtotalMinor, input.discountType, input.discountValue)
    : 0;
  const afterDiscountMinor = Math.max(0, subtotalMinor - discountMinor);
  const { netMinor, taxMinor, grossMinor } = calculateTax(
    afterDiscountMinor,
    input.taxRatePercent,
    input.taxInclusive
  );

  return {
    subtotalMinor,
    discountMinor,
    netMinor,
    taxMinor,
    totalMinor: grossMinor,
  };
}
