import type { TripFormErrors, TripFormValues } from '../model/tripForm';
import { AirportField } from './AirportField';
import { FormField } from './FormField';
import styles from './planner.module.css';

/** The arrival or the departure: which form fields it uses. */
export interface JourneyEndFieldNames {
  readonly date: 'arrivalDate' | 'departureDate';
  readonly time: 'arrivalTime' | 'departureTime';
  readonly airport: 'arrivalAirport' | 'departureAirport';
}

export interface JourneyEndLabels {
  readonly date: string;
  readonly time: string;
  readonly timeHint?: string | undefined;
  /** Left out when travelling by car, which has no airport. */
  readonly airport?: string | undefined;
}

interface JourneyEndFieldsProps {
  readonly fieldNames: JourneyEndFieldNames;
  readonly labels: JourneyEndLabels;
  readonly values: TripFormValues;
  readonly errors: TripFormErrors;
  readonly onChange: (changes: Partial<TripFormValues>) => void;
}

/** Date and time of the arrival or the departure, and its airport when flying. */
export function JourneyEndFields({
  fieldNames,
  labels,
  values,
  errors,
  onChange,
}: JourneyEndFieldsProps) {
  return (
    <>
      <div className={styles.pair}>
        <FormField label={labels.date} error={errors[fieldNames.date]}>
          {(control) => (
            <input
              {...control}
              type="date"
              value={values[fieldNames.date]}
              onChange={(event) => {
                onChange({ [fieldNames.date]: event.target.value });
              }}
            />
          )}
        </FormField>
        <FormField label={labels.time} hint={labels.timeHint} error={errors[fieldNames.time]}>
          {(control) => (
            <input
              {...control}
              type="time"
              value={values[fieldNames.time]}
              onChange={(event) => {
                onChange({ [fieldNames.time]: event.target.value });
              }}
            />
          )}
        </FormField>
      </div>
      {labels.airport !== undefined && (
        <AirportField
          label={labels.airport}
          error={errors[fieldNames.airport]}
          value={values[fieldNames.airport]}
          onChange={(text) => {
            onChange({ [fieldNames.airport]: text });
          }}
        />
      )}
    </>
  );
}
