import { describe, expect, it } from 'vitest';
import { placeCategoryEnum, transferModeEnum } from './enums';
import {
  booleanFormat,
  columnNameListFormat,
  createIntegerFormat,
  currencyFormat,
  decimalFormat,
  isoDateFormat,
  latitudeFormat,
  localDateTimeFormat,
  longitudeFormat,
  openingHoursFormat,
  phoneFormat,
  textFormat,
  timeOfDayFormat,
  timeZoneFormat,
  urlFormat,
  type FieldFormat,
} from './formats';
import { restaurantIdListFormat, stopReferenceIdFormat } from './ids';

function expectRoundTrip<Value>(format: FieldFormat<Value>, text: string) {
  const parsed = format.parse(text);
  expect(parsed.ok).toBe(true);
  if (parsed.ok) {
    expect(format.serialize(parsed.value)).toBe(text);
  }
}

function expectFailure<Value>(format: FieldFormat<Value>, text: string, code: string) {
  expect(format.parse(text)).toEqual({ ok: false, error: code });
}

describe('text', () => {
  it('keeps real text and rejects placeholders', () => {
    expectRoundTrip(textFormat, 'Rua Martim Vaz 80, Lisboa');
    for (const placeholder of ['VERIFICAR', 'n/a', '?', ' pendiente ']) {
      expectFailure(textFormat, placeholder, 'PLACEHOLDER_VALUE');
    }
  });
});

describe('dates and times', () => {
  it('round-trips valid values', () => {
    expectRoundTrip(isoDateFormat, '2026-12-11');
    expectRoundTrip(timeOfDayFormat, '23:55');
    expectRoundTrip(localDateTimeFormat, '2026-12-11 23:55');
  });

  it('rejects malformed values with their own codes', () => {
    expectFailure(isoDateFormat, '11-12-2026', 'INVALID_DATE');
    expectFailure(timeOfDayFormat, '25:00', 'INVALID_TIME');
    expectFailure(localDateTimeFormat, '2026-12-11T23:55', 'INVALID_DATE');
    expectFailure(localDateTimeFormat, '2026-12-11 23:55 h', 'INVALID_DATE');
  });
});

describe('numbers', () => {
  it('accepts dot decimals only', () => {
    expect(decimalFormat.parse('12.5')).toEqual({ ok: true, value: 12.5 });
    expectRoundTrip(decimalFormat, '0');
    for (const text of ['12,5', '1.000,00', '-3', '12 €', '.5']) {
      expectFailure(decimalFormat, text, 'INVALID_NUMBER');
    }
  });

  it('checks integer ranges', () => {
    const order = createIntegerFormat(1, 5);
    expect(order.parse('5')).toEqual({ ok: true, value: 5 });
    expectFailure(order, '0', 'INVALID_NUMBER');
    expectFailure(order, '6', 'INVALID_NUMBER');
    expectFailure(order, '2.0', 'INVALID_NUMBER');
    expect(order.expectedDescription).toContain('entre 1 y 5');
  });
});

describe('coordinates', () => {
  it('accepts signed decimal degrees within range', () => {
    expectRoundTrip(latitudeFormat, '38.716677');
    expectRoundTrip(longitudeFormat, '-9.138248');
    expectFailure(latitudeFormat, '91.000000', 'INVALID_COORDINATE');
    expectFailure(longitudeFormat, '-9,138248', 'INVALID_COORDINATE');
  });

  it('warns when there are not exactly 6 decimals', () => {
    expect(latitudeFormat.inspectWarning?.('38.716677')).toBeUndefined();
    expect(latitudeFormat.inspectWarning?.('38.7167')).toBe('COORDINATE_PRECISION_LOW');
    expect(latitudeFormat.inspectWarning?.('38')).toBe('COORDINATE_PRECISION_LOW');
  });
});

