import {
  buildDayScheduleInput,
  evaluateRecoveryChoice,
  listDayAdjustments,
  listRecoverableStops,
  MIN_MEAL_MINUTES,
  rescheduleDay,
  summarizeDayAdjustments,
  suggestRecoveryChoice,
  withMealClosingLimits,
  type DayAdjustment,
  type DayScheduleInput,
  type RecoverableStop,
  type RecoveryEvaluation,
  type ScheduleDeficit,
  type ScheduledStop,
  type StopMode,
  type TripDecisions,
} from '../../../domain/replanning';
import { formatTimeOfDay, type IsoDate } from '../../../domain/schedule';
import { findStopById, type Trip } from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';
import { describeDeficitAnchor, findClosingRestaurantName } from './anchorName';
import { buildDelayAdjustment } from './delaySheetView';
import { getStopTag, type StopTag } from './stopPresentation';

export interface AdjustChoiceView {
  readonly mode: StopMode;
  readonly label: string;
  readonly detail: string;
  readonly isAvailable: boolean;
}

export interface AdjustStopView {
  readonly stopId: string;
  readonly title: string;
  readonly time: string;
  readonly tag: StopTag | undefined;
  readonly meta: string;
  readonly choices: readonly AdjustChoiceView[];
  readonly selectedMode: StopMode;
  /** Why it can or cannot be seen on the way. */
  readonly reason: string;
  readonly mustSeeWarning: string | undefined;
}

export interface AdjustMealView {
  readonly stopId: string;
  readonly label: string;
  readonly isShortened: boolean;
}

/** A meal or a booked stop to leave out when nothing else is enough. */
export interface LastResortView {
  readonly stopId: string;
  readonly label: string;
  readonly isLeftOut: boolean;
}

export interface AdjustItineraryView {
  readonly delayLabel: string;
  readonly headline: string;
  readonly anchorDeadline: string;
  readonly missing: string;
  readonly stopsTitle: string;
  readonly suggestion:
    { readonly text: string; readonly modes: ReadonlyMap<string, StopMode> } | undefined;
  /** Why there is no suggestion. */
  readonly noSuggestion: string;
  readonly stops: readonly AdjustStopView[];
  readonly meals: readonly AdjustMealView[];
  /** Empty while skipping visits and shortening meals can be enough. */
  readonly lastResorts: readonly LastResortView[];
  readonly counter: string;
  readonly outcome: string;
  readonly coversDeficit: boolean;
  /** The meal to take to another restaurant, when what is missed is its closing time. */
  readonly closingMealStopId: string | undefined;
  /** What «Ajustar el día» saves, as one change. */
  readonly adjustments: readonly DayAdjustment[];
}

export interface AdjustItineraryParams {
  readonly plannedTrip: Trip;
  readonly decisions: TripDecisions;
  readonly date: IsoDate;
  /** The stop under way; `undefined` when the day has not started or is not today. */
  readonly fromStopId: string | undefined;
  readonly delayMinutes: number;
  /** The travellers' choice so far; a stop left out keeps its current mode. */
  readonly chosenModes: ReadonlyMap<string, StopMode>;
  readonly shortenedMealIds: ReadonlySet<string>;
  /** The meals and booked stops left out as a last resort. */
  readonly leftOutStopIds?: ReadonlySet<string>;
}

/**
 * The day with the delay and `extra` adjustments, each meal due to end before
 * its restaurant closes (worked out after the adjustments: a shorter meal can start later).
 */
function buildDelayedInput(
  params: AdjustItineraryParams,
  extra: readonly DayAdjustment[] = [],
): DayScheduleInput {
  const { plannedTrip, decisions, date, fromStopId, delayMinutes } = params;
  const delay =
    fromStopId !== undefined && delayMinutes > 0
      ? [buildDelayAdjustment(fromStopId, delayMinutes)]
      : [];
  return withMealClosingLimits(
    buildDayScheduleInput({
      trip: plannedTrip,
      date,
      // Not `...decisions`: the screens pass the whole current trip, whose `trip` is the adjusted one.
      mealSelections: decisions.mealSelections,
      bookings: decisions.bookings,
      adjustments: [...listDayAdjustments(decisions.dayChanges, date), ...delay, ...extra],
    }),
  );
}

/** The first fixed time after the stop under way that the day no longer reaches. */
export function findDeficitAfter(params: {
  readonly input: DayScheduleInput;
  readonly fromStopId: string | undefined;
}):
  | {
      deficit: ScheduleDeficit;
      /** The fixed times missed after that one. */
      laterDeficits: readonly ScheduleDeficit[];
      scheduledStops: readonly ScheduledStop[];
    }
  | undefined {
  const schedule = rescheduleDay(params.input);
  // Without a stop under way, every stop of the day is still ahead.
  const fromIndex = schedule.scheduledStops.findIndex(
    (scheduled) => scheduled.stop.stopId === params.fromStopId,
  );
  const laterIds = new Set(
    schedule.scheduledStops.slice(fromIndex + 1).map((scheduled) => scheduled.stop.stopId),
  );
  const [deficit, ...laterDeficits] = schedule.deficits.filter((candidate) =>
    laterIds.has(candidate.anchorStopId),
  );
  return deficit === undefined
    ? undefined
    : { deficit, laterDeficits, scheduledStops: schedule.scheduledStops };
}

