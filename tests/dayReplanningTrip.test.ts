import { describe, expect, it } from 'vitest';
import {
  buildDayScheduleInput,
  getDelayContext,
  rescheduleDay,
  type DayAdjustment,
} from '../src/domain/replanning';
import type { IsoDate } from '../src/domain/schedule';
import type { Bookings, MealSelections } from '../src/domain/trip';
import { at, buildBookedBelemDay, BELEM_STOPS } from './fixtures/belemDay';
import { atLisbonTime, loadLisbonTrip } from './fixtures/lisbonTrip';

const LAST_DAY = '2026-12-13' as IsoDate;
const ARRIVAL_DAY = '2026-12-11' as IsoDate;
const JERONIMOS_STOP_ID = '3-4';
const LUNCH_STOP_ID = '3-3';

function buildLastDay(
  options: {
    readonly bookings?: Bookings;
    readonly mealSelections?: MealSelections;
    readonly adjustments?: readonly DayAdjustment[];
  } = {},
) {
  return buildDayScheduleInput({
    trip: loadLisbonTrip(),
    date: LAST_DAY,
    bookings: options.bookings ?? {},
    mealSelections: options.mealSelections ?? {},
    adjustments: options.adjustments ?? [],
  });
}

describe('buildDayScheduleInput', () => {
  it('takes the stops of the date as planned, and the departure up to the airport buffer', () => {
    const input = buildLastDay();
    expect(input.stops.map((stop) => stop.stopId)).toEqual([
      '3-1',
      '3-2',
      '3-3',
      '3-4',
      '3-5',
      '3-6',
      '3-7',
      '3-8',
      '3-9',
    ]);
    expect(input.stops.at(-1)?.plannedStart).toBe(at('19:25'));
    // 21:45 flight, carry-on only: at the airport 90 minutes before.
    expect(input.latestStartByStopId).toEqual(new Map([['3-9', at('20:15')]]));
    expect(input.fixedStartByStopId.size).toBe(0);
  });

  it('fixes a booked visit at the booking time; a booking without time only marks it booked', () => {
    const withTime = buildLastDay({ bookings: { L11: { time: '14:30', note: undefined } } });
    expect(withTime.fixedStartByStopId).toEqual(new Map([[JERONIMOS_STOP_ID, at('14:30')]]));
    const withoutTime = buildLastDay({ bookings: { L11: { time: undefined, note: 'Q7' } } });
    expect(withoutTime.fixedStartByStopId.size).toBe(0);
    expect(withoutTime.stops.find((stop) => stop.stopId === JERONIMOS_STOP_ID)?.hasBooking).toBe(
      true,
    );
  });

  it('offers the other options of a meal, around the one chosen', () => {
    const input = buildLastDay({ mealSelections: { [LUNCH_STOP_ID]: 'R14' } });
    const lunch = input.stops.find((stop) => stop.stopId === LUNCH_STOP_ID);
    expect(lunch?.mealAlternatives.map((option) => option.restaurantId)).toEqual(['R13', 'R15']);
  });

  it('takes the must-see places and booking slots from the plan', () => {
    const trip = loadLisbonTrip();
    expect(trip.places.find((place) => place.id === 'L11')).toMatchObject({
      isMustSee: true,
      entrySlotMinutes: 30,
    });
    expect(trip.places.find((place) => place.id === 'L12')).toMatchObject({
      isMustSee: false,
      entrySlotMinutes: undefined,
    });
    const mustSeeIds = buildLastDay()
      .stops.filter((stop) => stop.isMustSee)
      .map((stop) => stop.stopId);
    expect(mustSeeIds).toEqual([JERONIMOS_STOP_ID]);
  });

  it('ignores the opening hours of a place seen only from outside', () => {
    const padrao = buildLastDay().stops.find((stop) => stop.stopId === '3-6');
    expect(padrao?.recommendation).toBe('exteriorOnly');
    expect(padrao?.openingIntervals).toBeUndefined();
  });

  it('fixes the arrival and runs the times after midnight past 24:00', () => {
    const input = buildDayScheduleInput({
      trip: loadLisbonTrip(),
      date: ARRIVAL_DAY,
      bookings: {},
      mealSelections: {},
      adjustments: [],
    });
    expect(input.fixedStartByStopId).toEqual(new Map([['1-1', at('23:55')]]));
    expect(input.stops[1]?.plannedStart).toBe(at('24:35'));
  });

  it('keeps the whole Lisbon plan as it is, and absorbs a delay in the departure margin', () => {
    expect(rescheduleDay(buildLastDay()).scheduledStops.map((stop) => stop.shiftMinutes)).toEqual(
      Array.from({ length: 9 }, () => 0),
    );
    const late = rescheduleDay(
      buildLastDay({ adjustments: [{ kind: 'delay', stopId: '3-8', minutes: 30 }] }),
    );
    expect(late.deficits).toEqual([]);
    expect(late.margins).toEqual([{ anchorStopId: '3-9', minutes: 20 }]);
  });
});

