import { useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { canEditTrip } from '../../../domain/trip';
import { createDayChange, useAddDayChange, useCurrentTrip, useSetBooking } from '../../trips';
import { es, formatLongDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { Button, EmptyState, FactList, ScreenHeader } from '../../../shared/ui';
import {
  buildBookingPreviewView,
  buildRemovalAdjustments,
  type BookingPreviewView,
} from '../model/bookingPreviewView';
import { PreviewStopRow } from './PreviewStopRow';
import { RemovedStopList } from './RemovedStopList';
import styles from './replanning.module.css';

/**
 * «Así quedaría el día»: how a booking at a time other than the planned one
 * moves the day. Nothing is saved until «Guardar reserva», which also takes
 * off the day the closed visits removed here.
 */
export function BookingPreviewScreen() {
  const currentTrip = useCurrentTrip();
  const { tripId } = currentTrip;
  const { reservationId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const time = searchParams.get('hora') ?? '';
  const note = searchParams.get('nota') ?? undefined;
  const navigate = useNavigate();
  const location = useLocation();
  const setBooking = useSetBooking();
  const addDayChange = useAddDayChange();
  const [removedStopIds, setRemovedStopIds] = useState<readonly string[]>([]);
  const canChange = canEditTrip(currentTrip.storage);
  const { preview } = es.replanning;
  const backTo = routes.reservations(tripId);
  const view =
    time === ''
      ? undefined
      : buildBookingPreviewView({
          plannedTrip: currentTrip.plannedTrip,
          tripId,
          decisions: currentTrip,
          reservationId,
          time,
          note,
          removedStopIds,
        });
  if (view === undefined) {
    return (
      <div className={styles.screen}>
        <ScreenHeader title={preview.title} backTo={backTo} />
        <EmptyState iconName="ticket" message={preview.notFound} />
      </div>
    );
  }

  /** Back to the card as it was left; the first screen opened has nothing behind it. */
  function goBack() {
    void (location.key === 'default' ? navigate(backTo, { replace: true }) : navigate(-1));
  }

  function save({ date }: BookingPreviewView) {
    setBooking.mutate({ tripId, reservationId, booking: { time, note } });
    if (removedStopIds.length > 0) {
      const change = createDayChange(buildRemovalAdjustments(removedStopIds));
      addDayChange.mutate({ tripId, date, change });
    }
    void navigate(backTo, { replace: true });
  }

  return (
    <div className={styles.screen}>
      <ScreenHeader
        title={preview.title}
        subtitle={formatLongDate(view.date)}
        backTo={backTo}
        onBack={(event) => {
          event.preventDefault();
          goBack();
        }}
      />
      <FactList facts={view.facts} />
      <ol className={styles.previewList} aria-label={preview.changesLabel}>
        {view.rows.map((row) =>
          row.kind === 'freeTime' ? (
            <li key={row.key} className={styles.freeTime}>
              <span>{row.label}</span>
              <span className={styles.freeTimeDetail}>{preview.freeTimeDetail}</span>
            </li>
          ) : (
            <PreviewStopRow
              key={row.key}
              row={row}
              onRemoveStop={
                canChange
                  ? (stopId) => {
                      setRemovedStopIds((stopIds) => [...stopIds, stopId]);
                    }
                  : undefined
              }
            />
          ),
        )}
      </ol>
      <RemovedStopList
        stops={view.removedStops}
        onRestore={(stopId) => {
          setRemovedStopIds((stopIds) => stopIds.filter((removedId) => removedId !== stopId));
        }}
      />
      {canChange && (
        <div className={styles.previewActions}>
          <Button
            isFullWidth
            onClick={() => {
              save(view);
            }}
          >
            {preview.save}
          </Button>
          <Button isFullWidth variant="secondary" onClick={goBack}>
            {preview.changeTime}
          </Button>
        </div>
      )}
    </div>
  );
}
