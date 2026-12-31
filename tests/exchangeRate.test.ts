import { describe, expect, it } from 'vitest';
import {
  buildTripDocumentText,
  parseStoredTrip,
  readTripDocument,
  replaceExchangeRate,
} from '../src/features/import';
import {
  describeExchangeRate,
  formatRateForInput,
  parseExchangeRate,
} from '../src/features/summary/model/exchangeRate';
import { buildSummaryView } from '../src/features/summary/model/summaryView';
import { loadLisbonTrip } from './fixtures/lisbonTrip';
import { loadV4GuideEntries, loadV4Plan, loadV4RequestValue } from './fixtures/v4Fixture';
import type { JsonObject } from './fixtures/v4Fixture';

function buildText(tripChanges: JsonObject): string {
  const plan = loadV4Plan();
  return buildTripDocumentText({
    request: loadV4RequestValue(),
    plan: { ...plan, viaje: { ...(plan.viaje as JsonObject), ...tripChanges } },
    guide: loadV4GuideEntries(),
  });
}

function readRate(tripChanges: JsonObject): number | undefined {
  return loadLisbonTrip(buildText(tripChanges)).overview.unitsPerEuro;
}

describe('the exchange rate of a plan', () => {
  it('is read from the plan, with a decimal comma too', () => {
    expect(readRate({ moneda: 'CZK', tipo_cambio_eur: 24.85 })).toBe(24.85);
    expect(readRate({ moneda: 'CZK', tipo_cambio_eur: '24,85' })).toBe(24.85);
  });

  it.each([undefined, null, 0, 'unos 25', -3])('never stops a trip from opening (%s)', (rate) => {
    expect(readRate({ moneda: 'CZK', tipo_cambio_eur: rate })).toBeUndefined();
  });

  it('means nothing in a trip in euros', () => {
    expect(readRate({ moneda: 'EUR', tipo_cambio_eur: 1 })).toBeUndefined();
  });
});

describe('replaceExchangeRate', () => {
  it('changes only the rate, keeping the form, the rest of the plan and the guide', () => {
    const before = buildText({ moneda: 'CZK', tipo_cambio_eur: 20 });
    const after = replaceExchangeRate(before, 25) ?? '';
    expect(parseStoredTrip(after)?.overview.unitsPerEuro).toBe(25);
    expect(JSON.parse(after)).toEqual(
      JSON.parse(buildText({ moneda: 'CZK', tipo_cambio_eur: 25 })),
    );
    expect(readTripDocument(after)?.guide).toEqual(loadV4GuideEntries());
  });

  it('gives up on something that is not a trip', () => {
    expect(replaceExchangeRate('{}', 25)).toBeUndefined();
  });
});

describe('the exchange rate in the summary', () => {
  it('reads what is typed', () => {
    expect(parseExchangeRate(' 24,85 ')).toBe(24.85);
    expect(parseExchangeRate('160')).toBe(160);
    for (const text of ['', '0', '-2', 'abc', '1.000,5']) {
      expect(parseExchangeRate(text)).toBeUndefined();
    }
    expect(formatRateForInput(24.85)).toBe('24,85');
  });

  it('says the rate, that it is missing, or nothing in euros', () => {
    expect(describeExchangeRate({ currency: 'CZK', unitsPerEuro: 24.85 })?.text).toBe(
      '1 € ≈ 24,85 CZK',
    );
    expect(describeExchangeRate({ currency: 'CZK', unitsPerEuro: undefined })?.isKnown).toBe(false);
    expect(describeExchangeRate({ currency: 'EUR', unitsPerEuro: undefined })).toBeUndefined();
  });

  it('adds the total in euros to the budget', () => {
    const totalOf = (tripChanges: JsonObject) =>
      buildSummaryView({
        trip: loadLisbonTrip(buildText(tripChanges)),
        tripId: 'lisboa',
        selections: {},
      }).budget.totalInEuros;
    expect(totalOf({ moneda: 'CZK', tipo_cambio_eur: 25 })).toMatch(/^≈ .*€ – .*€$/);
    expect(totalOf({})).toBeUndefined();
  });
});
