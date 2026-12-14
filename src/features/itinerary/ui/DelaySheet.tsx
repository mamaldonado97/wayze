import { useState } from 'react';
import type { TripDecisions } from '../../../domain/replanning';
import type { IsoDate } from '../../../domain/schedule';
import type { StopVisitTimes, Trip } from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';
import { BottomSheet, Button } from '../../../shared/ui';
import {
  buildDelaySheetContext,
  DELAY_SHORTCUT_MINUTES,
  evaluateDelay,
  MAX_DELAY_MINUTES,
  MIN_DELAY_MINUTES,
  type DelayImpact,
  type MissedBooking,
} from '../model/delaySheetView';
import { DELAY_STEP_MINUTES } from '../../../domain/replanning';
import styles from './replanning.module.css';

interface DelaySheetProps {
  readonly plannedTrip: Trip;
  readonly tripId: string;
  readonly decisions: TripDecisions;
  readonly date: IsoDate;
  readonly now: Date;
  readonly visitedStopIds: readonly string[];
  readonly visitTimes: StopVisitTimes;
  readonly onClose: () => void;
  /** The delay fits: save it as it is. */
  readonly onApply: (delay: { readonly stopId: string; readonly minutes: number }) => void;
  /** The delay misses a fixed time: go and choose what to adjust. */
  readonly onChooseAdjustments: (delay: {
    readonly stopId: string;
    readonly minutes: number;
  }) => void;
}

/** The first booking of the day is missed, whatever the rest of the day is like. */
function MissedBookingPanel(props: {
  readonly impact: DelayImpact;
  readonly missedBooking: MissedBooking;
}) {
  const { impact, missedBooking } = props;
  const { delay } = es.replanning;
  const others =
    impact.kind === 'misses'
      ? [delay.alsoMisses(impact.anchor), ...impact.alsoMissed]
      : impact.closures;
  return (
    <div className={`${styles.panel ?? ''} ${styles.warningPanel ?? ''}`}>
      <strong>{missedBooking.title}</strong>
      <span>{missedBooking.detail}</span>
      {others.map((sentence) => (
        <span key={sentence}>{sentence}</span>
      ))}
      <span>
        {impact.kind === 'misses'
          ? delay.missesDetail(formatDuration(impact.minutesMissing))
          : delay.fitsDetail(impact.movedCount)}
      </span>
    </div>
  );
}

function ImpactPanel({ impact }: { readonly impact: DelayImpact }) {
  const { delay } = es.replanning;
  if (impact.missedBooking !== undefined) {
    return <MissedBookingPanel impact={impact} missedBooking={impact.missedBooking} />;
  }
  if (impact.kind === 'misses') {
    return (
      <div className={`${styles.panel ?? ''} ${styles.warningPanel ?? ''}`}>
        <strong>{delay.missesTitle(impact.anchor)}</strong>
        {impact.alsoMissed.map((sentence) => (
          <span key={sentence}>{sentence}</span>
        ))}
        <span>{delay.missesDetail(formatDuration(impact.minutesMissing))}</span>
      </div>
    );
  }
  if (impact.closures.length > 0) {
    return (
      <div className={`${styles.panel ?? ''} ${styles.warningPanel ?? ''}`}>
        <strong>{delay.fitsWithClosuresTitle}</strong>
        <ul className={styles.closureList}>
          {impact.closures.map((closure) => (
            <li key={closure}>{closure}</li>
          ))}
        </ul>
        <span>
          {delay.fitsDetail(impact.movedCount)} {delay.closuresHint}
        </span>
      </div>
    );
  }
  return (
    <div className={`${styles.panel ?? ''} ${styles.fitsPanel ?? ''}`}>
      <strong>{delay.fitsTitle}</strong>
      <span>
        {delay.fitsDetail(impact.movedCount)}
        {impact.margin !== undefined &&
          ` ${delay.fitsMargin(formatDuration(impact.margin.minutes), impact.margin.anchor)}`}
      </span>
    </div>
  );
}

function MinutesStepper(props: {
  readonly minutes: number | undefined;
  readonly isEstimate: boolean;
  readonly onChange: (minutes: number) => void;
}) {
  const { delay } = es.replanning;
  const value = props.minutes ?? 0;
  return (
    <div className={styles.stepperRow}>
      <span className={styles.stepperLabel}>{delay.other}</span>
      <div className={styles.stepper}>
        <Button
          variant="secondary"
          isIconOnly
          iconName="minus"
          aria-label={delay.decrease}
          disabled={value <= MIN_DELAY_MINUTES}
          onClick={() => {
            props.onChange(Math.max(MIN_DELAY_MINUTES, value - DELAY_STEP_MINUTES));
          }}
        />
        <output className={styles.stepperValue} aria-live="polite">
          {delay.minutes(value)}
          {props.isEstimate && <span className={styles.estimateLabel}>{delay.byClock}</span>}
        </output>
        <Button
          variant="secondary"
          isIconOnly
          iconName="plus"
          aria-label={delay.increase}
          disabled={value >= MAX_DELAY_MINUTES}
          onClick={() => {
            props.onChange(Math.min(MAX_DELAY_MINUTES, value + DELAY_STEP_MINUTES));
          }}
        />
      </div>
    </div>
  );
}

/**
 * «Voy tarde»: how late the travellers are, starting from what the
 * clock says, and what that does to the rest of the day before anything is saved.
 */
export function DelaySheet(props: DelaySheetProps) {
  const { plannedTrip, tripId, decisions, date } = props;
  const [context] = useState(() => buildDelaySheetContext(props));
  const [minutes, setMinutes] = useState(context?.estimatedMinutes);
  const { delay } = es.replanning;
  if (context === undefined) {
    return null;
  }
  const impact =
    minutes === undefined
      ? undefined
      : evaluateDelay({ plannedTrip, tripId, decisions, date, ...context, minutes });
  const chosen = minutes === undefined ? undefined : { stopId: context.stopId, minutes };
  return (
    <BottomSheet title={delay.title} closeLabel={delay.close} onClose={props.onClose}>
      <p className={styles.sheetContext}>{context.where}</p>
      <div className={styles.shortcuts} role="group" aria-label={delay.shortcutsLabel}>
        {DELAY_SHORTCUT_MINUTES.map((shortcut) => (
          <button
            key={shortcut}
            type="button"
            className={styles.shortcut}
            aria-pressed={minutes === shortcut}
            onClick={() => {
              setMinutes(shortcut);
            }}
          >
            {delay.minutes(shortcut)}
          </button>
        ))}
      </div>
      <MinutesStepper
        minutes={minutes}
        isEstimate={minutes !== undefined && minutes === context.estimatedMinutes}
        onChange={setMinutes}
      />
      <div aria-live="polite">
        {impact === undefined ? (
          <p className={styles.hint}>{delay.chooseMinutes}</p>
        ) : (
          <ImpactPanel impact={impact} />
        )}
      </div>
      {chosen !== undefined && impact?.kind === 'fits' && (
        <Button
          isFullWidth
          onClick={() => {
            props.onApply(chosen);
          }}
        >
          {delay.apply}
        </Button>
      )}
      {chosen !== undefined && impact?.kind === 'misses' && (
        <Button
          isFullWidth
          onClick={() => {
            props.onChooseAdjustments(chosen);
          }}
        >
          {delay.choose}
        </Button>
      )}
    </BottomSheet>
  );
}
