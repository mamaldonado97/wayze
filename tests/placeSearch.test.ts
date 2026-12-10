import { describe, expect, it, vi } from 'vitest';
import {
  formatAirportName,
  MAXIMUM_AIRPORT_SUGGESTIONS,
  normalizeSearchText,
  searchAirports,
} from '../src/domain/places';
import { readAirportCatalog, readPhotonAnswer } from '../src/infrastructure/places';
import { createPhotonAddressSearch } from '../src/infrastructure/places/photonAddressSearch';
import bundledAirports from '../src/infrastructure/places/airports.json';
import { formatCountryName } from '../src/shared/i18n';
import { LISBON_AIRPORT, PORTO_AIRPORT } from './fakes/fakePlaceSearch';

const airports = readAirportCatalog(bundledAirports);

function findCodes(query: string): string[] {
  return searchAirports(airports, query).map((airport) => airport.iataCode);
}

describe('the bundled airport list', () => {
  it('has the airports with scheduled flights, each one readable', () => {
    expect(airports.length).toBe((bundledAirports as unknown[]).length);
    expect(airports.find((airport) => airport.iataCode === 'LIS')).toMatchObject({
      name: 'Lisbon Humberto Delgado Airport',
      city: 'Lisboa',
      countryCode: 'PT',
    });
  });

  it('skips an entry that does not fit instead of failing the list', () => {
    expect(readAirportCatalog([['LIS', 'Lisbon'], ...bundledAirports.slice(0, 2)])).toHaveLength(2);
    expect(readAirportCatalog('not a list')).toEqual([]);
  });
});

describe('searchAirports', () => {
  it('finds an airport by its IATA code first', () => {
    expect(findCodes('LIS')[0]).toBe('LIS');
    expect(findCodes('mad')[0]).toBe('MAD');
  });

  it('finds airports by their city in Spanish, in English or in the local language', () => {
    expect(findCodes('Praga')).toContain('PRG');
    expect(findCodes('Atenas')).toContain('ATH');
    expect(findCodes('Lisbon')).toContain('LIS');
    expect(findCodes('Praha')).toContain('PRG');
  });

  it('ignores case and accents, and matches the start of any word of the name', () => {
    expect(findCodes('malaga')).toContain('AGP');
    expect(findCodes('sa carneiro')).toContain('OPO');
    expect(findCodes('humberto')).toContain('LIS');
  });

  it('suggests a few airports at most, and none for an empty text', () => {
    expect(findCodes('a').length).toBeLessThanOrEqual(MAXIMUM_AIRPORT_SUGGESTIONS);
    expect(findCodes('  ')).toEqual([]);
  });

  it('ranks the city before an airport that only mentions it', () => {
    expect(searchAirports([PORTO_AIRPORT, LISBON_AIRPORT], 'lis').map((a) => a.iataCode)).toEqual([
      'LIS',
    ]);
    expect(normalizeSearchText(' Málaga ')).toBe('malaga');
  });

  it('writes the airport as the form keeps it, with its code', () => {
    expect(formatAirportName(LISBON_AIRPORT)).toBe('Lisbon Humberto Delgado Airport (LIS)');
    expect(formatCountryName('PT')).toBe('Portugal');
    expect(formatCountryName('??')).toBe('??');
  });
});

const PHOTON_ANSWER = {
  type: 'FeatureCollection',
  features: [
    {
      geometry: { type: 'Point', coordinates: [-9.1382481, 38.7166775] },
      properties: {
        street: 'Rua Martim Vaz',
        housenumber: '80',
        postcode: '1150-245',
        city: 'Lisboa',
        country: 'Portugal',
      },
    },
    {
      geometry: { type: 'Point', coordinates: [-9.14, 38.71] },
      properties: {
        name: 'Hotel Mundial',
        street: 'Praça Martim Moniz',
        housenumber: '2',
        city: 'Lisboa',
        country: 'Portugal',
      },
    },
    // The same place twice, and one with nothing to show: both are left out.
    {
      geometry: { type: 'Point', coordinates: [-9.14, 38.71] },
      properties: {
        name: 'Hotel Mundial',
        street: 'Praça Martim Moniz',
        housenumber: '2',
        city: 'Lisboa',
        country: 'Portugal',
      },
    },
    { geometry: { type: 'Point', coordinates: [0, 0] }, properties: {} },
    { geometry: { type: 'LineString' }, properties: { name: 'No point' } },
  ],
};

