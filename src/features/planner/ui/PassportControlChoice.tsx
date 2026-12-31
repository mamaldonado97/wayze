import { useId } from 'react';
import { getRequiredAirportBufferMinutes } from '../../../domain/trip';
import { es, formatDuration } from '../../../shared/i18n';
import { expectsPassportControl } from '../model/tripForm';
import type { TripFormSectionProps } from './tripFormProps';
import styles from './planner.module.css';

/** Whether the flight back has passport control: ticked by itself from the airport picked. */
export function PassportControlChoice({ values, onChange }: TripFormSectionProps) {
  const hintId = useId();
  const hasPassportControl = expectsPassportControl(values);
  const bufferMinutes = getRequiredAirportBufferMinutes({
    luggage: values.luggage,
    hasPassportControl,
  });
  return (
    <>
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          aria-describedby={hintId}
          checked={hasPassportControl}
          onChange={(event) => {
            onChange({ hasPassportControl: event.target.checked });
          }}
        />
        {es.planner.fields.passportControl}
      </label>
      <p id={hintId} className={styles.hint}>
        {es.planner.fields.airportBufferHint(formatDuration(bufferMinutes))}
      </p>
    </>
  );
}
