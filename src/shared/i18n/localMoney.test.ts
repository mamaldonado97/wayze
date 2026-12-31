import { describe, expect, it } from 'vitest';
import { formatEuroRange, formatMoneyInEuros, formatMoneyRangeInEuros } from './formatters';

// Intl separates the amount from its currency with a non-breaking space.
const plain = (text: string | undefined) => text?.replaceAll(/\s/g, ' ');

describe('prices with their approximate value in euros', () => {
  const czechMoney = { currency: 'CZK', unitsPerEuro: 25 };

  it('adds the euros to a price in another currency', () => {
    expect(plain(formatMoneyInEuros(500, czechMoney))).toBe('500 CZK (≈ 20 €)');
    expect(plain(formatMoneyRangeInEuros(250, 500, czechMoney))).toBe(
      '250 CZK – 500 CZK (≈ 10 € – 20 €)',
    );
  });

  it('keeps the cents only in small amounts', () => {
    expect(plain(formatMoneyInEuros(40, czechMoney))).toBe('40 CZK (≈ 1,60 €)');
    expect(plain(formatMoneyInEuros(1240, czechMoney))).toBe('1240 CZK (≈ 50 €)');
  });

  it('leaves the price alone without a rate, or when there is nothing to pay', () => {
    expect(plain(formatMoneyInEuros(12, { currency: 'EUR', unitsPerEuro: undefined }))).toBe(
      '12 €',
    );
    expect(plain(formatMoneyInEuros(0, czechMoney))).toBe('0 CZK');
    expect(formatEuroRange(1, 2, undefined)).toBeUndefined();
  });
});
