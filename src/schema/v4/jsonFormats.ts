import type { OpeningHoursByDate } from '../../domain/schedule';
import { es } from '../../shared/i18n';
import { fail, succeed, type Result } from '../../shared/lib';
import type { CsvEnum } from '../enums';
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
  nonNegativeIntegerFormat,
  openingHoursFormat,
  OPENING_HOURS_ENTRY_SEPARATOR,
  phoneFormat,
  textFormat,
  timeOfDayFormat,
  timeZoneFormat,
  urlFormat,
  LIST_SEPARATOR,
  type FieldFailureCode,
  type FieldFormat,
  type FieldWarningCode,
} from '../formats';

/**
 * How one value of the v4 JSON is read. Unlike the v3 CSV formats, it
 * receives any JSON value and forgives what can be fixed without asking the
 * AI again: case and accents in enums, `true`/`"si"`, a decimal comma…
 * `parse` only sees non-empty values; emptiness is the field's presence rule.
 */
export interface JsonFieldFormat<Value> {
  parse(value: unknown): Result<Value, FieldFailureCode>;
  readonly expectedDescription: string;
  readonly inspectWarning?: (value: unknown) => FieldWarningCode | undefined;
}

const MINIMUM_COORDINATE_DECIMALS = 4;
const TRUE_WORDS = new Set(['si', 'true', 'yes']);
const FALSE_WORDS = new Set(['no', 'false']);
const SHORT_TIME_PATTERN = /^(\d):(\d{2})$/;
const DECIMAL_COMMA_PATTERN = /^-?\d+,\d+$/;
const WHITESPACE_PATTERN = /\s+/g;

