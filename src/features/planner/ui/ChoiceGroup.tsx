import { useId } from 'react';
import { Icon, type IconName } from '../../../shared/ui';
import styles from './planner.module.css';

export interface ChoiceOption<Value extends string> {
  readonly value: Value;
  readonly label: string;
  readonly iconName?: IconName | undefined;
}

interface ChoiceGroupProps<Value extends string> {
  readonly label: string;
  readonly options: readonly ChoiceOption<Value>[];
  readonly value: Value;
  readonly onChange: (value: Value) => void;
}

/** A few options side by side, one of them chosen: radio buttons drawn as a segmented control. */
export function ChoiceGroup<Value extends string>({
  label,
  options,
  value,
  onChange,
}: ChoiceGroupProps<Value>) {
  const name = useId();
  return (
    <fieldset className={styles.choiceGroup}>
      <legend className={styles.label}>{label}</legend>
      <div className={styles.segments}>
        {options.map((option) => (
          <label key={option.value} className={styles.segment}>
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              className={styles.segmentInput}
              onChange={() => {
                onChange(option.value);
              }}
            />
            {option.iconName !== undefined && <Icon name={option.iconName} />}
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
