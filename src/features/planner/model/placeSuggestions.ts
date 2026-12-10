import {
  formatAirportName,
  type AddressSuggestion,
  type AddressSuggestionsResult,
  type Airport,
} from '../../../domain/places';
import { es, formatCountryName } from '../../../shared/i18n';
import type { ComboboxOption } from '../../../shared/ui';

/** What a field with suggestions shows: the options and a line about the search. */
export interface SuggestionsView {
  readonly options: readonly ComboboxOption[];
  readonly status: string | undefined;
}

const texts = es.planner.placeSearch;

function describeCount(count: number, noneText: string): string {
  return count === 0 ? noneText : texts.suggestionCount(count);
}

/** The address suggestions as options, keyed by their position in the answer. */
export function buildAddressSuggestionsView(params: {
  readonly isSearchEnabled: boolean;
  readonly isSearching: boolean;
  readonly result: AddressSuggestionsResult | undefined;
  readonly isLocated: boolean;
}): SuggestionsView {
  const { result } = params;
  if (!params.isSearchEnabled) {
    return { options: [], status: params.isLocated ? texts.located : undefined };
  }
  if (params.isSearching || result === undefined) {
    return { options: [], status: texts.searching };
  }
  if (!result.ok) {
    return { options: [], status: texts[result.error] };
  }
  return {
    options: result.value.map((suggestion, index) => ({
      id: String(index),
      title: suggestion.title,
      detail: suggestion.detail,
    })),
    status: describeCount(result.value.length, texts.noResults),
  };
}

/** The suggestion an option stands for, from {@link buildAddressSuggestionsView}'s ids. */
export function findAddressSuggestion(
  result: AddressSuggestionsResult | undefined,
  optionId: string,
): AddressSuggestion | undefined {
  return result?.ok === true ? result.value[Number(optionId)] : undefined;
}

/** The matching airports as options: "Lisbon Humberto Delgado Airport (LIS)", "Lisboa, Portugal". */
export function buildAirportSuggestionsView(params: {
  readonly hasQuery: boolean;
  readonly matches: readonly Airport[] | undefined;
}): SuggestionsView {
  const { matches } = params;
  if (!params.hasQuery || matches === undefined) {
    return { options: [], status: undefined };
  }
  return {
    options: matches.map((airport) => ({
      id: airport.iataCode,
      title: formatAirportName(airport),
      detail: `${airport.city}, ${formatCountryName(airport.countryCode)}`,
    })),
    status: describeCount(matches.length, texts.noAirports),
  };
}
