import { useState, type MouseEvent } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router';
import type { StopMode } from '../../../domain/replanning';
import type { IsoDate } from '../../../domain/schedule';
import { canEditTrip } from '../../../domain/trip';
import { createDayChange, useAddDayChange, useCurrentTrip, type CurrentTrip } from '../../trips';
import { es } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { Badge, Button, ButtonLink, EmptyState, Icon, ScreenHeader } from '../../../shared/ui';
import { buildDayNavigationState } from '../model/dayNavigationState';
import { isTripDate } from '../model/dayView';
import { buildAdjustItineraryView, type AdjustStopView } from '../model/adjustItineraryView';
import styles from './replanning.module.css';

function StopChoices(props: {
  readonly stop: AdjustStopView;
  readonly onChoose: (mode: StopMode) => void;
}) {
  const { stop } = props;
  const reasonId = `${stop.stopId}-reason`;
  return (
    <li className={styles.recoverStop}>
      <div className={styles.recoverStopHeading}>
        <span className={styles.adjustStopTime}>{stop.time}</span>
        <span className={styles.recoverTitle}>{stop.title}</span>
      </div>
      <div className={styles.recoverMeta}>
        {stop.tag !== undefined && <Badge tone={stop.tag.tone}>{stop.tag.label}</Badge>}
        <span>{stop.meta}</span>
      </div>
      <div
        className={styles.segmented}
        role="group"
        aria-label={es.replanning.recover.choicesLabel(stop.title)}
      >
        {stop.choices.map((choice) => (
          <button
            key={choice.mode}
            type="button"
            className={styles.segment}
            aria-pressed={stop.selectedMode === choice.mode}
            disabled={!choice.isAvailable}
            // A disabled button is skipped by the focus order: the reason is read with its group.
            aria-describedby={choice.isAvailable ? undefined : reasonId}
            onClick={() => {
              props.onChoose(choice.mode);
            }}
          >
            <span className={styles.segmentLabel}>{choice.label}</span>{' '}
            <span className={styles.segmentDetail}>{choice.detail}</span>
          </button>
        ))}
      </div>
      <p id={reasonId} className={styles.reason}>
        {stop.reason}
      </p>
      {stop.mustSeeWarning !== undefined && (
        <p className={styles.mustSee}>
          <Icon name="alert" size={16} />
          {stop.mustSeeWarning}
        </p>
      )}
    </li>
  );
}

function toggle(ids: ReadonlySet<string>, id: string): ReadonlySet<string> {
  const next = new Set(ids);
  if (!next.delete(id)) {
    next.add(id);
  }
  return next;
}

function OptionToggle(props: {
  readonly label: string;
  readonly isOn: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.optionToggle}
      aria-pressed={props.isOn}
      onClick={props.onToggle}
    >
      {props.label}
    </button>
  );
}

/** «Ajustar itinerario»: what to see on the way or skip so that a delay still reaches a fixed time. */
export function AdjustItineraryScreen() {
  const currentTrip = useCurrentTrip();
  const { date = '' } = useParams();
  const [searchParams] = useSearchParams();
  const fromStopId = searchParams.get('desde') ?? undefined;
  const delayMinutes = Number(searchParams.get('retraso') ?? '0');
  const isValid =
    isTripDate(currentTrip.plannedTrip, date) &&
    Number.isFinite(delayMinutes) &&
    canEditTrip(currentTrip.storage);
  if (!isValid) {
    return <Navigate to={routes.trip(currentTrip.tripId)} replace />;
  }
  return (
    <AdjustItinerary
      currentTrip={currentTrip}
      date={date}
      fromStopId={fromStopId}
      delayMinutes={Math.max(0, Math.round(delayMinutes))}
    />
  );
}