/** `null`, `undefined`, blank text, `[]` and `{}` all mean "no value". */
export function isEmptyJsonValue(value: unknown): boolean {
  if (value === undefined || value === null) {
    return true;
  }
  if (typeof value === 'string') {
    return value.trim() === '';
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return typeof value === 'object' && Object.keys(value).length === 0;
}

/** Lower case without accents, so `"Tranvia"` matches `"tranvía"`. */
export function normalizeWord(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}

/** A scalar as the text the v3 formats expect; `undefined` for objects and arrays. */
function toScalarText(value: unknown): string | undefined {
  if (typeof value === 'string') {
    return value.trim();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  if (typeof value === 'boolean') {
    return value ? 'true' : 'false';
  }
  return undefined;
}

function fromTextFormat<Value>(
  format: FieldFormat<Value>,
  options: {
    readonly expectedDescription?: string;
    readonly normalizeText?: (text: string) => string;
    readonly failure?: FieldFailureCode;
  } = {},
): JsonFieldFormat<Value> {
  return {
    parse: (value) => {
      const text = toScalarText(value);
      if (text === undefined) {
        return fail(options.failure ?? 'INVALID_NUMBER');
      }
      return format.parse(options.normalizeText?.(text) ?? text);
    },
    expectedDescription: options.expectedDescription ?? format.expectedDescription,
  };
}

export const jsonTextFormat: JsonFieldFormat<string> = {
  parse: (value) => {
    const text = toScalarText(value);
    return text === undefined ? fail('PLACEHOLDER_VALUE') : textFormat.parse(text);
  },
  expectedDescription: es.jsonFormats.text,
};

export const jsonIsoDateFormat = fromTextFormat(isoDateFormat, { failure: 'INVALID_DATE' });
export const jsonLocalDateTimeFormat = fromTextFormat(localDateTimeFormat, {
  failure: 'INVALID_DATE',
});

export const jsonTimeOfDayFormat = fromTextFormat(timeOfDayFormat, {
  failure: 'INVALID_TIME',
  normalizeText: (text) => text.replace(SHORT_TIME_PATTERN, '0$1:$2'),
});

export const jsonDecimalFormat = fromTextFormat(decimalFormat, {
  expectedDescription: es.jsonFormats.decimal,
  normalizeText: (text) => (DECIMAL_COMMA_PATTERN.test(text) ? text.replace(',', '.') : text),
});

export function createJsonIntegerFormat(minimum: number, maximum: number) {
  return fromTextFormat(createIntegerFormat(minimum, maximum));
}

export const jsonNonNegativeIntegerFormat = fromTextFormat(nonNegativeIntegerFormat);

function createJsonCoordinateFormat(
  format: FieldFormat<number>,
  description: string,
): JsonFieldFormat<number> {
  return {
    ...fromTextFormat(format, { failure: 'INVALID_COORDINATE', expectedDescription: description }),
    // JSON drops trailing zeros (38.7100 arrives as 38.71), so only clearly rough values warn.
    inspectWarning: (value) => {
      const decimals = toScalarText(value)?.split('.')[1] ?? '';
      return decimals.length >= MINIMUM_COORDINATE_DECIMALS
        ? undefined
        : 'COORDINATE_PRECISION_LOW';
    },
  };
}

export const jsonLatitudeFormat = createJsonCoordinateFormat(
  latitudeFormat,
  es.jsonFormats.latitude,
);
export const jsonLongitudeFormat = createJsonCoordinateFormat(
  longitudeFormat,
  es.jsonFormats.longitude,
);

export const jsonBooleanFormat = fromTextFormat(booleanFormat, {
  failure: 'INVALID_BOOLEAN',
  expectedDescription: es.jsonFormats.boolean,
  normalizeText: (text) => {
    const word = normalizeWord(text);
    if (TRUE_WORDS.has(word)) {
      return 'si';
    }
    return FALSE_WORDS.has(word) ? 'no' : text;
  },
});

export const jsonUrlFormat = fromTextFormat(urlFormat, { failure: 'INVALID_URL' });

export const jsonPhoneFormat = fromTextFormat(phoneFormat, {
  failure: 'INVALID_PHONE',
  normalizeText: (text) => text.replace(WHITESPACE_PATTERN, ''),
});

/**
 * Units of the local currency per euro. It only adds an approximate price that
 * can be corrected in the app, so one that cannot be read counts as missing
 * instead of costing another round with the AI.
 */
export const jsonExchangeRateFormat: JsonFieldFormat<number | undefined> = {
  parse: (value) => {
    const rate = jsonDecimalFormat.parse(value);
    return succeed(rate.ok && rate.value > 0 ? rate.value : undefined);
  },
  expectedDescription: es.jsonFormats.decimal,
};

export const jsonTimeZoneFormat = fromTextFormat(timeZoneFormat, { failure: 'INVALID_TIME_ZONE' });

export const jsonCurrencyFormat = fromTextFormat(currencyFormat, {
  failure: 'INVALID_CURRENCY',
  normalizeText: (text) => text.toUpperCase(),
});

/** An id such as `L01`; lower case is accepted. */
export function createJsonIdFormat(format: FieldFormat<string>): JsonFieldFormat<string> {
  return fromTextFormat(format, {
    failure: 'INVALID_ID_FORMAT',
    normalizeText: (text) => text.toUpperCase(),
  });
}

const LEADING_EN_PATTERN = /^en /;

/** One of an enum's Spanish values, ignoring case, accents and a leading "en" ("en coche"). */
export function createJsonEnumFormat<DomainValue extends string>(
  csvEnum: CsvEnum<DomainValue>,
): JsonFieldFormat<DomainValue> {
  const csvValueByNormalizedValue = new Map(
    csvEnum.csvValues.map((csvValue) => [normalizeWord(csvValue), csvValue]),
  );
  const findCsvValue = (text: string) => {
    const word = normalizeWord(text);
    return (
      csvValueByNormalizedValue.get(word) ??
      csvValueByNormalizedValue.get(word.replace(LEADING_EN_PATTERN, ''))
    );
  };
  return fromTextFormat(csvEnum.format, {
    failure: 'ENUM_VALUE_NOT_ALLOWED',
    normalizeText: (text) => findCsvValue(text) ?? text,
  });
}

/** A JSON array (or, forgivingly, a `;`-separated text) whose items all satisfy `format`. */
export function createJsonListFormat<Item>(
  format: FieldFormat<readonly Item[]>,
  params: {
    readonly expectedDescription: string;
    readonly normalizeItem?: (text: string) => string;
  },
): JsonFieldFormat<readonly Item[]> {
  return {
    parse: (value) => {
      const items = Array.isArray(value) ? value.map(toScalarText) : [toScalarText(value)];
      if (items.some((item) => item === undefined)) {
        return fail('INVALID_ID_FORMAT');
      }
      const texts = items.flatMap((item) => (item ?? '').split(LIST_SEPARATOR));
      return format.parse(
        texts
          .map((text) => params.normalizeItem?.(text.trim()) ?? text.trim())
          .join(LIST_SEPARATOR),
      );
    },
    expectedDescription: params.expectedDescription,
  };
}

/**
 * The names in `campos_sin_verificar`. It never fails: the list only says what
 * to double-check, so a name that cannot be a field's is left out instead of
 * costing a round with the AI.
 */
export const jsonColumnNameListFormat: JsonFieldFormat<readonly string[]> = {
  parse: (value) => {
    const items: readonly unknown[] = Array.isArray(value) ? value : [value];
    const names = items
      .flatMap((item) => (toScalarText(item) ?? '').split(LIST_SEPARATOR))
      .map(normalizeWord);
    return succeed(names.filter((name) => columnNameListFormat.parse(name).ok));
  },
  expectedDescription: es.jsonFormats.columnNameList,
};

/**
 * `{"2026-12-12": "10:00-14:00,16:00-19:00", "2026-12-13": "cerrado"}`. The v3
 * text form is accepted too. Covering every trip date is a business rule.
 */
export const jsonOpeningHoursFormat: JsonFieldFormat<OpeningHoursByDate> = {
  parse: (value) => {
    if (typeof value === 'string') {
      return openingHoursFormat.parse(value.trim());
    }
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      return fail('INVALID_OPENING_HOURS');
    }
    // A date left null is a date whose hours are unknown, as if it were not listed.
    const knownEntries = Object.entries(value).filter(([, hours]) => !isEmptyJsonValue(hours));
    if (knownEntries.length === 0) {
      return succeed([]);
    }
    const entries = knownEntries.map(([date, hours]) => {
      const hoursText = toScalarText(hours);
      return hoursText === undefined ? undefined : `${date.trim()} ${normalizeWord(hoursText)}`;
    });
    if (entries.some((entry) => entry === undefined)) {
      return fail('INVALID_OPENING_HOURS');
    }
    return openingHoursFormat.parse(entries.join(OPENING_HOURS_ENTRY_SEPARATOR));
  },
  expectedDescription: es.jsonFormats.openingHours,
};
