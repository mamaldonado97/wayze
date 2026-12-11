import { describe, expect, it } from 'vitest';
import {
  applyRecoveryChoice,
  evaluateRecoveryChoice,
  listRecoverableStops,
  rescheduleDay,
  suggestRecoveryChoice,
  type DayScheduleInput,
  type PlannedStop,
  type ScheduleDeficit,
  type StopMode,
} from '../src/domain/replanning';
import { BELEM_STOPS, buildBelemDay, lateAtLunch } from './fixtures/belemDay';
import { at } from './fixtures/belemDay';

const { lunch, padrao, torre, lxFactory } = BELEM_STOPS;

function buildLateDay(
  lunchDelayMinutes: number,
  replacedStops: readonly PlannedStop[] = [],
): { input: DayScheduleInput; deficit: ScheduleDeficit } {
  const input = buildBelemDay({
    jeronimosBookedAt: at('11:30'),
    adjustments: [lateAtLunch(lunchDelayMinutes)],
    replacedStops,
  });
  const deficit = rescheduleDay(input).deficits[0];
  if (deficit === undefined) {
    throw new Error('The day was expected to miss the departure');
  }
  return { input, deficit };
}

function listFromLunch(day: { input: DayScheduleInput; deficit: ScheduleDeficit }) {
  return listRecoverableStops({
    schedule: rescheduleDay(day.input),
    deficit: day.deficit,
    fromStopId: lunch.stopId,
  });
}

function modes(entries: Record<string, StopMode>): Map<string, StopMode> {
  return new Map(Object.entries(entries));
}

describe('listRecoverableStops', () => {
  it('lists the visits after the current stop, without meals, fixed or booked stops', () => {
    const recoverable = listFromLunch(buildLateDay(25));
    expect(recoverable.map((stop) => stop.stopId)).toEqual([
      padrao.stopId,
      torre.stopId,
      lxFactory.stopId,
    ]);
  });

  it('offers seeing a stop on the way only on foot and with a short detour', () => {
    const [padraoChoice, torreChoice, lxChoice] = listFromLunch(buildLateDay(25));
    expect(padraoChoice).toMatchObject({
      minutesSavedByMode: { passingBy: 10, skipped: 15 },
      passingByUnavailableReason: undefined,
      passingByDetourMinutes: 0,
    });
    expect(torreChoice).toMatchObject({
      minutesSavedByMode: { passingBy: null, skipped: 30 },
      passingByUnavailableReason: 'notOnFoot',
    });
    // Where dinner is is unknown: no travel time can be promised, only the visit.
    expect(lxChoice?.minutesSavedByMode).toEqual({ passingBy: null, skipped: 90 });
  });

  it('says a stop away from the route is off route, with its detour', () => {
    const awayPadrao: PlannedStop = {
      ...padrao,
      coordinates: { latitude: 38.7036, longitude: -9.2064 },
    };
    const [padraoChoice] = listFromLunch(buildLateDay(25, [awayPadrao]));
    expect(padraoChoice?.passingByUnavailableReason).toBe('offRoute');
    expect(padraoChoice?.passingByDetourMinutes).toBeGreaterThan(5);
    expect(padraoChoice?.minutesSavedByMode.passingBy).toBeNull();
  });

  it('cannot tell whether a stop is on the way without its position', () => {
    const unknownPadrao: PlannedStop = { ...padrao, coordinates: undefined };
    const [padraoChoice] = listFromLunch(buildLateDay(25, [unknownPadrao]));
    expect(padraoChoice?.passingByUnavailableReason).toBe('unknownPosition');
  });

  it('lists must-see visits, but never booked ones', () => {
    const mustSeeTorre: PlannedStop = { ...torre, isMustSee: true };
    const bookedPadrao: PlannedStop = { ...padrao, hasBooking: true };
    const recoverable = listFromLunch(buildLateDay(25, [mustSeeTorre, bookedPadrao]));
    expect(recoverable.map((stop) => [stop.stopId, stop.isMustSee])).toEqual([
      [torre.stopId, true],
      [lxFactory.stopId, false],
    ]);
  });

  it('lists the whole stretch when no current stop is given', () => {
    const day = buildLateDay(25);
    const recoverable = listRecoverableStops({
      schedule: rescheduleDay(day.input),
      deficit: day.deficit,
    });
    expect(recoverable[0]?.stopId).toBe(BELEM_STOPS.pasteis.stopId);
  });
});

