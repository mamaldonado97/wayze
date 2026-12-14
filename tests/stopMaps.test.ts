import { describe, expect, it } from 'vitest';
import type { IsoDate } from '../src/domain/schedule';
import { buildDayView } from '../src/features/itinerary/model/dayView';
import { buildPlaceView } from '../src/features/itinerary/model/placeView';
import { atLisbonTime, loadLisbonTrip } from './fixtures/lisbonTrip';

const trip = loadLisbonTrip();
const FIRST_DAY = '2026-12-11' as IsoDate;
const LAST_DAY = '2026-12-13' as IsoDate;

function buildDay(params: {
  readonly date: IsoDate;
  readonly now: Date;
  readonly visitedStopIds?: readonly string[];
}) {
  return buildDayView({
    trip,
    tripId: 'trip',
    date: params.date,
    visitedStopIds: params.visitedStopIds ?? [],
    mealSelections: {},
    bookings: {},
    dayChanges: {},
    focus: undefined,
    now: params.now,
  });
}

function findStop(stops: ReturnType<typeof buildDay>['stops'], title: string) {
  const stop = stops.find((candidate) => candidate.title === title);
  if (stop === undefined) {
    throw new Error(`No stop titled ${title}`);
  }
  return stop;
}

describe('«Cómo llegar» on each stop of the day', () => {
  it('routes by the plan during the trip, and finds the place before it', () => {
    const during = buildDay({ date: LAST_DAY, now: atLisbonTime(`${LAST_DAY}T09:00`) });
    expect(findStop(during.stops, 'LX Factory').mapsUrl).toMatch(
      /^https:\/\/www\.google\.com\/maps\/dir\/.*&travelmode=transit$/,
    );
    const before = buildDay({ date: LAST_DAY, now: atLisbonTime('2026-11-28T10:00') });
    expect(findStop(before.stops, 'LX Factory').mapsUrl).toMatch(
      /^https:\/\/www\.google\.com\/maps\/search\//,
    );
  });

  it('is left out at the arrival, where the travellers already are, and once a stop is ticked', () => {
    const now = atLisbonTime(`${LAST_DAY}T12:00`);
    const firstDay = buildDay({ date: FIRST_DAY, now });
    expect(firstDay.stops[0]?.mapsUrl).toBeUndefined();
    expect(firstDay.stops[1]?.mapsUrl).toBeDefined();
    const lxFactory = findStop(buildDay({ date: LAST_DAY, now }).stops, 'LX Factory');
    const ticked = buildDay({ date: LAST_DAY, now, visitedStopIds: [lxFactory.stopId] });
    expect(findStop(ticked.stops, 'LX Factory').mapsUrl).toBeUndefined();
  });
});

describe('the place screen', () => {
  const now = atLisbonTime('2026-11-28T10:00');

  it('raises a temporary closure out of the details', () => {
    const [place] = trip.places;
    const closedTrip = {
      ...trip,
      places: trip.places.map((candidate) =>
        candidate === place ? { ...candidate, temporaryClosure: 'Obras hasta enero' } : candidate,
      ),
    };
    const view = buildPlaceView({ trip: closedTrip, placeId: place?.id ?? '', now });
    expect(view?.temporaryClosure).toBe('Obras hasta enero');
    expect(view?.facts.map((fact) => fact.label)).not.toContain('Cierre temporal:');
  });

  it('says nothing of the plan for a place not visited, such as a plan B', () => {
    const visitedIds = new Set(trip.itinerary.map((stop) => stop.refId));
    const notVisited = trip.places.find((place) => !visitedIds.has(place.id));
    const view = buildPlaceView({ trip, placeId: notVisited?.id ?? '', now });
    expect(view?.plannedVisit).toBeUndefined();
    expect(view?.otherDaysHours.length).toBeGreaterThan(0);
  });
});
