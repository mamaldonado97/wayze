import { es } from '../../../shared/i18n';
import { FormField } from './FormField';
import { FormSection } from './FormSection';
import type { TripFormSectionProps } from './tripFormProps';
import styles from './planner.module.css';

const { fields } = es.planner;

/** Where the trip goes and its first and last days. */
export function TripDatesFieldset({ values, errors, onChange }: TripFormSectionProps) {
  return (
    <FormSection title={es.planner.sections.trip} iconName="pin">
      <FormField
        label={fields.destination}
        hint={fields.destinationHint}
        error={errors.destination}
      >
        {(control) => (
          <input
            {...control}
            type="text"
            autoComplete="off"
            placeholder={fields.destinationPlaceholder}
            value={values.destination}
            onChange={(event) => {
              onChange({ destination: event.target.value });
            }}
          />
        )}
      </FormField>
      <div className={styles.pair}>
        <FormField label={fields.startDate} error={errors.startDate}>
          {(control) => (
            <input
              {...control}
              type="date"
              value={values.startDate}
              onChange={(event) => {
                onChange({ startDate: event.target.value });
              }}
            />
          )}
        </FormField>
        <FormField label={fields.endDate} error={errors.endDate}>
          {(control) => (
            <input
              {...control}
              type="date"
              min={values.startDate}
              value={values.endDate}
              onChange={(event) => {
                onChange({ endDate: event.target.value });
              }}
            />
          )}
        </FormField>
      </div>
    </FormSection>
  );
}
