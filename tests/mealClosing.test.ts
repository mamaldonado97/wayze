import { describe, expect, it } from 'vitest';
import {
  isMealClosingLimit,
  rescheduleDay,
  withMealClosingLimits,
  type DayAdjustment,
} from '../src/domain/replanning';
import { at, BELEM_STOPS, buildBelemDay } from './fixtures/belemDay';

// Lunch (13:05, 75 min) at a restaurant open 12:00-15:15: ending up to 15 min
// after closing, it has to start by 14:15.
const lunchWithHours = {
  ...BELEM_STOPS.lunch,
  openingIntervals: [
    { startMinutes: at('12:00'), endMinutes: at('15:15') },
    { startMinutes: at('19:00'), endMinutes: at('22:30') },
  ],
};
const LUNCH_ID = BELEM_STOPS.lunch.stopId;

function lateAtPasteis(minutes: number): DayAdjustment {
  return { kind: 'delay', stopId: BELEM_STOPS.pasteis.stopId, minutes };
}

function buildDay(adjustments: readonly DayAdjustment[] = []) {
  return withMealClosingLimits(buildBelemDay({ replacedStops: [lunchWithHours], adjustments }));
}

describe('withMealClosingLimits', () => {
  it('leaves the day alone while every meal still fits its restaurant', () => {
    const input = buildDay([lateAtPasteis(30)]);
    expect(isMealClosingLimit(input, LUNCH_ID)).toBe(false);
    // The departure keeps its own limit, which is not a meal's.
    expect(isMealClosingLimit(input, BELEM_STOPS.departure.stopId)).toBe(false);
    expect(input.latestStartByStopId.size).toBe(1);
  });

  it('turns a delay past the closing time into a deficit at the meal', () => {
    // Late at the Pastéis: lunch would start at 14:25, ten minutes past its 14:15 limit.
    const input = buildDay([lateAtPasteis(80)]);
    expect(input.latestStartByStopId.get(LUNCH_ID)).toBe(at('14:15'));
    expect(isMealClosingLimit(input, LUNCH_ID)).toBe(true);
    const lunchDeficit = rescheduleDay(input).deficits.find(
      (deficit) => deficit.anchorStopId === LUNCH_ID,
    );
    expect(lunchDeficit).toMatchObject({ minutes: 10 });
    // The stops before lunch can give the time back.
    expect(lunchDeficit?.segmentStopIds).toContain(BELEM_STOPS.pasteis.stopId);
  });

  it('lets a shorter meal start later, which can be enough', () => {
    const shorter: DayAdjustment = { kind: 'mealDuration', stopId: LUNCH_ID, minutes: 60 };
    expect(isMealClosingLimit(buildDay([lateAtPasteis(80), shorter]), LUNCH_ID)).toBe(false);
    const shortened = buildDay([lateAtPasteis(100), shorter]);
    expect(shortened.latestStartByStopId.get(LUNCH_ID)).toBe(at('14:30'));
  });

  it('leaves alone a meal the plan already put outside the hours', () => {
    const lateLunch = { ...lunchWithHours, plannedStart: at('15:00') };
    const input = withMealClosingLimits(
      buildBelemDay({ replacedStops: [lateLunch], adjustments: [lateAtPasteis(80)] }),
    );
    expect(input.latestStartByStopId.has(LUNCH_ID)).toBe(false);
  });
});
