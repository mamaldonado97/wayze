import { useId, type ReactNode } from 'react';
import styles from './planner.module.css';

interface FormFieldProps {
  readonly label: string;
  /**
   * A shorter label to show when a group heading already gives the context
   * ("Fecha" under "Llegada"). The full label stays the accessible name.
   */
  readonly visibleLabel?: string | undefined;
  readonly error?: string | undefined;
  readonly hint?: string | undefined;
  /** The id of a hint shown outside the field, shared with the fields beside it. */
  readonly describedBy?: string | undefined;
  /** Renders the control with the ids and ARIA attributes that tie it to its label and messages. */
  readonly children: (control: {
    readonly id: string;
    readonly 'aria-describedby': string | undefined;
    readonly 'aria-invalid': boolean;
    readonly className: string | undefined;
  }) => ReactNode;
}

function FieldLabel({ label, visibleLabel }: { label: string; visibleLabel: string | undefined }) {
  if (visibleLabel === undefined) {
    return label;
  }
  // «Hora» of «Hora de llegada»: only the rest is hidden, so the label still reads as a whole.
  if (label.startsWith(visibleLabel)) {
    return (
      <>
        {visibleLabel}{' '}
        <span className={styles.visuallyHidden}>
          {label.slice(visibleLabel.length).trimStart()}
        </span>
      </>
    );
  }
  return (
    <>
      <span aria-hidden="true">{visibleLabel}</span>
      <span className={styles.visuallyHidden}>{label}</span>
    </>
  );
}

/** A labelled form control with its hint and its error message. */
export function FormField({
  label,
  visibleLabel,
  error,
  hint,
  describedBy,
  children,
}: FormFieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedByIds = [
    hint === undefined ? undefined : hintId,
    describedBy,
    error === undefined ? undefined : errorId,
  ]
    .filter((part) => part !== undefined)
    .join(' ');
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        <FieldLabel label={label} visibleLabel={visibleLabel} />
      </label>
      {hint !== undefined && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {children({
        id,
        'aria-describedby': describedByIds === '' ? undefined : describedByIds,
        'aria-invalid': error !== undefined,
        className: styles.input,
      })}
      {error !== undefined && (
        <p id={errorId} className={styles.error}>
          {error}
        </p>
      )}
    </div>
  );
}
