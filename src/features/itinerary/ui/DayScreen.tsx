import { useCallback, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import type { DayChange } from '../../../domain/replanning';
import type { IsoDate } from '../../../domain/schedule';
import {
  canEditTrip,
  getFocusDate,
  getItineraryFocus,
  getTodayDuringTrip,
  isDayOver,
  listStopsChangedByVisit,
} from '../../../domain/trip';
import {
  createDayChange,
  useAddDayChange,
  useClearDayChanges,
  useCurrentTrip,
  useRemoveDayChange,
  useSetStopVisited,
  type CurrentTrip,
} from '../../trips';
import { useNow } from '../../../shared/hooks';
import { es, formatLongDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { EmptyState, FactList, ScreenHeader, TabLinks, Toast } from '../../../shared/ui';
import { buildDayChangesView } from '../model/dayChangesView';
import { buildDayClosureWarnings, buildDayDeficitView } from '../model/dayDeficitView';
import { buildDelayAdjustment } from '../model/delaySheetView';
import { readAdjustedChangeId } from '../model/dayNavigationState';
import { buildDayView, isTripDate } from '../model/dayView';
import { buildNextStopView } from '../model/nextStopView';
import { DayChangesCard } from './DayChangesCard';
import { DayClosureWarnings } from './DayClosureWarnings';
import { DayDeficitWarning } from './DayDeficitWarning';
import { DayNextStop } from './DayNextStop';
import { DelaySheet } from './DelaySheet';
import { GuideInvitation } from './GuideInvitation';
import { StopTimeline } from './StopTimeline';
import { TimeZoneNotice } from './TimeZoneNotice';
import styles from './itinerary.module.css';

/**
 * Saving and undoing the changes of one day. The toast offers to undo the
 * change just made; it may come from another screen (`Ajustar itinerario`).
 */
function useDayChanges(currentTrip: CurrentTrip, date: IsoDate) {
  const { tripId } = currentTrip;
  const location = useLocation();
  const navigate = useNavigate();
  const addDayChange = useAddDayChange();
  const removeDayChange = useRemoveDayChange();
  const clearDayChanges = useClearDayChanges();
  const [toastChangeId, setToastChangeId] = useState(() => readAdjustedChangeId(location.state));

  const dismissToast = useCallback(() => {
    setToastChangeId(undefined);
    // So that going back and forth does not show it again; the same screen, so it stays where it is.
    void navigate(location.pathname, { replace: true, state: null, preventScrollReset: true });
  }, [navigate, location.pathname]);

  return {
    toastChangeId,
    dismissToast,
    add: (change: DayChange) => {
      addDayChange.mutate({ tripId, date, change });
      setToastChangeId(change.changeId);
    },
    remove: (changeId: string) => {
      removeDayChange.mutate({ tripId, date, changeId });
    },
    reset: () => {
      clearDayChanges.mutate({ tripId, date });
    },
  };
}

/** One day of the trip: day tabs, key facts, the next stop, the timeline and its changes. */
export function DayScreen() {
  const currentTrip = useCurrentTrip();
  const { date = '' } = useParams();
  const { trip, plannedTrip } = currentTrip;
  const now = useNow();
  if (!isTripDate(plannedTrip, date)) {
    return <Navigate to={routes.day(currentTrip.tripId, getFocusDate(trip, now))} replace />;
  }
  return <TripDay currentTrip={currentTrip} date={date} now={now} />;
}

function TripDay({
  currentTrip,
  date,
  now,
}: {
  readonly currentTrip: CurrentTrip;
  readonly date: IsoDate;
  readonly now: Date;
}) {
  const { tripId, trip, plannedTrip, visitedStopIds, visitTimes, storage } = currentTrip;
  const navigate = useNavigate();
  const setStopVisited = useSetStopVisited();
  const dayChanges = useDayChanges(currentTrip, date);
  const [isDelaySheetOpen, setIsDelaySheetOpen] = useState(false);
  const canChange = canEditTrip(storage);
  const isToday = getTodayDuringTrip(trip, now) === date;
  const focus = getItineraryFocus({ trip, now, visitedStopIds, visitTimes });
  const dayView = buildDayView({
    ...currentTrip,
    date,
    focus: isToday ? focus : undefined,
    now,
  });
  const nextStopView = buildNextStopView({
    trip,
    tripId,
    date,
    now,
    focus,
    mealSelections: currentTrip.mealSelections,
  });
  const changesView = buildDayChangesView({ plannedTrip, date, decisions: currentTrip });
  const canReportDelay = canChange && isToday && dayView.stops.length > 0;
  const setVisited = (stopId: string, isVisited: boolean) => {
    setStopVisited.mutate({
      tripId,
      isVisited,
      stopIds: listStopsChangedByVisit({ trip, stopId, isVisited }),
      // Not `now`, which only ticks every so often: ticking off is leaving the stop.
      visitedAt: new Date().toISOString(),
    });
  };
  const warningParams = {
    plannedTrip,
    tripId,
    date,
    decisions: currentTrip,
    today: isToday ? { now, visitedStopIds } : undefined,
  };
  // A day that is over has nothing left to adjust: its warnings would only alarm.
  const isOver = isDayOver({ trip, date, now });
  const deficitView = isOver ? undefined : buildDayDeficitView(warningParams);
  const closureWarnings = isOver ? [] : buildDayClosureWarnings(warningParams);
  return (
    <div className={styles.screen}>
      <ScreenHeader
        title={trip.overview.destination}
        subtitle={formatLongDate(date)}
        backTo={routes.home()}
      />
      <TabLinks label={es.day.tabsLabel} tabs={dayView.tabs} />
      <FactList layout="strip" facts={dayView.facts} />
      <TimeZoneNotice trip={trip} />
      <DayNextStop
        dayView={dayView}
        view={nextStopView}
        canShowBar={!isDelaySheetOpen && dayChanges.toastChangeId === undefined}
        onReportDelay={
          canReportDelay
            ? () => {
                setIsDelaySheetOpen(true);
              }
            : undefined
        }
      />
      <GuideInvitation storedTrip={currentTrip} now={now} />
      {deficitView !== undefined && <DayDeficitWarning view={deficitView} canChange={canChange} />}
      <DayClosureWarnings
        warnings={closureWarnings}
        canChange={canChange}
        onRemoveStop={(stopId) => {
          dayChanges.add(createDayChange([{ kind: 'stopMode', stopId, mode: 'skipped' }]));
        }}
      />
      {dayView.stops.length === 0 ? (
        <EmptyState message={es.day.noStops} />
      ) : (
        <StopTimeline
          // A new day starts folded again.
          key={date}
          stops={dayView.stops}
          earlierStopCount={dayView.earlierStopCount}
          onToggleVisited={(stop) => {
            setVisited(stop.stopId, !stop.isVisited);
          }}
        />
      )}
      {changesView !== undefined && (
        <DayChangesCard
          view={changesView}
          canChange={canChange}
          onRestore={(stopId) => {
            dayChanges.add(createDayChange([{ kind: 'stopMode', stopId, mode: 'normal' }]));
          }}
          onReset={dayChanges.reset}
        />
      )}
      {isDelaySheetOpen && (
        <DelaySheet
          plannedTrip={plannedTrip}
          tripId={tripId}
          decisions={currentTrip}
          date={date}
          now={now}
          visitedStopIds={visitedStopIds}
          visitTimes={visitTimes}
          onClose={() => {
            setIsDelaySheetOpen(false);
          }}
          onApply={({ stopId, minutes }) => {
            dayChanges.add(createDayChange([buildDelayAdjustment(stopId, minutes)]));
            setIsDelaySheetOpen(false);
          }}
          onChooseAdjustments={({ stopId, minutes }) => {
            void navigate(routes.adjustItinerary(tripId, { date, fromStopId: stopId, minutes }));
          }}
        />
      )}
      {dayChanges.toastChangeId !== undefined && (
        <Toast
          message={es.replanning.toast.dayAdjusted}
          actionLabel={es.replanning.toast.undo}
          onAction={() => {
            if (dayChanges.toastChangeId !== undefined) {
              dayChanges.remove(dayChanges.toastChangeId);
            }
            dayChanges.dismissToast();
          }}
          onDismiss={dayChanges.dismissToast}
        />
      )}
    </div>
  );
}
