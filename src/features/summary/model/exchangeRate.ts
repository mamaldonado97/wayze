import type { TripOverview } from '../../../domain/trip';
import { es, EURO, formatNumber } from '../../../shared/i18n';

const RATE_PATTERN = /^\d+([.,]\d+)?$/;

/** The rate as typed, with a decimal comma or point; `undefined` unless it is above zero. */
export function parseExchangeRate(text: string): number | undefined {
  const trimmed = text.trim();
  const rate = RATE_PATTERN.test(trimmed) ? Number(trimmed.replace(',', '.')) : 0;
  return rate > 0 ? rate : undefined;
}

/** The rate as it is edited: a decimal comma and no thousands separator. */
export function formatRateForInput(unitsPerEuro: number | undefined): string {
  return unitsPerEuro === undefined ? '' : String(unitsPerEuro).replace('.', ',');
}

export interface ExchangeRateView {
  readonly text: string;
  readonly isKnown: boolean;
}

/** What to say about the rate; nothing in a trip paid in euros. */
export function describeExchangeRate(
  overview: Pick<TripOverview, 'currency' | 'unitsPerEuro'>,
): ExchangeRateView | undefined {
  const { currency, unitsPerEuro } = overview;
  if (currency === EURO) {
    return undefined;
  }
  return unitsPerEuro === undefined
    ? { text: es.summary.exchangeRate.missing(currency), isKnown: false }
    : {
        text: es.summary.exchangeRate.current(formatNumber(unitsPerEuro), currency),
        isKnown: true,
      };
}
