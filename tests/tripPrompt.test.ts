import { describe, expect, it } from 'vitest';
import type { TripRequest } from '../src/domain/trip';
import {
  planDayRecord,
  planNoticeRecord,
  planPlaceRecord,
  planPracticalInfoRecord,
  planRestaurantRecord,
  planStopRecord,
  planTransportRecord,
  planTripRecord,
  toTripRequest,
  tripRequestSchema,
} from '../src/schema';
import { loadV4RequestValue } from './fixtures/v4Fixture';
import { buildTripPrompt } from '../src/features/planner';

const lisbonRequest: TripRequest = toTripRequest(tripRequestSchema.parse(loadV4RequestValue()));

describe('buildTripPrompt', () => {
  const prompt = buildTripPrompt(lisbonRequest);

  it('is fixed by a snapshot, so any change to what the AI reads is reviewed', () => {
    expect(prompt).toMatchSnapshot();
  });

  it('documents every field of the v4 contract, so prompt and validator agree', () => {
    const records = [
      planTripRecord,
      planDayRecord,
      planStopRecord,
      planPlaceRecord,
      planRestaurantRecord,
      planTransportRecord,
      planPracticalInfoRecord,
      planNoticeRecord,
    ];
    for (const record of records) {
      for (const fieldName of record.fieldNames) {
        expect(prompt).toContain(`- ${fieldName}`);
      }
    }
  });

  it('carries the trip data and only the chosen pace and luggage rules', () => {
    expect(prompt).toContain('- Destino: Lisboa');
    expect(prompt).toContain('(3 días)');
    expect(prompt).not.toContain('aerolínea');
    expect(prompt).toContain('en el aeropuerto 90 min antes');
    expect(prompt).toContain('Con solo equipaje de mano');
    expect(prompt).toContain('Con ritmo activo');
    expect(prompt).not.toContain('Con ritmo relajado');
  });

  it('asks for the places before the days, which depend on their opening hours', () => {
    expect(prompt.indexOf('\nlugares: una lista')).toBeLessThan(
      prompt.indexOf('\ndias: una lista'),
    );
    expect(prompt.indexOf('\nrestaurantes: una lista')).toBeLessThan(
      prompt.indexOf('\ndias: una lista'),
    );
  });

  it('starts each day at the accommodation, only when there is one', () => {
    expect(prompt).toContain('empieza con una parada "alojamiento" de 0 min');
    expect(buildTripPrompt({ ...lisbonRequest, accommodationAddress: undefined })).not.toContain(
      'empieza con una parada "alojamiento"',
    );
  });

  it('asks for estimated meal prices and a plan B that is not already planned', () => {
    expect(prompt).toContain('estímalo con la carta o las reseñas');
    expect(prompt).toContain('que no se visite en ninguna otra parada del viaje');
  });

  it('says today and walks at the pace the app estimates with', () => {
    expect(prompt).toContain(`- Hoy es ${lisbonRequest.createdOn}`);
    expect(prompt).toContain('× 1,35 a 4,5 km/h');
  });

  it('asks to be at the airport two hours before, or three with passport control', () => {
    const promptWith = (hasPassportControl: boolean) =>
      buildTripPrompt({ ...lisbonRequest, hasPassportControl });
    expect(promptWith(false)).toContain('en el aeropuerto 120 min antes');
    expect(promptWith(true)).toContain('en el aeropuerto 180 min antes');
  });

  it('adapts the rules to checked luggage, another pace and an empty form', () => {
    const otherPrompt = buildTripPrompt({
      ...lisbonRequest,
      luggage: 'checkedBag',
      pace: 'relaxed',
      restDates: [],
      mustSee: undefined,
      includesDayTrips: true,
    });
    expect(otherPrompt).toContain('en el aeropuerto 120 min antes');
    expect(otherPrompt).toContain('consigna');
    expect(otherPrompt).toContain('Con ritmo relajado');
    expect(otherPrompt).toContain(
      'Días sin actividades (solo llegada, salida o descanso): ninguno',
    );
    expect(otherPrompt).toContain('- Imprescindibles: sin indicar');
    expect(otherPrompt).toContain('- Excursiones fuera de la ciudad: sí');
  });
});
