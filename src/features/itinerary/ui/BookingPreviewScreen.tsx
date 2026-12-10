import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { canEditTrip } from '../../../domain/trip';
import { useCurrentTrip, useSetBooking } from '../../trips';
import { es, formatLongDate } from '../../../shared/i18n';
import { routes } from '../../../shared/lib';
import { Button, EmptyState, FactList, Icon, ScreenHeader } from '../../../shared/ui';
import { buildBookingPreviewView, type PreviewRow } from '../model/bookingPreviewView';
import styles from './replanning.module.css';

function PreviewStopRow(props: { readonly row: Extract<PreviewRow, { kind: 'stop' }> }) {
  const { row } = props;
  const { preview } = es.replanning;
  return (
    <li
      className={`${styles.previewRow ?? ''} ${row.fixedLabel === undefined ? '' : (styles.previewFixed ?? '')}`}
    >
      <span className={styles.previewTimes}>
        <span className={styles.previewTime}>{row.time}</span>
        {row.previousTime !== undefined && (
          <>
            <s className={styles.previousTime} aria-hidden="true">
              {row.previousTime}
            </s>
            <span className={styles.visuallyHidden}>{preview.before(row.previousTime)}</span>
          </>
        )}
      </span>
      <div className={styles.previewBody}>
        <span className={styles.previewTitle}>{row.title}</span>
        <span className={styles.previewChange}>
          {row.fixedLabel === undefined ? (
            row.change
          ) : (
            <>
              <Icon name="lock" size={14} />
              {row.fixedLabel}
            </>
          )}
        </span>
        {row.warnings.map((warning) => (
          <p key={warning.text} className={styles.previewWarning}>
            <Icon name="alert" size={16} />
            <span>
              {warning.text}{' '}
              {warning.link !== undefined && <Link to={warning.link.to}>{warning.link.label}</Link>}
            </span>
          </p>
        ))}
      </div>
    </li>
  );
}

/**
 * «Así quedaría el día»: how a booking at a time other than the planned one
 * moves the day. Nothing is saved until «Guardar reserva».
 */
export function BookingPreviewScreen() {
  const currentTrip = useCurrentTrip();
  const { tripId } = currentTrip;
  const { reservationId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const time = searchParams.get('hora') ?? '';
  const note = searchParams.get('nota') ?? undefined;
  const navigate = useNavigate();
  const setBooking = useSetBooking();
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
        });
  if (view === undefined) {
    return (
      <div className={styles.screen}>
        <ScreenHeader title={preview.title} backTo={backTo} />
        <EmptyState iconName="ticket" message={preview.notFound} />
      </div>
    );
  }

  function save() {
    setBooking.mutate({ tripId, reservationId, booking: { time, note } });
    void navigate(backTo, { replace: true });
  }

  return (
    <div className={styles.screen}>
      <ScreenHeader title={preview.title} subtitle={formatLongDate(view.date)} backTo={backTo} />
      <FactList facts={view.facts} />
      <ol className={styles.previewList} aria-label={preview.changesLabel}>
        {view.rows.map((row) =>
          row.kind === 'freeTime' ? (
            <li key={row.key} className={styles.freeTime}>
              <span>{row.label}</span>
              <span className={styles.freeTimeDetail}>{preview.freeTimeDetail}</span>
            </li>
          ) : (
            <PreviewStopRow key={row.key} row={row} />
          ),
        )}
      </ol>
      {canEditTrip(currentTrip.storage) && (
        <div className={styles.previewActions}>
          <Button isFullWidth onClick={save}>
            {preview.save}
          </Button>
          <Button
            isFullWidth
            variant="secondary"
            onClick={() => {
              void navigate(-1);
            }}
          >
            {preview.changeTime}
          </Button>
        </div>
      )}
    </div>
  );
}
