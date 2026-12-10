import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/domain/schedule';
import { validatePlanValue } from '../src/features/import';
import { buildTripPrompt } from '../src/features/planner';
import {
  applyTripFormChanges,
  createEmptyTripForm,
  validateTripForm,
  type TripFormValues,
} from '../src/features/planner/model/tripForm';
import { serializeTripRequest, toTripRequest, tripRequestSchema } from '../src/schema';
import { es } from '../src/shared/i18n';
import { LISBON_ACCOMMODATION } from './fakes/fakePlaceSearch';
import { loadV4Plan, loadV4RequestValue, type JsonObject } from './fixtures/v4Fixture';

const TODAY = '2026-11-28' as IsoDate;
const PICKED_COORDINATES = { latitude: 38.7166775, longitude: -9.1382481 };

function lisbonForm(changes: Partial<TripFormValues> = {}): TripFormValues {
  return {
    ...createEmptyTripForm(),
    destination: 'Lisboa',
    startDate: '2026-12-11',
    endDate: '2026-12-13',
    arrivalDate: '2026-12-11',
    arrivalTime: '23:55',
    arrivalAirport: 'Lisbon Humberto Delgado Airport (LIS)',
    departureDate: '2026-12-13',
    departureTime: '21:45',
    departureAirport: 'Lisbon Humberto Delgado Airport (LIS)',
    accommodationAddress: LISBON_ACCOMMODATION.address,
    accommodationCoordinates: LISBON_ACCOMMODATION.coordinates,
    ...changes,
  };
}

function requestOf(values: TripFormValues) {
  const result = validateTripForm(values, TODAY);
  if (!result.ok) {
    throw new Error('The form did not validate');
  }
  return result.value;
}

describe('an address picked from the suggestions', () => {
  it('keeps its position with the trip request', () => {
    expect(requestOf(lisbonForm()).baseCoordinates).toEqual(LISBON_ACCOMMODATION.coordinates);
  });

  it('loses its position once the address is typed by hand', () => {
    const edited = applyTripFormChanges(lisbonForm(), { accommodationAddress: 'Rua Martim Vaz' });
    expect(edited.accommodationCoordinates).toBeNull();
    const picked = applyTripFormChanges(edited, {
      accommodationAddress: LISBON_ACCOMMODATION.address,
      accommodationCoordinates: LISBON_ACCOMMODATION.coordinates,
    });
    expect(picked.accommodationCoordinates).toEqual(LISBON_ACCOMMODATION.coordinates);
  });

  it('is the starting point on a day trip by car, and nothing on one by plane', () => {
    const dayTrip = lisbonForm({
      endDate: '2026-12-11',
      arrivalTime: '08:00',
      departureDate: '2026-12-11',
      startingPoint: 'Parque Martim Moniz, Lisboa',
      startingPointCoordinates: PICKED_COORDINATES,
    });
    expect(requestOf({ ...dayTrip, travelMode: 'car' }).baseCoordinates).toEqual(
      PICKED_COORDINATES,
    );
    expect(requestOf({ ...dayTrip, travelMode: 'car', startingPoint: ' ' }).baseCoordinates).toBe(
      undefined,
    );
    expect(requestOf(dayTrip).baseCoordinates).toBeUndefined();
  });
});

describe('a trip whose accommodation was picked from the suggestions', () => {
  function loadLocatedRequestValue(): JsonObject {
    const request = loadV4RequestValue();
    request.aloj_lat = PICKED_COORDINATES.latitude;
    request.aloj_lng = PICKED_COORDINATES.longitude;
    return request;
  }

  it('saves the position with the form and reads it back the same', () => {
    const request = toTripRequest(tripRequestSchema.parse(loadLocatedRequestValue()));
    expect(request.baseCoordinates).toEqual(PICKED_COORDINATES);
    const saved = serializeTripRequest(request);
    expect(saved).toMatchObject({ aloj_lat: 38.7166775, aloj_lng: -9.1382481 });
    expect(toTripRequest(tripRequestSchema.parse(saved))).toEqual(request);
  });

  it('places the accommodation where it was picked, whatever the AI wrote', () => {
    const plan = loadV4Plan();
    const trip = plan.viaje as JsonObject;
    trip.aloj_lat = 40;
    trip.aloj_lng = -3;
    const report = validatePlanValue({
      request: tripRequestSchema.parse(loadLocatedRequestValue()),
      plan,
    });
    expect(report.trip?.overview.accommodationCoordinates).toEqual(PICKED_COORDINATES);
    // Without coordinates from the AI it is not approximate either.
    Reflect.deleteProperty(trip, 'aloj_lat');
    Reflect.deleteProperty(trip, 'aloj_lng');
    const withoutAiCoordinates = validatePlanValue({
      request: tripRequestSchema.parse(loadLocatedRequestValue()),
      plan,
    });
    expect(withoutAiCoordinates.trip?.notices.map((notice) => notice.message)).not.toContain(
      es.tripNotices.accommodationApproximate,
    );
  });

  it('gives the AI the position instead of asking for it', () => {
    const prompt = buildTripPrompt(
      toTripRequest(tripRequestSchema.parse(loadLocatedRequestValue())),
    );
    expect(prompt).toContain(
      '- Alojamiento: Rua Martim Vaz 80, Lisboa (coordenadas 38.716678,-9.138248)',
    );
    expect(prompt).not.toContain('- aloj_lat');
    expect(prompt).not.toContain('- aloj_lng');
  });
});
