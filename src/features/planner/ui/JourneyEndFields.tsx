import { useId } from 'react';
import { formatAirportName } from '../../../domain/places';
import { es } from '../../../shared/i18n';
import { Icon, type IconName } from '../../../shared/ui';
import type { TripFormErrors, TripFormValues } from '../model/tripForm';
import { AirportField } from './AirportField';
import { FormField } from './FormField';
import styles from './planner.module.css';

const { fields } = es.planner;

/** The arrival or the departure: which form fields it uses. */
export interface JourneyEndFieldNames {
  readonly date: 'arrivalDate' | 'departureDate';
  readonly time: 'arrivalTime' | 'departureTime';
  readonly airport: 'arrivalAirport' | 'departureAirport';
  readonly airportCountry: 'arrivalCountryCode' | 'departureCountryCode';
}

export interface JourneyEndLabels {
  /** The block's heading: «Llegada», «Vuelta»… */
  readonly title: string;
  readonly iconName: IconName;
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

/**
 * Date and time of the arrival or the departure, and its airport when flying.
 * Under the block's heading the date and time only say «Fecha» and «Hora»,
 * and the time's hint goes below both, so the two inputs stay level.
 */
export function JourneyEndFields({
  fieldNames,
  labels,
  values,
  errors,
  onChange,
}: JourneyEndFieldsProps) {
  const timeHintId = useId();
  return (
    <fieldset className={styles.journey}>
      <legend className={styles.journeyTitle}>
        <Icon name={labels.iconName} />
        {labels.title}
      </legend>
      <div className={styles.pair}>
        <FormField label={labels.date} visibleLabel={fields.date} error={errors[fieldNames.date]}>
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
        <FormField
          label={labels.time}
          visibleLabel={fields.time}
          describedBy={labels.timeHint === undefined ? undefined : timeHintId}
          error={errors[fieldNames.time]}
        >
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
      {labels.timeHint !== undefined && (
        <p id={timeHintId} className={styles.hint}>
          {labels.timeHint}
        </p>
      )}
      {labels.airport !== undefined && (
        <AirportField
          label={labels.airport}
          visibleLabel={fields.airport}
          error={errors[fieldNames.airport]}
          value={values[fieldNames.airport]}
          onTextChange={(text) => {
            onChange({ [fieldNames.airport]: text });
          }}
          onPick={(airport) => {
            onChange({
              [fieldNames.airport]: formatAirportName(airport),
              [fieldNames.airportCountry]: airport.countryCode,
            });
          }}
        />
      )}
    </fieldset>
  );
}
