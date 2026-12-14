import type { ReactNode } from 'react';
import { Icon, type IconName } from '../../../shared/ui';
import styles from './planner.module.css';

interface FormSectionProps {
  readonly title: string;
  readonly iconName: IconName;
  readonly children: ReactNode;
}

/** One card of the trip form, with its title inside the card rather than on its border. */
export function FormSection({ title, iconName, children }: FormSectionProps) {
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>
        <span className={styles.legendIcon}>
          <Icon name={iconName} />
        </span>
        {title}
      </legend>
      {children}
    </fieldset>
  );
}