function AdjustItinerary(props: {
  readonly currentTrip: CurrentTrip;
  readonly date: IsoDate;
  readonly fromStopId: string | undefined;
  readonly delayMinutes: number;
}) {
  const { currentTrip, date } = props;
  const { tripId } = currentTrip;
  const navigate = useNavigate();
  const addDayChange = useAddDayChange();
  const [chosenModes, setChosenModes] = useState<ReadonlyMap<string, StopMode>>(new Map());
  const [shortenedMealIds, setShortenedMealIds] = useState<ReadonlySet<string>>(new Set());
  const [leftOutStopIds, setLeftOutStopIds] = useState<ReadonlySet<string>>(new Set());
  const { recover } = es.replanning;
  const backTo = routes.day(tripId, date);
  const view = buildAdjustItineraryView({
    plannedTrip: currentTrip.plannedTrip,
    decisions: currentTrip,
    date,
    fromStopId: props.fromStopId,
    delayMinutes: props.delayMinutes,
    chosenModes,
    shortenedMealIds,
    leftOutStopIds,
  });
  if (view === undefined) {
    return (
      <div className={styles.screen}>
        <ScreenHeader title={recover.title} backTo={backTo} />
        <EmptyState message={recover.nothingToRecover}>
          <ButtonLink to={backTo} variant="secondary">
            {recover.backToDay}
          </ButtonLink>
        </EmptyState>
      </div>
    );
  }

  /**
   * Saves the delay and what was chosen, and goes on to `to`. This screen
   * leaves the history: coming back to it would add the same delay again.
   */
  function saveAndGo(to: string) {
    if (view === undefined) {
      return;
    }
    const change = createDayChange(view.adjustments);
    addDayChange.mutate({ tripId, date, change });
    void navigate(to, { replace: true, state: buildDayNavigationState(change.changeId) });
  }

  /** The delay is real whatever they do next, so it is not lost by leaving for another screen. */
  function saveBeforeLeaving(event: MouseEvent<HTMLAnchorElement>, to: string) {
    if (view !== undefined && view.adjustments.length > 0) {
      event.preventDefault();
      saveAndGo(to);
    }
  }

  const restaurantsTo =
    view.closingMealStopId === undefined ? undefined : routes.meal(tripId, view.closingMealStopId);
  const reservationsTo = routes.reservations(tripId);
  const hasChosen = view.adjustments.length > 0;
  const hasStops = view.stops.length > 0;
  return (
    <div className={styles.screen}>
      <ScreenHeader title={recover.title} subtitle={view.delayLabel} backTo={backTo} />
      <section className={styles.deficitCard} aria-labelledby="deficit-title">
        <span className={styles.deficitLabel}>
          <span className={styles.accentDot} aria-hidden="true" />
          {view.delayLabel}
        </span>
        <h2 id="deficit-title" className={styles.deficitTitle}>
          {view.headline}
        </h2>
        <p className={styles.deficitText}>
          {view.anchorDeadline} {view.missing}
        </p>
      </section>
      {view.suggestion === undefined ? (
        hasStops && <p className={styles.hint}>{view.noSuggestion}</p>
      ) : (
        <section className={styles.suggestion} aria-labelledby="suggestion-title">
          <Icon name="star" />
          <div className={styles.suggestionText}>
            <h2 id="suggestion-title" className={styles.suggestionTitle}>
              {recover.suggestionTitle}
            </h2>
            <p>{view.suggestion.text}</p>
          </div>
          <Button
            variant="secondary"
            aria-label={recover.useSuggestionLabel}
            onClick={() => {
              if (view.suggestion !== undefined) {
                setChosenModes(view.suggestion.modes);
              }
            }}
          >
            {recover.useSuggestion}
          </Button>
        </section>
      )}
      {hasStops && (
        <section aria-labelledby="recover-stops-title" className={styles.recoverSection}>
          <h2 id="recover-stops-title" className={styles.sectionTitle}>
            {view.stopsTitle}
          </h2>
          <p className={styles.hint}>{recover.stopsHint}</p>
          <ul className={styles.recoverList}>
            {view.stops.map((stop) => (
              <StopChoices
                key={stop.stopId}
                stop={stop}
                onChoose={(mode) => {
                  setChosenModes((modes) => new Map([...modes, [stop.stopId, mode]]));
                }}
              />
            ))}
          </ul>
        </section>
      )}
      <details className={styles.otherOptions} open={!hasStops || view.lastResorts.length > 0}>
        <summary>{hasStops ? recover.otherOptions : recover.options}</summary>
        <div className={styles.otherOptionsBody}>
          {view.meals.map((meal) => (
            <OptionToggle
              key={meal.stopId}
              label={meal.label}
              isOn={meal.isShortened}
              onToggle={() => {
                setShortenedMealIds((ids) => toggle(ids, meal.stopId));
              }}
            />
          ))}
          {view.lastResorts.length > 0 && <p className={styles.hint}>{recover.lastResortHint}</p>}
          {view.lastResorts.map((stop) => (
            <OptionToggle
              key={`out-${stop.stopId}`}
              label={stop.label}
              isOn={stop.isLeftOut}
              onToggle={() => {
                setLeftOutStopIds((ids) => toggle(ids, stop.stopId));
              }}
            />
          ))}
          {restaurantsTo !== undefined && (
            <ButtonLink
              to={restaurantsTo}
              variant="ghost"
              onClick={(event) => {
                saveBeforeLeaving(event, restaurantsTo);
              }}
            >
              {recover.otherRestaurant}
            </ButtonLink>
          )}
          <ButtonLink
            to={reservationsTo}
            variant="ghost"
            onClick={(event) => {
              saveBeforeLeaving(event, reservationsTo);
            }}
          >
            {recover.editBooking}
          </ButtonLink>
        </div>
      </details>
      <div
        className={`${styles.counter ?? ''} ${view.coversDeficit ? '' : (styles.counterLate ?? '')}`}
        aria-live="polite"
      >
        <strong>{view.counter}</strong>
        <span>{view.outcome}</span>
      </div>
      {hasChosen ? (
        <Button
          isFullWidth
          variant={view.coversDeficit ? 'primary' : 'danger'}
          onClick={() => {
            saveAndGo(backTo);
          }}
        >
          {view.coversDeficit ? recover.apply : recover.applyAnyway}
        </Button>
      ) : (
        <ButtonLink to={backTo} variant="secondary">
          {recover.backToDay}
        </ButtonLink>
      )}
    </div>
  );
}
