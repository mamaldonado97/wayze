import type { DayView } from '../model/dayView';
import type { NextStopView } from '../model/nextStopView';
import { scrollToStop, useIsScrolledPast, useScrollToStopOnEntry } from './dayScrolling';
import { NextStopBar } from './NextStopBar';
import { NextStopCard } from './NextStopCard';

interface DayNextStopProps {
  readonly dayView: DayView;
  readonly view: NextStopView | undefined;
  /** Whether the compact bar may show: not while a toast or a sheet takes the bottom of the screen. */
  readonly canShowBar: boolean;
  readonly onFinishCurrent: (stopId: string) => void;
  readonly onReportDelay: (() => void) | undefined;
}

/**
 * The «Siguiente» card and, once it scrolls out of sight on a day with
 * directions (today), its compact bar. Opening the day brings the stop the
 * travellers are at into view.
 */
export function DayNextStop({
  dayView,
  view,
  canShowBar,
  onFinishCurrent,
  onReportDelay,
}: DayNextStopProps) {
  const [cardRef, isCardScrolledPast] = useIsScrolledPast();
  useScrollToStopOnEntry({ date: dayView.date, elementId: dayView.focusStop?.elementId });
  if (view === undefined) {
    return null;
  }
  const { current } = view;
  const stopInTimeline = dayView.stops.find((stop) => stop.stopId === view.stopId);
  const isBarShown = canShowBar && isCardScrolledPast && view.directionsUrl !== undefined;
  return (
    <>
      <NextStopCard
        ref={cardRef}
        view={view}
        onFinishCurrent={
          current === undefined
            ? undefined
            : () => {
                onFinishCurrent(current.stopId);
              }
        }
        onReportDelay={onReportDelay}
      />
      {isBarShown && (
        <NextStopBar
          view={view}
          onShowInTimeline={
            stopInTimeline === undefined
              ? undefined
              : () => {
                  scrollToStop(stopInTimeline.elementId);
                }
          }
        />
      )}
    </>
  );
}