function describeReason(stop: RecoverableStop): string {
  const { recover } = es.replanning;
  switch (stop.passingByUnavailableReason) {
    case undefined:
      return recover.onTheWay;
    case 'offRoute':
      return recover.offRoute(formatDuration(stop.passingByDetourMinutes ?? 0));
    case 'notOnFoot':
      return recover.notOnFoot;
    case 'unknownPosition':
      return recover.unknownPosition;
  }
}

function buildChoices(stop: RecoverableStop): AdjustChoiceView[] {
  const { recover } = es.replanning;
  const passingBy = stop.minutesSavedByMode.passingBy;
  return [
    { mode: 'normal', label: recover.visit, detail: recover.visitDetail, isAvailable: true },
    {
      mode: 'passingBy',
      label: recover.passingBy,
      detail: passingBy === null ? recover.unavailable : recover.saves(formatDuration(passingBy)),
      isAvailable: passingBy !== null,
    },
    {
      mode: 'skipped',
      label: recover.skip,
      detail: recover.saves(formatDuration(stop.minutesSavedByMode.skipped)),
      isAvailable: true,
    },
  ];
}

function buildStopView(params: {
  readonly trip: Trip;
  readonly recoverable: RecoverableStop;
  readonly scheduled: ScheduledStop | undefined;
  readonly selectedMode: StopMode;
}): AdjustStopView {
  const { trip, recoverable, scheduled, selectedMode } = params;
  const stop = findStopById(trip, recoverable.stopId);
  return {
    stopId: recoverable.stopId,
    title: stop?.title ?? recoverable.stopId,
    time: scheduled === undefined ? '' : formatTimeOfDay(scheduled.start),
    tag: stop === undefined ? undefined : getStopTag(trip, stop),
    meta: [es.stopKinds.activity, formatDuration(recoverable.visitMinutes)].join(' · '),
    choices: buildChoices(recoverable),
    selectedMode,
    reason: describeReason(recoverable),
    mustSeeWarning:
      recoverable.isMustSee && selectedMode !== 'normal'
        ? es.replanning.recover.mustSee
        : undefined,
  };
}

function describeSuggestion(
  trip: Trip,
  modes: ReadonlyMap<string, StopMode> | null,
): AdjustItineraryView['suggestion'] {
  if (modes === null) {
    return undefined;
  }
  const { recover } = es.replanning;
  const parts = [...modes].flatMap(([stopId, mode]) => {
    const title = findStopById(trip, stopId)?.title ?? stopId;
    if (mode === 'passingBy') {
      return [recover.suggestionPassingBy(title)];
    }
    return mode === 'skipped' ? [recover.suggestionSkip(title)] : [];
  });
  return { text: recover.suggestion(parts), modes };
}

function describeDeadline(params: {
  readonly input: DayScheduleInput;
  readonly anchor: string;
  readonly closingRestaurant: string | undefined;
  readonly anchorStopId: string;
}): string {
  const { input, anchor, closingRestaurant, anchorStopId } = params;
  const fixedStart = input.fixedStartByStopId.get(anchorStopId);
  if (fixedStart !== undefined) {
    return es.replanning.fixedAt(anchor, formatTimeOfDay(fixedStart));
  }
  const latestStart = formatTimeOfDay(input.latestStartByStopId.get(anchorStopId) ?? 0);
  return closingRestaurant === undefined
    ? es.replanning.latestAt(anchor, latestStart)
    : es.replanning.mealLatestAt(closingRestaurant, latestStart);
}

/**
 * Meals between the stop under way and the fixed time, which can be made
 * shorter; when the time is a meal's closing, that meal too.
 */
function listShortenableMeals(
  input: DayScheduleInput,
  deficit: ScheduleDeficit,
  params: AdjustItineraryParams & { readonly isClosingMeal: boolean },
): AdjustMealView[] {
  const fromIndex =
    params.fromStopId === undefined ? -1 : deficit.segmentStopIds.indexOf(params.fromStopId);
  const segment = new Set(deficit.segmentStopIds.slice(fromIndex + 1));
  if (params.isClosingMeal) {
    segment.add(deficit.anchorStopId);
  }
  const { mealMinutesByStopId } = summarizeDayAdjustments(input.adjustments);
  return rescheduleDay(input)
    .scheduledStops.map(({ stop }) => stop)
    .filter(
      (stop) =>
        segment.has(stop.stopId) &&
        stop.kind === 'meal' &&
        !stop.hasBooking &&
        Math.min(stop.durationMinutes, mealMinutesByStopId.get(stop.stopId) ?? Infinity) >
          MIN_MEAL_MINUTES,
    )
    .map((stop) => ({
      stopId: stop.stopId,
      label: es.replanning.recover.shortenMeal(
        findStopById(params.plannedTrip, stop.stopId)?.title ?? stop.stopId,
        formatDuration(MIN_MEAL_MINUTES),
      ),
      isShortened: params.shortenedMealIds.has(stop.stopId),
    }));
}

