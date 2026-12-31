import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/domain/schedule';
import {
  createEmptyTripForm,
  applyTripFormChanges,
  expectsPassportControl,
  isFormDayTrip,
  canGiveStartingPoint,
  listFormTripDates,
  readTripFormValues,
  stepTravelerCount,
  validateTripForm,
  type TripFormValues,
} from '../src/features/planner/model/tripForm';

const TODAY = '2026-11-28' as IsoDate;

function lisbonForm(changes: Partial<TripFormValues> = {}): TripFormValues {
  return {
    ...createEmptyTripForm(),
    destination: 'Lisboa',
    startDate: '2026-12-11',
    endDate: '2026-12-13',
    travelerCount: '2',
    arrivalDate: '2026-12-11',
    arrivalTime: '23:55',
    arrivalAirport: 'Aeropuerto Humberto Delgado (LIS)',
    departureDate: '2026-12-13',
    departureTime: '21:45',
    departureAirport: 'Aeropuerto Humberto Delgado (LIS)',
    accommodationAddress: 'Rua Martim Vaz 80, Lisboa',
    restDates: ['2026-12-11'],
    ...changes,
  };
}

describe('passport control on the way back', () => {
  const pickArrival = (arrivalAirport: string, arrivalCountryCode: string) =>
    applyTripFormChanges(createEmptyTripForm(), { arrivalAirport, arrivalCountryCode });

  it('follows the airport picked, also when the return one is copied from the arrival', () => {
    expect(expectsPassportControl(pickArrival('Heathrow (LHR)', 'GB'))).toBe(true);
    expect(expectsPassportControl(pickArrival('Lisboa (LIS)', 'PT'))).toBe(false);
  });

  it('keeps what the traveller says until the return airport changes', () => {
    const corrected = applyTripFormChanges(pickArrival('Heathrow (LHR)', 'GB'), {
      hasPassportControl: false,
    });
    expect(expectsPassportControl(corrected)).toBe(false);
    expect(expectsPassportControl(applyTripFormChanges(corrected, { diet: 'vegana' }))).toBe(false);
    const elsewhere = applyTripFormChanges(corrected, {
      departureAirport: 'Edinburgh (EDI)',
      departureCountryCode: 'GB',
    });
    expect(expectsPassportControl(elsewhere)).toBe(true);
  });

  it('forgets the country once the airport is typed by hand', () => {
    const typed = applyTripFormChanges(pickArrival('Heathrow (LHR)', 'GB'), {
      departureAirport: 'Beauvais',
    });
    expect(expectsPassportControl(typed)).toBe(false);
  });

  it('goes into the request only when flying', () => {
    const read = (changes: Partial<TripFormValues>) => {
      const result = validateTripForm(lisbonForm(changes), TODAY);
      return result.ok ? result.value.hasPassportControl : 'invalid';
    };
    expect(read({})).toBe(false);
    expect(read({ hasPassportControl: true })).toBe(true);
    expect(read({ hasPassportControl: true, travelMode: 'car' })).toBeUndefined();
  });
});

