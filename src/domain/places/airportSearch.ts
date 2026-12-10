import type { Airport } from './places';

/** How many airports a search suggests at most. */
export const MAXIMUM_AIRPORT_SUGGESTIONS = 6;
const IATA_CODE_LENGTH = 3;

/** Lower case and without accents, so "malaga" finds "Málaga". */
export function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

// Lower is better: an exact code first, then a city that starts with the text, then the rest.
const MATCH_RANK = { iataCode: 0, cityStart: 1, nameStart: 2, wordStart: 3, anywhere: 4 } as const;
type MatchRank = (typeof MATCH_RANK)[keyof typeof MATCH_RANK];

function startsAnyWord(text: string, query: string): boolean {
  return text.split(/[\s,.'’()/-]+/).some((word) => word.startsWith(query));
}

function rankAirport(airport: Airport, query: string): MatchRank | undefined {
  if (query.length === IATA_CODE_LENGTH && airport.iataCode.toLowerCase() === query) {
    return MATCH_RANK.iataCode;
  }
  const city = normalizeSearchText(airport.city);
  const name = normalizeSearchText(airport.name);
  const otherNames = normalizeSearchText(airport.otherNames);
  if (city.startsWith(query)) {
    return MATCH_RANK.cityStart;
  }
  if (name.startsWith(query)) {
    return MATCH_RANK.nameStart;
  }
  if (startsAnyWord(`${city} ${name} ${otherNames}`, query)) {
    return MATCH_RANK.wordStart;
  }
  return `${name} ${otherNames}`.includes(query) ? MATCH_RANK.anywhere : undefined;
}

/**
 * The airports that match what the traveller typed, best first: by IATA code,
 * by city (also its Spanish or local name) or by the airport's name, ignoring
 * case and accents. Nothing is suggested for an empty text.
 */
export function searchAirports(airports: readonly Airport[], query: string): Airport[] {
  const normalizedQuery = normalizeSearchText(query);
  if (normalizedQuery === '') {
    return [];
  }
  return airports
    .flatMap((airport) => {
      const rank = rankAirport(airport, normalizedQuery);
      return rank === undefined ? [] : [{ airport, rank }];
    })
    .sort((first, second) => first.rank - second.rank)
    .slice(0, MAXIMUM_AIRPORT_SUGGESTIONS)
    .map(({ airport }) => airport);
}

/** The airport as written in the trip form and given to the AI: "Lisbon Humberto Delgado Airport (LIS)". */
export function formatAirportName(airport: Airport): string {
  return `${airport.name} (${airport.iataCode})`;
}