function shortenMeals(stopIds: Iterable<string>): DayAdjustment[] {
  return [...stopIds].map((stopId) => ({
    kind: 'mealDuration',
    stopId,
    minutes: MIN_MEAL_MINUTES,
  }));
}

function leaveStopOut(input: DayScheduleInput, stopId: string): DayAdjustment {
  const fixedStart = input.fixedStartByStopId.get(stopId);
  return fixedStart === undefined
    ? { kind: 'stopMode', stopId, mode: 'skipped' }
    : { kind: 'giveUpBooking', stopId, fixedStart };
}

/** Whether skipping every visit and shortening every meal still misses the fixed time. */
function isEverythingNotEnough(params: {
  readonly view: AdjustItineraryParams;
  readonly deficit: ScheduleDeficit;
  readonly recoverableStops: readonly RecoverableStop[];
  readonly meals: readonly AdjustMealView[];
}): boolean {
  const { remainingDeficit } = evaluateRecoveryChoice({
    input: buildDelayedInput(params.view, shortenMeals(params.meals.map((meal) => meal.stopId))),
    deficit: params.deficit,
    chosenModes: new Map(params.recoverableStops.map((stop) => [stop.stopId, 'skipped'])),
  });
  return remainingDeficit > 0;
}

/**
 * What is left to leave out when nothing else is enough: the meals and booked
 * stops after the stop under way, up to the one missed (which may be one of them).
 */
function listLastResorts(
  params: AdjustItineraryParams,
  day: { readonly deficit: ScheduleDeficit; readonly scheduledStops: readonly ScheduledStop[] },
): LastResortView[] {
  const { scheduledStops } = day;
  const indexOf = (stopId: string | undefined) =>
    scheduledStops.findIndex((scheduled) => scheduled.stop.stopId === stopId);
  const { giveUpBooking, skipMeal } = es.replanning.recover;
  return scheduledStops
    .slice(indexOf(params.fromStopId) + 1, indexOf(day.deficit.anchorStopId) + 1)
    .filter(({ stop }) => stop.kind === 'meal' || (stop.kind === 'activity' && stop.hasBooking))
    .map(({ stop }) => {
      const title = findStopById(params.plannedTrip, stop.stopId)?.title ?? stop.stopId;
      return {
        stopId: stop.stopId,
        label: stop.hasBooking ? giveUpBooking(title) : skipMeal(title),
        isLeftOut: params.leftOutStopIds?.has(stop.stopId) === true,
      };
    });
}

/** The minutes missing and what can give them back, which may be only a meal. */
function describeMissing(params: {
  readonly minutes: number;
  readonly hasStops: boolean;
  readonly hasMeals: boolean;
  readonly canChangeRestaurant: boolean;
  readonly hasLastResorts: boolean;
}): string {
  const { hasStops, hasMeals, canChangeRestaurant, hasLastResorts } = params;
  const { recover } = es.replanning;
  const duration = formatDuration(params.minutes);
  if (hasStops) {
    return recover.missing(duration);
  }
  if (hasMeals) {
    return canChangeRestaurant
      ? recover.missingOnlyMealsOrRestaurant(duration)
      : recover.missingOnlyMeals(duration);
  }
  if (canChangeRestaurant) {
    return recover.missingOnlyRestaurant(duration);
  }
  return hasLastResorts
    ? recover.missingOnlyLastResorts(duration)
    : recover.missingNothingLeft(duration);
}

function buildChosenAdjustments(params: {
  readonly recoverableStops: readonly RecoverableStop[];
  readonly selectedModes: ReadonlyMap<string, StopMode>;
  readonly extraAdjustments: readonly DayAdjustment[];
}): DayAdjustment[] {
  const modes: DayAdjustment[] = params.recoverableStops.flatMap((stop) => {
    const mode = params.selectedModes.get(stop.stopId) ?? stop.currentMode;
    return mode === stop.currentMode ? [] : [{ kind: 'stopMode', stopId: stop.stopId, mode }];
  });
  return [...modes, ...params.extraAdjustments];
}

