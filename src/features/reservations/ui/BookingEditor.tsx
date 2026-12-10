import { useId, useState, type SubmitEvent } from 'react';
import type { Booking } from '../../../domain/trip';
import { es } from '../../../shared/i18n';
import { Button, ButtonLink, Icon } from '../../../shared/ui';
import { describeBookingTimeChange, type SuggestedSlot } from '../model/reservationsView';
import styles from './reservations.module.css';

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
  /** «Ver cómo queda el día» for the typed time and note. */
  readonly buildPreviewLink: (booking: { readonly time: string; readonly note?: string }) => string;
}

/** Empty text means "not given", so it is stored as nothing. */
function toOptionalText(text: string): string | undefined {
  const trimmed = text.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** The optional time and note of a booking, inside its card. */
export function BookingEditor(props: BookingEditorProps) {
  const [time, setTime] = useState(props.booking.time ?? '');
  const [note, setNote] = useState(props.booking.note ?? '');
  const timeId = useId();
  const noteId = useId();
  const changeId = useId();
  const timeChange = describeBookingTimeChange({ plannedTime: props.plannedTime, typedTime: time });
  const typedNote = toOptionalText(note);

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    props.onFinish({ time: toOptionalText(time), note: toOptionalText(note) });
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
        <div className={styles.timeChange}>
          <p id={changeId} className={styles.timeChangeText}>
            <Icon name="clock" size={18} />
            <span>
              <strong>{timeChange.summary}</strong> {timeChange.detail}
            </span>
          </p>
          <ButtonLink
            variant="secondary"
            to={props.buildPreviewLink(
              typedNote === undefined ? { time } : { time, note: typedNote },
            )}
          >
            {es.reservations.previewDay}
          </ButtonLink>
        </div>
      )}
      <div className={styles.actions}>
        <Button type="submit">{props.finishLabel}</Button>
        <Button variant="ghost" onClick={props.onSecondary}>
          {props.secondaryLabel}
        </Button>
      </div>
    </form>
  );
}