describe('validateTripForm', () => {
  it('turns a complete form into the trip request', () => {
    const result = validateTripForm(lisbonForm({ destination: '  Lisboa ', mustSee: ' ' }), TODAY);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.value).toMatchObject({
      destination: 'Lisboa',
      travelerCount: 2,
      luggage: 'carryOnOnly',
      travel: {
        mode: 'flight',
        arrival: {
          dateTime: { date: '2026-12-11', minutesOfDay: 23 * 60 + 55 },
          airport: 'Aeropuerto Humberto Delgado (LIS)',
        },
      },
      restDates: ['2026-12-11'],
      mustSee: undefined,
      createdOn: TODAY,
    });
  });

  it('reports every missing required field', () => {
    const result = validateTripForm(createEmptyTripForm(), TODAY);
    expect(result.ok ? {} : result.error).toEqual({
      destination: 'Este dato es obligatorio.',
      arrivalAirport: 'Este dato es obligatorio.',
      departureAirport: 'Este dato es obligatorio.',
      accommodationAddress: 'Este dato es obligatorio.',
      startDate: 'Indica una fecha válida.',
      endDate: 'Indica una fecha válida.',
    });
  });

  it.each([
    [{ endDate: '2026-12-10' }, 'endDate', 'anterior al primero'],
    [{ endDate: '2027-01-30' }, 'endDate', 'como mucho 14 días'],
    [{ travelerCount: '0' }, 'travelerCount', 'Entre 1 y'],
    [{ arrivalTime: '' }, 'arrivalTime', 'Indica la hora'],
    [{ arrivalDate: '' }, 'arrivalDate', 'Indica una fecha válida'],
    [{ arrivalDate: '2026-12-09' }, 'arrivalDate', 'entre el primer y el último día'],
    [{ departureDate: '2026-12-14' }, 'departureDate', 'entre el primer y el último día'],
    [{ departureTime: '' }, 'departureTime', 'Indica la hora'],
    [
      { departureDate: '2026-12-11', departureTime: '20:00' },
      'departureTime',
      'posterior a la llegada',
    ],
    [
      { arrivalDate: '2026-12-12', departureDate: '2026-12-11' },
      'departureDate',
      'posterior a la llegada',
    ],
  ] as const)('rejects %o in %s', (changes, field, message) => {
    const result = validateTripForm(lisbonForm(changes), TODAY);
    expect(result.ok ? undefined : result.error[field]).toContain(message);
  });

  it('asks for no airport when travelling by car', () => {
    const result = validateTripForm(
      lisbonForm({ travelMode: 'car', arrivalAirport: '', departureAirport: ' ' }),
      TODAY,
    );
    expect(result.ok ? result.value.travel : undefined).toEqual({
      mode: 'car',
      arrival: { dateTime: { date: '2026-12-11', minutesOfDay: 23 * 60 + 55 } },
      departure: { dateTime: { date: '2026-12-13', minutesOfDay: 21 * 60 + 45 } },
    });
  });

  it('still asks for both times when travelling by car', () => {
    const result = validateTripForm(lisbonForm({ travelMode: 'car', departureTime: '' }), TODAY);
    expect(result.ok ? undefined : result.error.departureTime).toContain('Indica la hora');
  });

  it('asks for no accommodation on a day trip, and leaves out one typed before', () => {
    const dayTrip = lisbonForm({
      endDate: '2026-12-11',
      arrivalTime: '08:00',
      departureDate: '2026-12-11',
      accommodationAddress: 'Rua Martim Vaz 80, Lisboa',
    });
    const result = validateTripForm(dayTrip, TODAY);
    expect(result.ok ? result.value.accommodationAddress : 'invalid').toBeUndefined();
    const withoutAccommodation = validateTripForm({ ...dayTrip, accommodationAddress: '' }, TODAY);
    expect(withoutAccommodation.ok).toBe(true);
    expect(isFormDayTrip(dayTrip)).toBe(true);
    expect(isFormDayTrip(lisbonForm())).toBe(false);
  });

  it('takes a starting point only on a day trip by car', () => {
    const dayTripByCar = lisbonForm({
      travelMode: 'car',
      endDate: '2026-12-11',
      arrivalTime: '08:00',
      departureDate: '2026-12-11',
      startingPoint: ' Parque Martim Moniz ',
    });
    expect(canGiveStartingPoint(dayTripByCar)).toBe(true);
    const byCar = validateTripForm(dayTripByCar, TODAY);
    expect(byCar.ok ? byCar.value.startingPointAddress : undefined).toBe('Parque Martim Moniz');
    const empty = validateTripForm({ ...dayTripByCar, startingPoint: '' }, TODAY);
    expect(empty.ok ? empty.value.startingPointAddress : 'invalid').toBeUndefined();
    const byPlane = { ...dayTripByCar, travelMode: 'flight' as const };
    expect(canGiveStartingPoint(byPlane)).toBe(false);
    const longerTrip = lisbonForm({ travelMode: 'car', startingPoint: 'Parque Martim Moniz' });
    const longer = validateTripForm(longerTrip, TODAY);
    expect(longer.ok ? longer.value.startingPointAddress : 'invalid').toBeUndefined();
  });

  it('asks for the accommodation on longer trips', () => {
    const result = validateTripForm(lisbonForm({ accommodationAddress: ' ' }), TODAY);
    expect(result.ok ? undefined : result.error.accommodationAddress).toBe(
      'Este dato es obligatorio.',
    );
  });

  it('drops rest days left over from other dates', () => {
    const result = validateTripForm(lisbonForm({ restDates: ['2026-12-01', '2026-12-12'] }), TODAY);
    expect(result.ok ? result.value.restDates : []).toEqual(['2026-12-12']);
  });
});

