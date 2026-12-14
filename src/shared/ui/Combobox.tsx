import { useId, useState, type KeyboardEvent } from 'react';
import styles from './Combobox.module.css';

export interface ComboboxOption {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
}

/** The ids and ARIA attributes a form field gives its control (see the planner's `FormField`). */
export interface ComboboxControl {
  readonly id: string;
  readonly 'aria-describedby': string | undefined;
  readonly 'aria-invalid': boolean;
  readonly className: string | undefined;
}

interface ComboboxProps {
  readonly control: ComboboxControl;
  readonly value: string;
  readonly options: readonly ComboboxOption[];
  /** What the search is doing, said under the field and to screen readers ("Buscando…"). */
  readonly status: string | undefined;
  /** Credit for the suggestions, shown under them. */
  readonly attribution?: string | undefined;
  readonly autoComplete?: string | undefined;
  readonly placeholder?: string | undefined;
  readonly onInputChange: (text: string) => void;
  readonly onSelect: (optionId: string) => void;
  readonly onFocusChange?: ((isFocused: boolean) => void) | undefined;
}

const NO_ACTIVE_OPTION = -1;

/**
 * A text field that suggests options as one types (WAI-ARIA combobox with a
 * listbox). Arrow keys move through the options, Enter picks one and Escape
 * closes them; whatever is typed is kept if no option is picked.
 */
export function Combobox({
  control,
  value,
  options,
  status,
  attribution,
  autoComplete = 'off',
  placeholder,
  onInputChange,
  onSelect,
  onFocusChange,
}: ComboboxProps) {
  const listId = useId();
  const statusId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(NO_ACTIVE_OPTION);
  const isExpanded = isOpen && options.length > 0;
  const activeOption = isExpanded ? options[activeIndex] : undefined;

  function select(option: ComboboxOption) {
    onSelect(option.id);
    setIsOpen(false);
    setActiveIndex(NO_ACTIVE_OPTION);
  }

  function moveActive(step: number) {
    setIsOpen(true);
    setActiveIndex((index) => (index + step + options.length) % options.length);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && options.length > 0) {
      event.preventDefault();
      moveActive(1);
    } else if (event.key === 'ArrowUp' && options.length > 0) {
      event.preventDefault();
      moveActive(-1);
    } else if (event.key === 'Enter' && activeOption !== undefined) {
      event.preventDefault();
      select(activeOption);
    } else if (event.key === 'Escape' && isExpanded) {
      event.preventDefault();
      setIsOpen(false);
    }
  }

  const describedBy = [control['aria-describedby'], status === undefined ? undefined : statusId]
    .filter((part) => part !== undefined)
    .join(' ');

  return (
    <div className={styles.combobox}>
      <input
        id={control.id}
        className={control.className}
        aria-invalid={control['aria-invalid']}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={isExpanded}
        aria-controls={listId}
        aria-activedescendant={
          activeOption === undefined ? undefined : `${listId}-${activeOption.id}`
        }
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={(event) => {
          onInputChange(event.target.value);
          setIsOpen(true);
          setActiveIndex(NO_ACTIVE_OPTION);
        }}
        onKeyDown={handleKeyDown}
        onFocus={() => onFocusChange?.(true)}
        onBlur={() => {
          setIsOpen(false);
          onFocusChange?.(false);
        }}
      />
      <ul id={listId} role="listbox" className={styles.list} hidden={!isExpanded}>
        {options.map((option, index) => (
          <li
            key={option.id}
            id={`${listId}-${option.id}`}
            role="option"
            aria-selected={index === activeIndex}
            className={styles.option}
            // Keeps the focus in the field, so picking with the mouse or a finger does not blur it.
            onMouseDown={(event) => {
              event.preventDefault();
            }}
            onClick={() => {
              select(option);
            }}
          >
            <span className={styles.optionTitle}>{option.title}</span>
            {option.detail !== '' && <span className={styles.optionDetail}>{option.detail}</span>}
          </li>
        ))}
        {attribution !== undefined && (
          <li role="presentation" className={styles.attribution}>
            {attribution}
          </li>
        )}
      </ul>
      <p id={statusId} className={styles.status} aria-live="polite">
        {status}
      </p>
    </div>
  );
}
