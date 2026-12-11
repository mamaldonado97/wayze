import { useId, useState, type SubmitEvent } from 'react';
import { useNavigate } from 'react-router';
import type { Booking } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import type { BookingTimeDeficit } from '../../itinerary';
import { Button, ButtonLink, Icon } from '../../../shared/ui';
import { describeBookingTimeChange, type SuggestedSlot } from '../model/reservationsView';
import styles from './reservations.module.css';

export interface TypedBooking {
  readonly time: string;
  readonly note?: string;
}

interface BookingEditorProps {
  readonly title: string;
  readonly booking: Booking;
  /** "Listo" right after marking it; "Guardar" when changing it later. */
  readonly finishLabel: string;
  /** "Deshacer" right after marking it; "Cancelar" when changing it later. */
  readonly secondaryLabel: string;
  readonly onFinish: (booking: Booking) => void;
  readonly onSecondary: () => void;
  /** The time the itinerary planned: a different time shows how much it moves. */
  readonly plannedTime: string | undefined;
  /** For a place that books by slots: offered until the time is that slot. */
  readonly suggestedSlot: SuggestedSlot | undefined;
  /** The warning that the place is closed at the typed time. */
  readonly findClosure: (time: string) => string | undefined;
  /** Whether the typed time makes the day miss a fixed time: then saving leads to «Ajustar itinerario». */
  readonly findTimeDeficit: (time: string) => BookingTimeDeficit | undefined;
  /** «Ver cómo queda el día» for the typed time and note, when the day still fits. */
  readonly buildPreviewLink: (booking: TypedBooking) => string;
  /** Opens that preview, keeping what was typed for the way back. */
  readonly onPreview: (booking: TypedBooking) => void;
}

/** Empty text means "not given", so it is stored as nothing. */
function toOptionalText(text: string): string | undefined {
  const trimmed = text.trim();
  return trimmed === '' ? undefined : trimmed;
}

function buildTypedBooking(time: string, note: string): TypedBooking {
  const typedNote = toOptionalText(note);
  return typedNote === undefined ? { time } : { time, note: typedNote };
}

/** The optional time and note of a booking, inside its card. */
export function BookingEditor(props: BookingEditorProps) {
  const [time, setTime] = useState(props.booking.time ?? '');
  const [note, setNote] = useState(props.booking.note ?? '');
  const timeId = useId();
  const noteId = useId();
  const changeId = useId();
  const timeChange = describeBookingTimeChange({ plannedTime: props.plannedTime, typedTime: time });
  const navigate = useNavigate();
  const deficit = timeChange === undefined ? undefined : props.findTimeDeficit(time);
  const closure = timeChange === undefined ? undefined : props.findClosure(time);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    props.onFinish({ time: toOptionalText(time), note: toOptionalText(note) });
    if (deficit !== undefined) {
      void navigate(deficit.adjustLink);
    }
  }

  return (
    <form
      className={styles.editor}
      onSubmit={submit}
      aria-label={es.reservations.editorLabel(props.title)}
    >
      <div className={styles.editorFields}>
        <label htmlFor={timeId} className={styles.field}>
          <span className={styles.fieldLabel}>{es.reservations.timeLabel}</span>
          <input
            id={timeId}
            className={styles.input}
            type="time"
            value={time}
            aria-describedby={timeChange === undefined ? undefined : changeId}
            onChange={(event) => {
              setTime(event.target.value);
            }}
          />
        </label>
        <label htmlFor={noteId} className={styles.field}>
          <span className={styles.fieldLabel}>{es.reservations.noteLabel}</span>
          <input
            id={noteId}
            className={styles.input}
            type="text"
            placeholder={es.reservations.notePlaceholder}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
            }}
          />
        </label>
      </div>
      {props.suggestedSlot !== undefined && props.suggestedSlot.time !== time && (
        <div className={styles.slotSuggestion}>
          <p className={styles.slotText}>{props.suggestedSlot.text}</p>
          <Button
            variant="secondary"
            onClick={() => {
              if (props.suggestedSlot !== undefined) {
                setTime(props.suggestedSlot.time);
              }
            }}
          >
            {es.reservations.useSlot(props.suggestedSlot.time)}
          </Button>
        </div>
      )}
      {timeChange !== undefined && (
        <div className={styles.timeChange} id={changeId}>
          <p className={styles.timeChangeText}>
            <Icon name="clock" size={18} />
            <span>
              <strong>{timeChange.summary}</strong> {timeChange.detail}
            </span>
          </p>
          {closure !== undefined && (
            <p className={styles.timeChangeText}>
              <Icon name="alert" size={18} />
              <strong>{closure}</strong>
            </p>
          )}
          {deficit === undefined ? (
            <ButtonLink
              variant="secondary"
              to={props.buildPreviewLink(buildTypedBooking(time, note))}
              onClick={(event) => {
                event.preventDefault();
                props.onPreview(buildTypedBooking(time, note));
              }}
            >
              {es.reservations.previewDay}
            </ButtonLink>
          ) : (
            <p className={styles.timeChangeText}>
              <Icon name="alert" size={18} />
              <strong>{deficit.warning}</strong>
            </p>
          )}
        </div>
      )}
      <div className={styles.actions}>
        <Button type="submit">
          {deficit === undefined ? props.finishLabel : es.reservations.adjustItinerary}
        </Button>
        <Button variant="ghost" onClick={props.onSecondary}>
          {props.secondaryLabel}
        </Button>
      </div>
    </form>
  );
}