describe('getDelayContext', () => {
  const scheduledStops = rescheduleDay(buildBookedBelemDay()).scheduledStops;

  const visitedBeforeLunch = [
    BELEM_STOPS.breakfast.stopId,
    BELEM_STOPS.jeronimos.stopId,
    BELEM_STOPS.pasteis.stopId,
  ];

  function contextAt(
    time: string,
    options: { timeZone?: string; visitedStopIds?: readonly string[] } = {},
  ) {
    return getDelayContext({
      scheduledStops,
      date: LAST_DAY,
      now: atLisbonTime(`2026-12-13T${time}`),
      timeZone: options.timeZone ?? 'Europe/Lisbon',
      visitedStopIds: options.visitedStopIds ?? [],
    });
  }

  it('finds the travellers still at lunch when they ticked off the stops before it', () => {
    expect(contextAt('15:15', { visitedStopIds: visitedBeforeLunch })).toMatchObject({
      stop: { stop: { stopId: BELEM_STOPS.lunch.stopId } },
      isUnderWay: true,
      estimatedMinutes: 25,
    });
  });

  it('goes by the clock alone while nothing is ticked off', () => {
    // Lunch ends at 14:50 and the Padrão starts at 15:00.
    expect(contextAt('15:15')).toMatchObject({
      stop: { stop: { stopId: BELEM_STOPS.padrao.stopId } },
      estimatedMinutes: undefined,
    });
  });

  it('rounds the estimate to 5 minutes', () => {
    expect(contextAt('15:02', { visitedStopIds: visitedBeforeLunch })?.estimatedMinutes).toBe(10);
  });

  it('estimates nothing while the stop under way is on time', () => {
    expect(contextAt('13:40')).toMatchObject({ isUnderWay: true, estimatedMinutes: undefined });
  });

  it('uses the trip time zone, not the phone one: Madrid is an hour ahead of Lisbon', () => {
    // 15:15 in Lisbon is 16:15 in Madrid: in the middle of the LX Factory, on time.
    expect(contextAt('15:15', { timeZone: 'Europe/Madrid' })).toMatchObject({
      stop: { stop: { stopId: BELEM_STOPS.lxFactory.stopId } },
      estimatedMinutes: undefined,
    });
  });

  it('applies the delay from the first stop before the day starts', () => {
    expect(contextAt('08:00')).toMatchObject({
      stop: { stop: { stopId: BELEM_STOPS.breakfast.stopId } },
      isUnderWay: false,
      estimatedMinutes: undefined,
    });
  });

  it('has nothing to say about a day without stops', () => {
    expect(
      getDelayContext({ scheduledStops: [], date: LAST_DAY, now: new Date(), timeZone: 'UTC' }),
    ).toBeUndefined();
  });
});
