import type {
  DayAdjustment,
  DayScheduleInput,
  PlannedStop,
} from '../../src/domain/replanning';
import type { Coordinates } from '../../src/domain/trip';

/** `HH:MM` as minutes from midnight, to keep the test data readable. */
export function at(time: string): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

// Lunch, the Padrão and the Torre lie on one line, 10 minutes' walk apart:
// the Padrão is on the way.
const BELEM_LATITUDE = 38.6936;
function onBelemLine(longitude: number): Coordinates {
  return { latitude: BELEM_LATITUDE, longitude };
}

function plannedStop(stop: Partial<PlannedStop> & Pick<PlannedStop, 'stopId'>): PlannedStop {
  return {
    kind: 'activity',
    plannedStart: 0,
    durationMinutes: 30,
    transferToNext: { mode: 'walk', minutes: 10 },
    coordinates: undefined,
    openingIntervals: undefined,
    recommendation: 'free',
    isMustSee: false,
    hasBooking: false,
    mealAlternatives: [],
    ...stop,
  };
}

/**
 * The third day in Lisbon, as in the mock-ups, with figures that add up:
 * 10 minutes to spare before leaving for the airport once the Jerónimos are
 * booked at 11:30.
 */
export const BELEM_STOPS = {
  breakfast: plannedStop({
    stopId: '3-1',
    kind: 'meal',
    plannedStart: at('09:30'),
    durationMinutes: 35,
    transferToNext: { mode: 'tram', minutes: 55 },
    recommendation: undefined,
  }),
  jeronimos: plannedStop({
    stopId: '3-2',
    plannedStart: at('11:00'),
    durationMinutes: 75,
    transferToNext: { mode: 'walk', minutes: 5 },
    recommendation: 'pay',
  }),
  pasteis: plannedStop({
    stopId: '3-3',
    plannedStart: at('12:20'),
    durationMinutes: 30,
    transferToNext: { mode: 'walk', minutes: 15 },
  }),
  lunch: plannedStop({
    stopId: '3-4',
    kind: 'meal',
    plannedStart: at('13:05'),
    durationMinutes: 75,
    coordinates: onBelemLine(-9.2),
    recommendation: undefined,
  }),
  padrao: plannedStop({
    stopId: '3-5',
    plannedStart: at('14:30'),
    durationMinutes: 15,
    coordinates: onBelemLine(-9.2064),
  }),
  torre: plannedStop({
    stopId: '3-6',
    plannedStart: at('14:55'),
    durationMinutes: 20,
    transferToNext: { mode: 'tram', minutes: 25 },
    coordinates: onBelemLine(-9.2128),
  }),
  lxFactory: plannedStop({
    stopId: '3-7',
    plannedStart: at('15:40'),
    durationMinutes: 90,
    transferToNext: { mode: 'walk', minutes: 20 },
    coordinates: { latitude: 38.7033, longitude: -9.1784 },
  }),
  dinner: plannedStop({
    stopId: '3-8',
    kind: 'meal',
    plannedStart: at('17:30'),
    durationMinutes: 35,
    transferToNext: { mode: 'taxi', minutes: 15 },
    recommendation: undefined,
  }),
  departure: plannedStop({
    stopId: '3-9',
    kind: 'departure',
    // The AI plans the departure at the latest start, leaving free time before it.
    plannedStart: at('19:00'),
    durationMinutes: 140,
    transferToNext: { mode: 'none', minutes: 0 },
    recommendation: undefined,
  }),
} as const;

/** 21:45 flight minus 2 h 45 min at the airport and on the way. */
export const DEPARTURE_ANCHOR = at('19:00');

/** The day's input: the stops (some replaced), a booking time for the Jerónimos and adjustments. */
export function buildBelemDay(
  options: {
    readonly jeronimosBookedAt?: number;
    readonly adjustments?: readonly DayAdjustment[];
    readonly replacedStops?: readonly PlannedStop[];
  } = {},
): DayScheduleInput {
  const { jeronimosBookedAt, adjustments = [], replacedStops = [] } = options;
  const stops = Object.values(BELEM_STOPS).map((stop) => {
    const replaced = replacedStops.find((candidate) => candidate.stopId === stop.stopId);
    const withReplacement = replaced ?? stop;
    return stop === BELEM_STOPS.jeronimos && jeronimosBookedAt !== undefined
      ? { ...withReplacement, hasBooking: true }
      : withReplacement;
  });
  const fixedStartByStopId = new Map<string, number>();
  if (jeronimosBookedAt !== undefined) {
    fixedStartByStopId.set(BELEM_STOPS.jeronimos.stopId, jeronimosBookedAt);
  }
  const latestStartByStopId = new Map([[BELEM_STOPS.departure.stopId, DEPARTURE_ANCHOR]]);
  return { stops, fixedStartByStopId, latestStartByStopId, adjustments };
}

/** The day once the Jerónimos are booked at 11:30, the starting point of most cases. */
export function buildBookedBelemDay(adjustments: readonly DayAdjustment[] = []): DayScheduleInput {
  return buildBelemDay({ jeronimosBookedAt: at('11:30'), adjustments });
}

/** Running `minutes` late at lunch. */
export function lateAtLunch(minutes: number): DayAdjustment {
  return { kind: 'delay', stopId: BELEM_STOPS.lunch.stopId, minutes };
}
