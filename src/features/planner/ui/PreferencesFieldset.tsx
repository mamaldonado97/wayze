import { es } from '../../../shared/i18n';
import { buildPreferencesSummary } from '../model/preferencesSummary';
import { CollapsibleFormSection } from './CollapsibleFormSection';
import { FormField } from './FormField';
import { RestDatesChoice } from './RestDatesChoice';
import type { TripFormSectionProps } from './tripFormProps';
import styles from './planner.module.css';

const { fields } = es.planner;

/** Room for two lines; the box grows with the text where the browser can. */
const TEXT_ROWS = 2;

type FreeTextField = 'mustSee' | 'avoid' | 'interests' | 'diet' | 'ticketPolicy';

const FREE_TEXT_FIELDS: readonly { field: FreeTextField; placeholder?: string }[] = [
  { field: 'mustSee' },
  { field: 'avoid' },
  { field: 'interests', placeholder: fields.interestsPlaceholder },
  { field: 'diet' },
  { field: 'ticketPolicy' },
];

/** What the travellers want, all optional: days off, excursions and free-text wishes for the AI. */
export function PreferencesFieldset(props: TripFormSectionProps) {
  const { values, onChange } = props;
  return (
    <CollapsibleFormSection
      title={es.planner.sections.preferences}
      summary={buildPreferencesSummary(values)}
      iconName="star"
    >
      <RestDatesChoice {...props} />
      <label className={styles.checkbox}>
        <input
          type="checkbox"
          checked={values.includesDayTrips}
          onChange={(event) => {
            onChange({ includesDayTrips: event.target.checked });
          }}
        />
        {fields.includesDayTrips}
      </label>
      {FREE_TEXT_FIELDS.map(({ field, placeholder }) => (
        <FormField key={field} label={fields[field]}>
          {(control) => (
            <textarea
              {...control}
              placeholder={placeholder}
              rows={TEXT_ROWS}
              value={values[field]}
              onChange={(event) => {
                onChange({ [field]: event.target.value });
              }}
            />
          )}
        </FormField>
      ))}
    </CollapsibleFormSection>
  );
}
