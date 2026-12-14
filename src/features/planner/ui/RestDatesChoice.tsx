import { es, formatShortDate } from '../../../shared/i18n';
import { listFormTripDates, type TripFormValues } from '../model/tripForm';
import type { TripFormSectionProps } from './tripFormProps';
import styles from './planner.module.css';

const { fields } = es.planner;

function toggleDate(values: TripFormValues, date: string, isChecked: boolean): string[] {
  const otherDates = values.restDates.filter((restDate) => restDate !== date);
  return isChecked ? [...otherDates, date].sort() : otherDates;
}

/** One checkbox per trip date, for the days without activities. */
export function RestDatesChoice({ values, onChange }: TripFormSectionProps) {
  const tripDates = listFormTripDates(values);
  return (
    <fieldset className={styles.choiceGroup}>
      <legend className={styles.label}>{fields.restDates}</legend>
      <p className={styles.hint}>
        {tripDates.length === 0 ? fields.restDatesEmpty : fields.restDatesHint}
      </p>
      <div className={styles.checkboxList}>
        {tripDates.map((date) => (
          <label key={date} className={styles.dateChip}>
            <input
              type="checkbox"
              checked={values.restDates.includes(date)}
              onChange={(event) => {
                onChange({ restDates: toggleDate(values, date, event.target.checked) });
              }}
            />
            {formatShortDate(date)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
