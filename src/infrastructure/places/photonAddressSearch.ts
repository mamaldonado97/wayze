import { z } from 'zod';
import type { AddressSuggestionsResult } from '../../domain/places';
import { fail, succeed } from '../../shared/lib';

// Photon (komoot) searches OpenStreetMap as one types, which Nominatim's usage policy forbids.
// Its public server is free and asks for fair use: the planner waits for a pause in the typing
// and a few letters before asking (ADR 0015).
const PHOTON_SEARCH_URL = 'https://photon.komoot.io/api/';
const MAXIMUM_ADDRESS_SUGGESTIONS = 5;

const photonFeatureSchema = z.object({
  geometry: z.object({ coordinates: z.tuple([z.number(), z.number()]) }),
  properties: z.object({
    type: z.string().optional(),
    name: z.string().optional(),
    street: z.string().optional(),
    housenumber: z.string().optional(),
    postcode: z.string().optional(),
    district: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    country: z.string().optional(),
  }),
});

const photonAnswerSchema = z.object({ features: z.array(z.unknown()) });

type PhotonFeature = z.infer<typeof photonFeatureSchema>;

function joinPresent(parts: readonly (string | undefined)[], separator: string): string {
  return parts.filter((part) => part !== undefined && part.trim() !== '').join(separator);
}

/** Street and number ("Rua Martim Vaz 80"), or '' for a place without a street. */
function formatStreetLine(properties: PhotonFeature['properties']): string {
  return joinPresent([properties.street, properties.housenumber], ' ');
}

/** The suggestion as the planner shows and saves it, or `undefined` if it says nothing useful. */
function toAddressSuggestion(feature: PhotonFeature) {
  const { properties } = feature;
  const streetLine = formatStreetLine(properties);
  const title = properties.name ?? (streetLine === '' ? properties.city : streetLine);
  if (title === undefined || title === '') {
    return undefined;
  }
  const area = joinPresent([properties.postcode, properties.city ?? properties.state], ' ');
  const detail = joinPresent(
    [properties.name === undefined ? undefined : streetLine, area, properties.country],
    ', ',
  );
  const [longitude, latitude] = feature.geometry.coordinates;
  return {
    title,
    detail,
    address: joinPresent([title, detail], ', '),
    coordinates: { latitude, longitude },
  };
}

// A house number as typed ("80", "12B"): up to four digits on their own, so that a postcode
// such as "28013" or "1150-245" is not taken for one.
const HOUSE_NUMBER_PATTERN = /(?:^|[\s,])(\d{1,4}[a-zA-Z]?)(?=$|[\s,])/;
const STREET_FEATURE_TYPE = 'street';

/**
 * Photon often answers "Rua Martim Vaz 80" with the street alone: picking it
 * must not lose the number that was typed, so it is added to the street.
 */
function keepTypedHouseNumber(feature: PhotonFeature, query: string): PhotonFeature {
  const { properties } = feature;
  const houseNumber = HOUSE_NUMBER_PATTERN.exec(query)?.[1];
  if (
    houseNumber === undefined ||
    properties.type !== STREET_FEATURE_TYPE ||
    properties.housenumber !== undefined
  ) {
    return feature;
  }
  const street = properties.street ?? properties.name;
  return {
    ...feature,
    properties: { ...properties, name: undefined, street, housenumber: houseNumber },
  };
}

/** Reads Photon's GeoJSON, skipping any feature it cannot make sense of. */
export function readPhotonAnswer(answer: unknown, query = '') {
  const parsed = photonAnswerSchema.safeParse(answer);
  if (!parsed.success) {
    return undefined;
  }
  const suggestions = parsed.data.features.flatMap((feature) => {
    const parsedFeature = photonFeatureSchema.safeParse(feature);
    const suggestion = parsedFeature.success
      ? toAddressSuggestion(keepTypedHouseNumber(parsedFeature.data, query))
      : undefined;
    return suggestion === undefined ? [] : [suggestion];
  });
  const seenAddresses = new Set<string>();
  return suggestions.filter((suggestion) => {
    const isNew = !seenAddresses.has(suggestion.address);
    seenAddresses.add(suggestion.address);
    return isNew;
  });
}

export interface PhotonDependencies {
  readonly fetchFunction: typeof fetch;
  readonly isOnline: () => boolean;
}

// By name rather than `instanceof DOMException`, which differs between browsing contexts.
function isAbort(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'name' in error && error.name === 'AbortError'
  );
}

/** Asks Photon for the places that match `query`. A search cancelled by newer typing rejects. */
export function createPhotonAddressSearch(dependencies: PhotonDependencies) {
  return async function searchAddresses(params: {
    readonly query: string;
    readonly signal?: AbortSignal | undefined;
  }): Promise<AddressSuggestionsResult> {
    const url = new URL(PHOTON_SEARCH_URL);
    url.searchParams.set('q', params.query);
    url.searchParams.set('limit', String(MAXIMUM_ADDRESS_SUGGESTIONS));
    try {
      const response = await dependencies.fetchFunction(url, { signal: params.signal ?? null });
      if (!response.ok) {
        return fail('unavailable');
      }
      const suggestions = readPhotonAnswer(await response.json(), params.query);
      return suggestions === undefined ? fail('unavailable') : succeed(suggestions);
    } catch (error) {
      if (isAbort(error)) {
        throw error;
      }
      return fail(dependencies.isOnline() ? 'unavailable' : 'offline');
    }
  };
}