describe('evaluateRecoveryChoice', () => {
  it('counts what a choice recovers, what is still missing and the margin left', () => {
    const { input, deficit } = buildLateDay(25);
    expect(
      evaluateRecoveryChoice({
        input,
        deficit,
        chosenModes: modes({ [padrao.stopId]: 'passingBy' }),
      }),
    ).toEqual({ minutesRecovered: 10, remainingDeficit: 5, marginAfter: 0 });
    expect(
      evaluateRecoveryChoice({
        input,
        deficit,
        chosenModes: modes({ [padrao.stopId]: 'passingBy', [torre.stopId]: 'skipped' }),
      }),
    ).toEqual({ minutesRecovered: 15, remainingDeficit: 0, marginAfter: 25 });
  });

  it('applies a choice that falls short, leaving the delay to the departure in view', () => {
    const { input } = buildLateDay(25);
    const result = rescheduleDay(
      applyRecoveryChoice(input, modes({ [padrao.stopId]: 'passingBy' })),
    );
    expect(result.deficits).toEqual([
      expect.objectContaining({ anchorStopId: BELEM_STOPS.departure.stopId, minutes: 5 }),
    ]);
  });

  it('gives the adjusted day of the mock-ups: the Padrão on the way and the Torre left out', () => {
    const { input } = buildLateDay(25);
    const result = rescheduleDay(
      applyRecoveryChoice(
        input,
        modes({ [padrao.stopId]: 'passingBy', [torre.stopId]: 'skipped' }),
      ),
    );
    const times = result.scheduledStops.map((scheduled) => [
      scheduled.stop.stopId,
      scheduled.start,
    ]);
    expect(times).toEqual([
      ['3-1', at('09:30')],
      ['3-2', at('11:30')],
      ['3-3', at('12:50')],
      ['3-4', at('13:35')],
      ['3-5', at('15:25')],
      ['3-7', at('15:55')],
      ['3-8', at('17:45')],
      ['3-9', at('19:00')],
    ]);
    expect(result.deficits).toEqual([]);
  });
});

describe('suggestRecoveryChoice', () => {
  function suggest(day: { input: DayScheduleInput; deficit: ScheduleDeficit }) {
    return suggestRecoveryChoice({ ...day, recoverableStops: listFromLunch(day) });
  }

  it('leaves out the shortest free visit when seeing on the way is not enough', () => {
    expect(suggest(buildLateDay(25))).toEqual(
      modes({ [padrao.stopId]: 'skipped', [torre.stopId]: 'normal', [lxFactory.stopId]: 'normal' }),
    );
  });

  it('prefers seeing on the way to leaving out', () => {
    expect(suggest(buildLateDay(15))).toEqual(
      modes({
        [padrao.stopId]: 'passingBy',
        [torre.stopId]: 'normal',
        [lxFactory.stopId]: 'normal',
      }),
    );
  });

  it('prefers leaving out a free place to a paid one', () => {
    const paidPadrao: PlannedStop = { ...padrao, recommendation: 'pay' };
    expect(suggest(buildLateDay(25, [paidPadrao]))?.get(torre.stopId)).toBe('skipped');
  });

  it('combines two stops when one is not enough, never suggesting a must-see one', () => {
    const mustSeeLx: PlannedStop = { ...lxFactory, isMustSee: true };
    expect(suggest(buildLateDay(50, [mustSeeLx]))).toEqual(
      modes({ [padrao.stopId]: 'passingBy', [torre.stopId]: 'skipped' }),
    );
  });

  it('suggests nothing when no combination covers the deficit', () => {
    expect(suggest(buildLateDay(400))).toBeNull();
  });
});
