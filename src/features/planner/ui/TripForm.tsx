import { useRef, type SubmitEvent } from 'react';
import { flushSync } from 'react-dom';
import { es } from '../../../shared/i18n';
import { Button } from '../../../shared/ui';
import { TravelFieldset } from './TravelFieldset';
import { PreferencesFieldset } from './PreferencesFieldset';
import { StayFieldset } from './StayFieldset';
import { TripDatesFieldset } from './TripDatesFieldset';
import type { TripFormSectionProps } from './tripFormProps';
import styles from './planner.module.css';

interface TripFormProps extends TripFormSectionProps {
  readonly onSubmit: () => void;
}

/** Step 1: the trip's data, from which the prompt is prepared. */
export function TripForm({ onSubmit, ...sectionProps }: TripFormProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const hasErrors = Object.keys(sectionProps.errors).length > 0;

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    // The errors have to be on the page before looking for the first field that has one.
    flushSync(onSubmit);
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }

  return (
    <form ref={formRef} className={styles.form} onSubmit={submit} noValidate>
      <p className={styles.intro}>{es.planner.formIntro}</p>
      <TripDatesFieldset {...sectionProps} />
      <TravelFieldset {...sectionProps} />
      <StayFieldset {...sectionProps} />
      <PreferencesFieldset {...sectionProps} />
      <div className={styles.actions}>
        {hasErrors && (
          <p role="alert" className={styles.error}>
            {es.planner.errors.formHasErrors}
          </p>
        )}
        <Button type="submit" iconName="summary" isFullWidth>
          {es.planner.generatePrompt}
        </Button>
      </div>
    </form>
  );
}
