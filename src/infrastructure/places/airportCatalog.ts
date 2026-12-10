import { z } from 'zod';
import type { Airport } from '../../domain/places';

// [IATA code, name, city, country, latitude, longitude, other names], as written by
// `npm run airports` (scripts/generate-airports.mjs).
const airportEntrySchema = z.tuple([
  z.string(),
  z.string(),
  z.string(),
  z.string(),
  z.number(),
  z.number(),
  z.string(),
]);

/** Reads the bundled list; an entry that does not fit is skipped rather than failing the list. */
export function readAirportCatalog(entries: unknown): Airport[] {
  if (!Array.isArray(entries)) {
    return [];
  }
  return entries.flatMap((entry) => {
    const parsed = airportEntrySchema.safeParse(entry);
    if (!parsed.success) {
      return [];
    }
    const [iataCode, name, city, countryCode, latitude, longitude, otherNames] = parsed.data;
    return [
      { iataCode, name, city, countryCode, coordinates: { latitude, longitude }, otherNames },
    ];
  });
}

let airportsLoading: Promise<Airport[]> | undefined;

/**
 * The airport list, loaded the first time it is needed: it is a separate file
 * of the build, so it only weighs on the planner, and it is kept for offline use.
 */
export function loadAirportCatalog(): Promise<Airport[]> {
  airportsLoading ??= import('./airports.json').then((module) =>
    readAirportCatalog(module.default),
  );
  return airportsLoading;
}