describe('reading Photon', () => {
  it('turns each place into a suggestion with its address and position', () => {
    expect(readPhotonAnswer(PHOTON_ANSWER)).toEqual([
      {
        title: 'Rua Martim Vaz 80',
        detail: '1150-245 Lisboa, Portugal',
        address: 'Rua Martim Vaz 80, 1150-245 Lisboa, Portugal',
        coordinates: { latitude: 38.7166775, longitude: -9.1382481 },
      },
      {
        title: 'Hotel Mundial',
        detail: 'Praça Martim Moniz 2, Lisboa, Portugal',
        address: 'Hotel Mundial, Praça Martim Moniz 2, Lisboa, Portugal',
        coordinates: { latitude: 38.71, longitude: -9.14 },
      },
    ]);
    expect(readPhotonAnswer({ error: 'bad request' })).toBeUndefined();
  });

  it('keeps the house number typed when Photon only finds the street', () => {
    const street = {
      features: [
        {
          geometry: { type: 'Point', coordinates: [-9.1382756, 38.7163918] },
          properties: {
            type: 'street',
            name: 'Rua de Martim Vaz',
            postcode: '1150-306',
            city: 'Lisboa',
            country: 'Portugal',
          },
        },
      ],
    };
    const [withNumber] = readPhotonAnswer(street, 'Rua Martim Vaz 80, Lisboa') ?? [];
    expect(withNumber?.address).toBe('Rua de Martim Vaz 80, 1150-306 Lisboa, Portugal');
    const [withPostcode] = readPhotonAnswer(street, 'Rua Martim Vaz, 1150-245 Lisboa') ?? [];
    expect(withPostcode?.title).toBe('Rua de Martim Vaz');
    const [withLongPostcode] = readPhotonAnswer(street, 'Calle Mayor 28013 Madrid') ?? [];
    expect(withLongPostcode?.title).toBe('Rua de Martim Vaz');
  });
});

function answerWith(response: Response) {
  return vi.fn<typeof fetch>(() => Promise.resolve(response));
}

function failWith(error: Error) {
  return vi.fn<typeof fetch>(() => Promise.reject(error));
}

describe('the Photon address search', () => {
  it('asks for a few places that match the text', async () => {
    const fetchFunction = answerWith(Response.json(PHOTON_ANSWER));
    const search = createPhotonAddressSearch({ fetchFunction, isOnline: () => true });
    const result = await search({ query: 'Rua Martim Vaz' });
    expect(result.ok ? result.value.length : 0).toBe(2);
    const [url] = fetchFunction.mock.calls[0] ?? [];
    expect(url instanceof URL ? url.href : url).toBe(
      'https://photon.komoot.io/api/?q=Rua+Martim+Vaz&limit=5',
    );
  });

  it('tells a failed search from a lost connection', async () => {
    const failing = createPhotonAddressSearch({
      fetchFunction: answerWith(new Response('', { status: 503 })),
      isOnline: () => true,
    });
    expect(await failing({ query: 'Lisboa' })).toEqual({ ok: false, error: 'unavailable' });
    const unreadable = createPhotonAddressSearch({
      fetchFunction: answerWith(Response.json({ nothing: true })),
      isOnline: () => true,
    });
    expect(await unreadable({ query: 'Lisboa' })).toEqual({ ok: false, error: 'unavailable' });
    const offline = createPhotonAddressSearch({
      fetchFunction: failWith(new TypeError('Failed to fetch')),
      isOnline: () => false,
    });
    expect(await offline({ query: 'Lisboa' })).toEqual({ ok: false, error: 'offline' });
  });

  it('gives up quietly on a search replaced by newer typing', async () => {
    const search = createPhotonAddressSearch({
      fetchFunction: failWith(new DOMException('Aborted', 'AbortError')),
      isOnline: () => true,
    });
    await expect(search({ query: 'Lisboa' })).rejects.toThrow('Aborted');
  });
});