describe('trip form helpers', () => {
  it('steps the traveller count between one and the maximum', () => {
    expect(stepTravelerCount('2', 1)).toBe('3');
    expect(stepTravelerCount('2', -1)).toBe('1');
    expect(stepTravelerCount('1', -1)).toBe('1');
    expect(stepTravelerCount('20', 1)).toBe('20');
    expect(stepTravelerCount('', 1)).toBe('1');
    expect(stepTravelerCount('', -1)).toBe('1');
  });

  it('lists the trip dates only for a valid, short enough range', () => {
    expect(listFormTripDates(lisbonForm())).toEqual(['2026-12-11', '2026-12-12', '2026-12-13']);
    expect(listFormTripDates(lisbonForm({ endDate: '' }))).toEqual([]);
    expect(listFormTripDates(lisbonForm({ endDate: '2027-02-01' }))).toEqual([]);
  });

  it('restores a saved form, or starts afresh from something unreadable', () => {
    expect(readTripFormValues(lisbonForm())).toEqual(lisbonForm());
    expect(readTripFormValues('roto')).toEqual(createEmptyTripForm());
    expect(readTripFormValues({ destination: 'Oporto', pace: 'muy rápido' })).toMatchObject({
      destination: 'Oporto',
      pace: 'normal',
      travelMode: 'flight',
    });
  });

  it('fills the flight dates with the trip dates until they are changed by hand', () => {
    const empty = createEmptyTripForm();
    const withStart = applyTripFormChanges(empty, { startDate: '2026-12-11' });
    const withEnd = applyTripFormChanges(withStart, { endDate: '2026-12-13' });
    expect([withEnd.arrivalDate, withEnd.departureDate]).toEqual(['2026-12-11', '2026-12-13']);
    const movedStart = applyTripFormChanges(withEnd, { startDate: '2026-12-10' });
    expect(movedStart.arrivalDate).toBe('2026-12-10');
    const handPicked = applyTripFormChanges(movedStart, { arrivalDate: '2026-12-11' });
    expect(applyTripFormChanges(handPicked, { startDate: '2026-12-09' }).arrivalDate).toBe(
      '2026-12-11',
    );
  });

  it('fills the return airport with the arrival one until it is changed by hand', () => {
    const lisbon = 'Aeropuerto Humberto Delgado (LIS)';
    const typing = applyTripFormChanges(createEmptyTripForm(), { arrivalAirport: 'Lis' });
    const picked = applyTripFormChanges(typing, { arrivalAirport: lisbon });
    expect(picked.departureAirport).toBe(lisbon);
    const porto = 'Aeropuerto Francisco Sá Carneiro (OPO)';
    const handPicked = applyTripFormChanges(picked, { departureAirport: porto });
    const changedArrival = applyTripFormChanges(handPicked, { arrivalAirport: 'Faro (FAO)' });
    expect([changedArrival.arrivalAirport, changedArrival.departureAirport]).toEqual([
      'Faro (FAO)',
      porto,
    ]);
  });
});
