import { describe, expect, it } from 'vitest';
import {
  calculateDiscount,
  calculateLineTotals,
  calculateTax,
  formatMoney,
  fromMinorUnits,
  multiplyQtyByPrice,
  toMinorUnits,
} from './money.js';

describe('money math utilities', () => {
  it('converts between major and minor units without float drift', () => {
    expect(toMinorUnits(19.99)).toBe(1999);
    expect(toMinorUnits(0.1 + 0.2)).toBe(30);
    expect(fromMinorUnits(1999)).toBe(19.99);
  });

  it('multiplies fractional hardware quantities (meters, kg) accurately', () => {
    // 2.5 meters at $4.00/m (400 minor) = $10.00 (1000 minor)
    expect(multiplyQtyByPrice(2.5, 400)).toBe(1000);
    // 0.375 kg at $12.50/kg (1250 minor) = 468.75 -> 469 minor
    expect(multiplyQtyByPrice(0.375, 1250)).toBe(469);
  });

  it('calculates percent and fixed discounts capped at base amount', () => {
    expect(calculateDiscount(1000, 'PERCENT', 15)).toBe(150);
    expect(calculateDiscount(1000, 'FIXED', 250)).toBe(250);
    expect(calculateDiscount(1000, 'FIXED', 2500)).toBe(1000);
  });

  it('calculates exclusive and inclusive tax', () => {
    expect(calculateTax(1000, 10, false)).toEqual({
      netMinor: 1000,
      taxMinor: 100,
      grossMinor: 1100,
    });

    expect(calculateTax(1100, 10, true)).toEqual({
      netMinor: 1000,
      taxMinor: 100,
      grossMinor: 1100,
    });
  });

  it('calculates full line totals with discount and tax', () => {
    const res = calculateLineTotals({
      quantity: 3,
      unitPriceMinor: 500, // $5.00 each -> $15.00
      discountType: 'PERCENT',
      discountValue: 10, // $1.50 discount -> $13.50
      taxRatePercent: 10, // $1.35 tax -> $14.85
      taxInclusive: false,
    });

    expect(res).toEqual({
      subtotalMinor: 1500,
      discountMinor: 150,
      netMinor: 1350,
      taxMinor: 135,
      totalMinor: 1485,
    });
  });

  it('formats money with Rs. prefix for LKR and legacy USD', () => {
    expect(formatMoney(125050)).toBe('Rs. 1,250.50');
    expect(formatMoney(1000, 'USD')).toBe('Rs. 10.00');
    expect(formatMoney(-500, 'LKR')).toBe('-Rs. 5.00');
  });
});
