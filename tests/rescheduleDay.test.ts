import { describe, expect, it } from 'vitest';
import {
  rescheduleDay,
  summarizeDayAdjustments,
  type DayScheduleInput,
  type DayScheduleResult,
  type PlannedStop,
} from '../src/domain/replanning';
import {
  at,
  BELEM_STOPS,
  buildBelemDay,
  buildBookedBelemDay,
  DEPARTURE_ANCHOR,
  lateAtLunch,
} from './fixtures/belemDay';

function startOf(result: DayScheduleResult, stop: PlannedStop): number | undefined {
  return result.scheduledStops.find((scheduled) => scheduled.stop.stopId === stop.stopId)?.start;
}

function gapBefore(result: DayScheduleResult, stop: PlannedStop): number | undefined {
  return result.freeGaps.find((gap) => gap.beforeStopId === stop.stopId)?.minutes;
}

describe('rescheduleDay', () => {
  it('leaves the plan as it is without bookings or adjustments', () => {
    const result = rescheduleDay(buildBelemDay());
    expect(result.scheduledStops.every((scheduled) => scheduled.shiftMinutes === 0)).toBe(true);
    expect(result.deficits).toEqual([]);
    expect(gapBefore(result, BELEM_STOPS.departure)).toBe(40);
    expect(result.margins).toEqual([{ anchorStopId: BELEM_STOPS.departure.stopId, minutes: 40 }]);
  });

  it('turns a later booking into free time before it and moves what follows', () => {
    const result = rescheduleDay(buildBookedBelemDay());
    expect(result.freeGaps).toEqual([
      { beforeStopId: BELEM_STOPS.jeronimos.stopId, start: at('11:00'), minutes: 30 },
      { beforeStopId: BELEM_STOPS.departure.stopId, start: at('18:50'), minutes: 10 },
    ]);
    expect(startOf(result, BELEM_STOPS.breakfast)).toBe(at('09:30'));
    expect(startOf(result, BELEM_STOPS.jeronimos)).toBe(at('11:30'));
    expect(startOf(result, BELEM_STOPS.pasteis)).toBe(at('12:50'));
    expect(startOf(result, BELEM_STOPS.dinner)).toBe(at('18:00'));
    expect(startOf(result, BELEM_STOPS.departure)).toBe(DEPARTURE_ANCHOR);
    const moved = result.scheduledStops.filter(
      (scheduled) => !scheduled.isAnchor && scheduled.shiftMinutes === 30,
    );
    expect(moved).toHaveLength(6);
    expect(result.deficits).toEqual([]);
  });

  it('reports an earlier booking as a deficit without shortening anything', () => {
    const result = rescheduleDay(buildBelemDay({ jeronimosBookedAt: at('10:30') }));
    expect(result.deficits).toEqual([
      {
        anchorStopId: BELEM_STOPS.jeronimos.stopId,
        minutes: 30,
        segmentStopIds: [BELEM_STOPS.breakfast.stopId],
      },
    ]);
    const breakfast = result.scheduledStops[0];
    expect(breakfast?.end).toBe(at('09:30') + 35);
    expect(startOf(result, BELEM_STOPS.jeronimos)).toBe(at('10:30'));
  });

  it('absorbs a delay in the free time before a booking', () => {
    const result = rescheduleDay(
      buildBookedBelemDay([{ kind: 'delay', stopId: BELEM_STOPS.breakfast.stopId, minutes: 10 }]),
    );
    expect(gapBefore(result, BELEM_STOPS.jeronimos)).toBe(20);
    expect(result.deficits).toEqual([]);
    expect(startOf(result, BELEM_STOPS.pasteis)).toBe(at('12:50'));
  });

  it('reports what a delay longer than the free time leaves missing', () => {
    const result = rescheduleDay(
      buildBookedBelemDay([{ kind: 'delay', stopId: BELEM_STOPS.breakfast.stopId, minutes: 40 }]),
    );
    expect(result.deficits).toEqual([
      expect.objectContaining({ anchorStopId: BELEM_STOPS.jeronimos.stopId, minutes: 10 }),
    ]);
  });

  it('fits 10 minutes late at lunch, and misses the departure by 15 with 25 (mock-ups)', () => {
    const onTime = rescheduleDay(buildBookedBelemDay([lateAtLunch(10)]));
    expect(onTime.deficits).toEqual([]);
    expect(gapBefore(onTime, BELEM_STOPS.departure)).toBeUndefined();
    expect(onTime.margins.at(-1)).toEqual({
      anchorStopId: BELEM_STOPS.departure.stopId,
      minutes: 0,
    });

    const late = rescheduleDay(buildBookedBelemDay([lateAtLunch(25)]));
    expect(startOf(late, BELEM_STOPS.padrao)).toBe(at('15:25'));
    expect(startOf(late, BELEM_STOPS.torre)).toBe(at('15:50'));
    expect(startOf(late, BELEM_STOPS.lxFactory)).toBe(at('16:35'));
    expect(late.deficits).toEqual([
      {
        anchorStopId: BELEM_STOPS.departure.stopId,
        minutes: 15,
        segmentStopIds: [
          BELEM_STOPS.pasteis,
          BELEM_STOPS.lunch,
          BELEM_STOPS.padrao,
          BELEM_STOPS.torre,
          BELEM_STOPS.lxFactory,
          BELEM_STOPS.dinner,
        ].map((stop) => stop.stopId),
      },
    ]);
  });

  it('lets the departure start later than planned, up to its latest start', () => {
    const departure: PlannedStop = { ...BELEM_STOPS.departure, plannedStart: at('18:20') };
    const result = rescheduleDay(
      buildBelemDay({ jeronimosBookedAt: at('11:30'), replacedStops: [departure] }),
    );
    expect(startOf(result, departure)).toBe(at('18:50'));
    expect(result.margins.at(-1)).toEqual({ anchorStopId: departure.stopId, minutes: 10 });
    expect(gapBefore(result, departure)).toBeUndefined();
  });

  it('never moves the departure: a long delay is a deficit against it', () => {
    const result = rescheduleDay(buildBelemDay({ adjustments: [lateAtLunch(120)] }));
    expect(startOf(result, BELEM_STOPS.departure)).toBe(DEPARTURE_ANCHOR);
    expect(result.deficits).toEqual([
      expect.objectContaining({ anchorStopId: BELEM_STOPS.departure.stopId, minutes: 80 }),
    ]);
  });

  it('chains two fixed times with no margin, and a delay at the first misses the second', () => {
    const first: PlannedStop = {
      ...BELEM_STOPS.padrao,
      transferToNext: { mode: 'none', minutes: 0 },
    };
    const second: PlannedStop = { ...BELEM_STOPS.torre, plannedStart: at('14:45') };
    const input = (delayMinutes: number): DayScheduleInput => ({
      stops: [first, second],
      fixedStartByStopId: new Map([
        [first.stopId, at('14:30')],
        [second.stopId, at('14:45')],
      ]),
      latestStartByStopId: new Map(),
      adjustments: [{ kind: 'delay', stopId: first.stopId, minutes: delayMinutes }],
    });
    expect(rescheduleDay(input(0)).deficits).toEqual([]);
    expect(rescheduleDay(input(0)).freeGaps).toEqual([]);
    expect(rescheduleDay(input(5)).deficits).toEqual([
      { anchorStopId: second.stopId, minutes: 5, segmentStopIds: [] },
    ]);
  });

  it('leaves out a skipped stop and joins its legs into an estimated one', () => {
    const result = rescheduleDay(
      buildBookedBelemDay([
        { kind: 'stopMode', stopId: BELEM_STOPS.torre.stopId, mode: 'skipped' },
      ]),
    );
    expect(result.skippedStopIds).toEqual([BELEM_STOPS.torre.stopId]);
    expect(startOf(result, BELEM_STOPS.torre)).toBeUndefined();
    const padrao = result.scheduledStops.find(
      (scheduled) => scheduled.stop.stopId === BELEM_STOPS.padrao.stopId,
    );
    expect(padrao?.transferToNext).toEqual({ mode: 'tram', minutes: 25, isEstimated: true });
  });

  it('saves no walking by skipping stops that are on the way', () => {
    // Lunch, the Padrão and the Torre lie on one line, 10 minutes apart.
    const result = rescheduleDay(
      buildBookedBelemDay([
        { kind: 'stopMode', stopId: BELEM_STOPS.padrao.stopId, mode: 'skipped' },
      ]),
    );
    const lunch = result.scheduledStops.find(
      (scheduled) => scheduled.stop.stopId === BELEM_STOPS.lunch.stopId,
    );
    expect(lunch?.transferToNext).toEqual({ mode: 'walk', minutes: 20, isEstimated: true });
  });

  it('adds up every leg around skipped stops whose position is unknown', () => {
    const unknownPadrao: PlannedStop = { ...BELEM_STOPS.padrao, coordinates: undefined };
    const result = rescheduleDay(
      buildBelemDay({
        replacedStops: [unknownPadrao],
        adjustments: [BELEM_STOPS.padrao, BELEM_STOPS.torre].map((stop) => ({
          kind: 'stopMode',
          stopId: stop.stopId,
          mode: 'skipped',
        })),
      }),
    );
    const lunch = result.scheduledStops.find(
      (scheduled) => scheduled.stop.stopId === BELEM_STOPS.lunch.stopId,
    );
    expect(lunch?.transferToNext).toEqual({ mode: 'tram', minutes: 45, isEstimated: true });
  });

  it('runs the rest of the day late after missing a booking, up to the flight', () => {
    // Booked at 11:30, reached at 12:30: an hour late, against 10 minutes to spare later on.
    const result = rescheduleDay(
      buildBookedBelemDay([{ kind: 'delay', stopId: BELEM_STOPS.breakfast.stopId, minutes: 90 }]),
    );
    expect(result.deficits).toEqual([
      expect.objectContaining({ anchorStopId: BELEM_STOPS.jeronimos.stopId, minutes: 60 }),
      expect.objectContaining({ anchorStopId: BELEM_STOPS.departure.stopId, minutes: 50 }),
    ]);
    expect(startOf(result, BELEM_STOPS.jeronimos)).toBe(at('11:30'));
    expect(startOf(result, BELEM_STOPS.pasteis)).toBe(at('13:50'));
  });

  it('passes on the delay reported at a stop that was then skipped', () => {
    const result = rescheduleDay(
      buildBookedBelemDay([
        { kind: 'delay', stopId: BELEM_STOPS.torre.stopId, minutes: 20 },
        { kind: 'stopMode', stopId: BELEM_STOPS.torre.stopId, mode: 'skipped' },
      ]),
    );
    // Padrão ends 15:15, plus the 25-minute leg and the 20 minutes late.
    expect(startOf(result, BELEM_STOPS.lxFactory)).toBe(at('16:00'));
  });

  it('gives a stop seen on the way 5 minutes and never touches a fixed one', () => {
    const result = rescheduleDay(
      buildBookedBelemDay([
        { kind: 'stopMode', stopId: BELEM_STOPS.padrao.stopId, mode: 'passingBy' },
        { kind: 'stopMode', stopId: BELEM_STOPS.jeronimos.stopId, mode: 'skipped' },
        { kind: 'stopMode', stopId: BELEM_STOPS.departure.stopId, mode: 'skipped' },
      ]),
    );
    const padrao = result.scheduledStops.find(
      (scheduled) => scheduled.stop.stopId === BELEM_STOPS.padrao.stopId,
    );
    expect(padrao?.mode).toBe('passingBy');
    expect((padrao?.end ?? 0) - (padrao?.start ?? 0)).toBe(5);
    expect(result.skippedStopIds).toEqual([]);
  });

  it('leaves out a meal, as a last resort', () => {
    const result = rescheduleDay(
      buildBookedBelemDay([
        { kind: 'stopMode', stopId: BELEM_STOPS.lunch.stopId, mode: 'skipped' },
      ]),
    );
    expect(result.skippedStopIds).toEqual([BELEM_STOPS.lunch.stopId]);
  });

  it('gives up a booking only at the time it was given up', () => {
    const { stopId } = BELEM_STOPS.jeronimos;
    const bookedStart = buildBookedBelemDay().fixedStartByStopId.get(stopId) ?? 0;
    const skippedWhenGivingUp = (fixedStart: number) =>
      rescheduleDay(buildBookedBelemDay([{ kind: 'giveUpBooking', stopId, fixedStart }]))
        .skippedStopIds;
    expect(skippedWhenGivingUp(bookedStart)).toEqual([stopId]);
    // Booked again at another time: it is back.
    expect(skippedWhenGivingUp(bookedStart - 60)).toEqual([]);
    expect(
      rescheduleDay(
        buildBookedBelemDay([
          { kind: 'giveUpBooking', stopId, fixedStart: bookedStart },
          { kind: 'stopMode', stopId, mode: 'normal' },
        ]),
      ).skippedStopIds,
    ).toEqual([]);
  });

  it('shortens a meal, but never below 45 minutes', () => {
    const result = rescheduleDay(
      buildBookedBelemDay([
        { kind: 'mealDuration', stopId: BELEM_STOPS.lunch.stopId, minutes: 30 },
      ]),
    );
    const lunch = result.scheduledStops.find(
      (scheduled) => scheduled.stop.stopId === BELEM_STOPS.lunch.stopId,
    );
    expect((lunch?.end ?? 0) - (lunch?.start ?? 0)).toBe(45);
  });

  it('warns about a moved meal whose restaurant closes, with the options still open', () => {
    const lunch: PlannedStop = {
      ...BELEM_STOPS.lunch,
      openingIntervals: [{ startMinutes: at('12:00'), endMinutes: at('14:30') }],
      mealAlternatives: [
        {
          restaurantId: 'R14',
          openingIntervals: [{ startMinutes: at('12:00'), endMinutes: at('16:00') }],
        },
        {
          restaurantId: 'R15',
          openingIntervals: [{ startMinutes: at('12:00'), endMinutes: at('14:30') }],
        },
        { restaurantId: 'R16', openingIntervals: undefined },
      ],
    };
    const result = rescheduleDay(
      buildBelemDay({ jeronimosBookedAt: at('11:30'), replacedStops: [lunch] }),
    );
    expect(result.mealWarnings).toEqual([
      { stopId: lunch.stopId, openAlternativeIds: ['R14', 'R16'] },
    ]);
    expect(rescheduleDay(buildBelemDay({ replacedStops: [lunch] })).mealWarnings).toEqual([]);
  });

  it.each([
    ['14:35', 0],
    ['14:34', 1],
  ])('lets a moved meal end up to 15 minutes after a %s closing', (closing, warningCount) => {
    const lunch: PlannedStop = {
      ...BELEM_STOPS.lunch,
      openingIntervals: [{ startMinutes: at('12:00'), endMinutes: at(closing) }],
    };
    // Moved by the booking: from 13:35 to 14:50.
    const { mealWarnings } = rescheduleDay(
      buildBelemDay({ jeronimosBookedAt: at('11:30'), replacedStops: [lunch] }),
    );
    expect(mealWarnings).toHaveLength(warningCount);
  });

  it('warns about a meal with no option open, offering none', () => {
    const lunch: PlannedStop = {
      ...BELEM_STOPS.lunch,
      openingIntervals: [],
      mealAlternatives: [{ restaurantId: 'R14', openingIntervals: [] }],
    };
    const result = rescheduleDay(
      buildBelemDay({ jeronimosBookedAt: at('11:30'), replacedStops: [lunch] }),
    );
    expect(result.mealWarnings).toEqual([{ stopId: lunch.stopId, openAlternativeIds: [] }]);
  });

  it('warns about a visit moved out of its opening hours', () => {
    const lxFactory: PlannedStop = {
      ...BELEM_STOPS.lxFactory,
      openingIntervals: [{ startMinutes: at('10:00'), endMinutes: at('17:20') }],
    };
    const result = rescheduleDay(
      buildBelemDay({ jeronimosBookedAt: at('11:30'), replacedStops: [lxFactory] }),
    );
    expect(result.openingHourWarningStopIds).toEqual([lxFactory.stopId]);
    expect(
      rescheduleDay(buildBelemDay({ replacedStops: [lxFactory] })).openingHourWarningStopIds,
    ).toEqual([]);
  });

  it('starts a day whose first stop is skipped at the next one as planned', () => {
    const viewpoint: PlannedStop = { ...BELEM_STOPS.breakfast, kind: 'activity' };
    const result = rescheduleDay(
      buildBelemDay({
        replacedStops: [viewpoint],
        adjustments: [{ kind: 'stopMode', stopId: viewpoint.stopId, mode: 'skipped' }],
      }),
    );
    expect(result.scheduledStops[0]?.stop.stopId).toBe(BELEM_STOPS.jeronimos.stopId);
    expect(startOf(result, BELEM_STOPS.jeronimos)).toBe(at('11:00'));
  });
});

describe('summarizeDayAdjustments', () => {
  it('adds up delays and keeps the latest mode and meal length of each stop', () => {
    const decisions = summarizeDayAdjustments([
      lateAtLunch(10),
      lateAtLunch(15),
      { kind: 'stopMode', stopId: '3-6', mode: 'skipped' },
      { kind: 'stopMode', stopId: '3-6', mode: 'normal' },
      { kind: 'mealDuration', stopId: '3-4', minutes: 60 },
      { kind: 'mealDuration', stopId: '3-4', minutes: 50 },
    ]);
    expect(decisions.delayByStopId.get(BELEM_STOPS.lunch.stopId)).toBe(25);
    expect(decisions.modeByStopId.get('3-6')).toBe('normal');
    expect(decisions.mealMinutesByStopId.get('3-4')).toBe(50);
  });
});