describe('booleans, urls, phones, zones, currencies and versions', () => {
  it('accepts the documented values', () => {
    expectRoundTrip(booleanFormat, 'si');
    expectRoundTrip(booleanFormat, 'no');
    expectRoundTrip(urlFormat, 'https://castelodesaojorge.pt/');
    expectRoundTrip(phoneFormat, '+351213456789');
    expectRoundTrip(timeZoneFormat, 'Europe/Lisbon');
    expectRoundTrip(currencyFormat, 'EUR');
  });

  it('rejects near misses', () => {
    expectFailure(booleanFormat, 'Sí', 'INVALID_BOOLEAN');
    expectFailure(urlFormat, 'castelodesaojorge.pt', 'INVALID_URL');
    expectFailure(urlFormat, 'https://exa mple.com', 'INVALID_URL');
    expectFailure(phoneFormat, '213456789', 'INVALID_PHONE');
    expectFailure(timeZoneFormat, 'Mars/Olympus', 'INVALID_TIME_ZONE');
    expectFailure(timeZoneFormat, '+01:00', 'INVALID_TIME_ZONE');
    expectFailure(currencyFormat, 'eur', 'INVALID_CURRENCY');
  });
});

describe('ids and lists', () => {
  it('accepts place, restaurant and anchor ids as stop references', () => {
    for (const id of ['L01', 'R12', 'ALOJAMIENTO', 'AEROPUERTO_SALIDA']) {
      expectRoundTrip(stopReferenceIdFormat, id);
    }
    for (const id of ['L1', 'T01', 'l01', 'HOTEL']) {
      expectFailure(stopReferenceIdFormat, id, 'INVALID_ID_FORMAT');
    }
  });

  it('parses ;-separated lists', () => {
    expect(restaurantIdListFormat.parse('R01;R02;R03')).toEqual({
      ok: true,
      value: ['R01', 'R02', 'R03'],
    });
    expectRoundTrip(restaurantIdListFormat, 'R01;R02;R03');
    expectFailure(restaurantIdListFormat, 'R01; R02', 'INVALID_ID_FORMAT');
    expectRoundTrip(columnNameListFormat, 'telefono;horario_dias_viaje');
    expectFailure(columnNameListFormat, 'Teléfono', 'INVALID_ID_FORMAT');
  });
});

describe('enums', () => {
  it('maps CSV values to domain values and back', () => {
    expect(transferModeEnum.format.parse('taxi/VTC')).toEqual({ ok: true, value: 'taxi' });
    expect(transferModeEnum.format.parse('coche')).toEqual({ ok: true, value: 'car' });
    expect(transferModeEnum.format.serialize('walk')).toBe('a pie');
    expect(placeCategoryEnum.csvValues).toContain('mirador');
    expect(transferModeEnum.format.parse('andando')).toEqual({
      ok: false,
      error: 'ENUM_VALUE_NOT_ALLOWED',
    });
    expect(transferModeEnum.format.expectedDescription).toContain('a pie, metro, tranvía');
  });
});

describe('opening hours', () => {
  it('parses intervals, closed days and 24h', () => {
    const parsed = openingHoursFormat.parse(
      '2026-12-11 10:00-14:00,16:00-19:00; 2026-12-12 cerrado; 2026-12-13 24h',
    );
    expect(parsed).toEqual({
      ok: true,
      value: [
        {
          date: '2026-12-11',
          hours: {
            kind: 'intervals',
            intervals: [
              { startMinutes: 600, endMinutes: 840 },
              { startMinutes: 960, endMinutes: 1140 },
            ],
          },
        },
        { date: '2026-12-12', hours: { kind: 'closed' } },
        { date: '2026-12-13', hours: { kind: 'openAllDay' } },
      ],
    });
  });

  it('extends intervals that close after midnight', () => {
    const parsed = openingHoursFormat.parse('2026-12-12 19:00-02:00');
    expect(parsed.ok && parsed.value[0]?.hours).toEqual({
      kind: 'intervals',
      intervals: [{ startMinutes: 1140, endMinutes: 1560 }],
    });
  });

  it('round-trips', () => {
    expectRoundTrip(
      openingHoursFormat,
      '2026-12-11 09:00-18:00; 2026-12-12 19:00-02:00; 2026-12-13 cerrado',
    );
  });

  it.each([
    'todos los días de 9 a 18',
    '2026-12-11 9:00-18:00',
    '2026-12-11 10:00-10:00',
    '2026-12-11 10:00-18:00;2026-12-12 cerrado',
    '2026-12-11 cerrado; 2026-12-11 24h',
    '2026-12-11 abierto',
  ])('rejects %s', (text) => {
    expectFailure(openingHoursFormat, text, 'INVALID_OPENING_HOURS');
  });
});
