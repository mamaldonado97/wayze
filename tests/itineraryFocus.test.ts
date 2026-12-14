import { describe, expect, it } from 'vitest';
import {
  getItineraryFocus,
  getStopId,
  isDayOver,
  listStopsChangedByVisit,
} from '../src/domain/trip';
import type { IsoDate } from '../src/domain/schedule';
import { atLisbonTime, loadLisbonTrip } from './fixtures/lisbonTrip';

const trip = loadLisbonTrip();
const LAST_DAY = '2026-12-13';

/** The id of the stop titled `title` on `date`. */
function findStopIdByTitle(title: string, date = LAST_DAY): string {
  const stop = trip.itinerary.find(
    (candidate) => candidate.date === date && candidate.title === title,
  );
  if (stop === undefined) {
    throw new Error(`No stop titled ${title} on ${date}`);
  }
  return getStopId(stop);
}

/** The stops ticked off when `title` is: it and the earlier ones of its day. */
function tickUpTo(title: string, date = LAST_DAY): string[] {
  return listStopsChangedByVisit({
    trip,
    stopId: findStopIdByTitle(title, date),
    isVisited: true,
  });
}

function focusAt(lisbonTime: string, visitedStopIds: readonly string[] = []) {
  return getItineraryFocus({ trip, now: atLisbonTime(lisbonTime), visitedStopIds });
}

describe('getItineraryFocus', () => {
  it('is the first stop, still to come, before the trip', () => {
    const focus = focusAt('2026-11-28T10:00');
    expect(focus?.stop.title).toBe('Llegada al aeropuerto de Lisboa');
    expect(focus?.isUnderWay).toBe(false);
  });

  it('follows the clock while nothing is ticked off', () => {
    const atLxFactory = focusAt(`${LAST_DAY}T11:30`);
    expect(atLxFactory?.stop.title).toBe('LX Factory');
    expect(atLxFactory?.isUnderWay).toBe(true);
    expect(atLxFactory?.followingStop?.title).toBe('Comida en Belém');

    // On the tram, between the two stops.
    const onTheWay = focusAt(`${LAST_DAY}T12:05`);
    expect(onTheWay?.stop.title).toBe('Comida en Belém');
    expect(onTheWay?.isUnderWay).toBe(false);
  });

  it('stays at the stop not ticked off yet when running late by one stop at most', () => {
    const focus = focusAt(`${LAST_DAY}T12:20`, tickUpTo('Desayuno'));
    expect(focus?.stop.title).toBe('LX Factory');
    expect(focus?.isUnderWay).toBe(true);
    expect(focus?.followingStop?.title).toBe('Comida en Belém');
  });

  it('stays where the ticks are however far behind the clock, all day long', () => {
    const focus = focusAt(`${LAST_DAY}T14:30`, tickUpTo('Desayuno'));
    expect(focus?.stop.title).toBe('LX Factory');
    expect(focus?.followingStop?.title).toBe('Comida en Belém');
  });

  it('keeps how late they run when a stop is ticked off late: the next one is still to do', () => {
    // Still at the LX Factory at 14:30: lunch at 12:15, 15 min away by tram.
    const atLxFactory = focusAt(`${LAST_DAY}T14:30`, tickUpTo('Desayuno'));
    expect(atLxFactory?.minutesLate).toBe(150);

    // Leaving it at 14:30: on the tram to lunch until 14:45.
    const leftAt = {
      [findStopIdByTitle('LX Factory')]: atLisbonTime(`${LAST_DAY}T14:30`).toISOString(),
    };
    const now = atLisbonTime(`${LAST_DAY}T14:33`);
    const onTheTram = getItineraryFocus({
      trip,
      now,
      visitedStopIds: tickUpTo('LX Factory'),
      visitTimes: leftAt,
    });
    expect(onTheTram).toMatchObject({ isUnderWay: false, minutesLate: 150 });
    expect(onTheTram?.stop.title).toBe('Comida en Belém');

    // At lunch from 14:45 to 16:15 and 10 min on foot: 145 min late for the Jerónimos at 14:00,
    // since the plan leaves 5 min to spare between them.
    const atLunch = getItineraryFocus({
      trip,
      now: atLisbonTime(`${LAST_DAY}T14:50`),
      visitedStopIds: tickUpTo('LX Factory'),
      visitTimes: leftAt,
    });
    expect(atLunch?.isUnderWay).toBe(true);
    expect(atLunch?.minutesLate).toBe(145);
  });

  it('starts a new day from the clock, whatever was left unticked the day before', () => {
    const ticks = tickUpTo('Chiado', '2026-12-12');
    expect(focusAt(`${LAST_DAY}T11:30`, ticks)?.stop.title).toBe('LX Factory');
  });

  it('moves ahead of the clock when the travellers are', () => {
    const focus = focusAt(`${LAST_DAY}T11:00`, tickUpTo('LX Factory'));
    expect(focus?.stop.title).toBe('Comida en Belém');
    expect(focus?.isUnderWay).toBe(false);
  });

  it('goes on to a stop that cannot be ticked off once the last one that can is', () => {
    const focus = focusAt(`${LAST_DAY}T18:30`, tickUpTo('Cena temprana en Belém'));
    expect(focus?.stop.title).toBe('Aeropuerto y vuelo de vuelta');
    expect(focus?.followingStop).toBeUndefined();
  });

  it('ignores ticks on a later day than the clock', () => {
    expect(focusAt('2026-12-12T10:00', tickUpTo('LX Factory'))?.stop.date).toBe('2026-12-12');
  });

  it('is undefined after the trip', () => {
    expect(focusAt('2026-12-14T12:00')).toBeUndefined();
  });
});

describe('isDayOver', () => {
  const isOverAt = (date: string, lisbonTime: string) =>
    isDayOver({ trip, date: date as IsoDate, now: atLisbonTime(lisbonTime) });

  it('ends a day with its last stop, even past midnight', () => {
    // The first day lands at 23:55 and reaches the accommodation at 00:35.
    expect(isOverAt('2026-12-11', '2026-12-12T00:20')).toBe(false);
    expect(isOverAt('2026-12-11', '2026-12-12T02:00')).toBe(true);
    expect(isOverAt(LAST_DAY, `${LAST_DAY}T18:00`)).toBe(false);
    expect(isOverAt(LAST_DAY, '2026-12-14T10:00')).toBe(true);
  });

  it('ends a day without stops when its date has passed', () => {
    expect(isOverAt('2026-12-10', '2026-12-10T23:00')).toBe(false);
    expect(isOverAt('2026-12-10', '2026-12-11T00:10')).toBe(true);
  });
});
