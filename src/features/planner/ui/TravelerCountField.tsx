import { es } from '../../../shared/i18n';
import { Icon } from '../../../shared/ui';
import { MAXIMUM_TRAVELERS, MINIMUM_TRAVELERS, stepTravelerCount } from '../model/tripForm';
import { FormField } from './FormField';
import styles from './planner.module.css';

const { fields } = es.planner;

interface TravelerCountFieldProps {
  readonly value: string;
  readonly error?: string | undefined;
  readonly onChange: (travelerCount: string) => void;
}

/** How many travel: a number that can be typed, or stepped with − and + without the keyboard. */
export function TravelerCountField({ value, error, onChange }: TravelerCountFieldProps) {
  const count = Number.parseInt(value, 10);
  return (
    <FormField label={fields.travelerCount} error={error}>
      {(control) => (
        <div className={styles.stepper}>
          <button
            type="button"
            className={styles.stepperButton}
            aria-label={fields.fewerTravelers}
            disabled={count <= MINIMUM_TRAVELERS}
            onClick={() => {
              onChange(stepTravelerCount(value, -1));
            }}
          >
            <Icon name="minus" />
          </button>
          <input
            {...control}
            className={[control.className, styles.stepperInput]
              .filter((name) => name !== undefined)
              .join(' ')}
            type="number"
            inputMode="numeric"
            min={MINIMUM_TRAVELERS}
            max={MAXIMUM_TRAVELERS}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
            }}
          />
          <button
            type="button"
            className={styles.stepperButton}
            aria-label={fields.moreTravelers}
            disabled={count >= MAXIMUM_TRAVELERS}
            onClick={() => {
              onChange(stepTravelerCount(value, 1));
            }}
          >
            <Icon name="plus" />
          </button>
        </div>
      )}
    </FormField>
  );
}