function describeOutcome(evaluation: RecoveryEvaluation, isAnchorLeftOut: boolean): string {
  const { recover } = es.replanning;
  if (evaluation.remainingDeficit > 0) {
    return recover.late(formatDuration(evaluation.remainingDeficit));
  }
  if (isAnchorLeftOut) {
    return recover.anchorLeftOut;
  }
  if (evaluation.marginAfter === undefined) {
    return recover.inTime;
  }
  return evaluation.marginAfter === 0
    ? recover.justInTime
    : recover.margin(formatDuration(evaluation.marginAfter));
}

/**
 * «Ajustar itinerario»: the fixed time a delay makes them miss, the visits that
 * can give the time back, the suggestion and what the current choice
 * recovers. `undefined` when the delay fits and nothing needs recovering.
 */
export function buildAdjustItineraryView(
  params: AdjustItineraryParams,
): AdjustItineraryView | undefined {
  const input = buildDelayedInput(params);
  const found = findDeficitAfter({ input, fromStopId: params.fromStopId });
  if (found === undefined) {
    return undefined;
  }
  const { deficit, scheduledStops } = found;
  const { plannedTrip } = params;
  const recoverableStops = listRecoverableStops({
    schedule: rescheduleDay(input),
    deficit,
    fromStopId: params.fromStopId,
  });
  const selectedModes = new Map(
    recoverableStops.map((stop) => [
      stop.stopId,
      params.chosenModes.get(stop.stopId) ?? stop.currentMode,
    ]),
  );
  const leftOutStopIds = params.leftOutStopIds ?? new Set<string>();
  const extraAdjustments = [
    ...shortenMeals([...params.shortenedMealIds].filter((stopId) => !leftOutStopIds.has(stopId))),
    ...[...leftOutStopIds].map((stopId) => leaveStopOut(input, stopId)),
  ];
  const evaluation = evaluateRecoveryChoice({
    input: buildDelayedInput(params, extraAdjustments),
    deficit,
    chosenModes: selectedModes,
  });
  const { recover } = es.replanning;
  const anchorParams = {
    trip: plannedTrip,
    input,
    mealSelections: params.decisions.mealSelections,
    stopId: deficit.anchorStopId,
  };
  const anchor = describeDeficitAnchor(anchorParams);
  const closingRestaurant = findClosingRestaurantName(anchorParams);
  const meals = listShortenableMeals(input, deficit, {
    ...params,
    isClosingMeal: closingRestaurant !== undefined,
  });
  const lastResorts = isEverythingNotEnough({ view: params, deficit, recoverableStops, meals })
    ? listLastResorts(params, { deficit, scheduledStops })
    : [];
  const scheduledById = new Map(
    scheduledStops.map((scheduled) => [scheduled.stop.stopId, scheduled]),
  );
  const delay =
    params.fromStopId !== undefined && params.delayMinutes > 0
      ? [buildDelayAdjustment(params.fromStopId, params.delayMinutes)]
      : [];
  return {
    delayLabel:
      delay.length === 0
        ? recover.fixedTimesLabel
        : recover.delayLabel(formatDuration(params.delayMinutes)),
    headline: recover.headline(anchor),
    anchorDeadline: describeDeadline({
      input,
      anchor,
      closingRestaurant,
      anchorStopId: deficit.anchorStopId,
    }),
    missing: describeMissing({
      minutes: deficit.minutes,
      hasStops: recoverableStops.length > 0,
      hasMeals: meals.length > 0,
      canChangeRestaurant: closingRestaurant !== undefined,
      hasLastResorts: lastResorts.length > 0,
    }),
    stopsTitle: recover.stopsTitle(closingRestaurant ?? anchor),
    suggestion: describeSuggestion(
      plannedTrip,
      suggestRecoveryChoice({ input, deficit, recoverableStops }),
    ),
    noSuggestion: recoverableStops.some((stop) => stop.isMustSee)
      ? recover.noSuggestionWithMustSee
      : recover.noSuggestion,
    stops: recoverableStops.map((recoverable) =>
      buildStopView({
        trip: plannedTrip,
        recoverable,
        scheduled: scheduledById.get(recoverable.stopId),
        selectedMode: selectedModes.get(recoverable.stopId) ?? recoverable.currentMode,
      }),
    ),
    meals,
    lastResorts,
    counter: recover.counter(
      formatDuration(evaluation.minutesRecovered),
      formatDuration(deficit.minutes),
    ),
    outcome: describeOutcome(evaluation, leftOutStopIds.has(deficit.anchorStopId)),
    coversDeficit: evaluation.remainingDeficit === 0,
    closingMealStopId:
      closingRestaurant === undefined || leftOutStopIds.has(deficit.anchorStopId)
        ? undefined
        : deficit.anchorStopId,
    adjustments: [
      ...delay,
      ...buildChosenAdjustments({
        recoverableStops,
        selectedModes,
        extraAdjustments,
      }),
    ],
  };
}
