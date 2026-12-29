import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import styles from './MenuButton.module.css';

interface MenuButtonProps {
  readonly label: string;
  /** What the button shows: an icon, an avatar. */
  readonly trigger: ReactNode;
  readonly triggerClassName?: string | undefined;
  /** The options, given a way to close the menu once one is chosen. */
  readonly children: (close: () => void) => ReactNode;
}

/**
 * A round button that unfolds a few secondary options below it. Ordinary
 * buttons in the tab order, so it needs no arrow-key handling; Escape, a tap
 * elsewhere or moving the focus out close it.
 */
export function MenuButton({ label, trigger, triggerClassName, children }: MenuButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  function close() {
    setIsOpen(false);
  }

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    function closeFromOutside(event: Event) {
      if (event.target instanceof Node && container.current?.contains(event.target) !== true) {
        setIsOpen(false);
      }
    }
    function closeWithEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false);
        button.current?.focus();
      }
    }
    document.addEventListener('pointerdown', closeFromOutside);
    document.addEventListener('focusin', closeFromOutside);
    document.addEventListener('keydown', closeWithEscape);
    return () => {
      document.removeEventListener('pointerdown', closeFromOutside);
      document.removeEventListener('focusin', closeFromOutside);
      document.removeEventListener('keydown', closeWithEscape);
    };
  }, [isOpen]);

  return (
    <div ref={container} className={styles.menu}>
      <button
        ref={button}
        type="button"
        className={`${styles.trigger ?? ''} ${triggerClassName ?? ''}`}
        aria-label={label}
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        onClick={() => {
          setIsOpen(!isOpen);
        }}
      >
        {trigger}
      </button>
      {isOpen && (
        <div id={panelId} className={styles.panel}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  readonly children: ReactNode;
  readonly onClick: () => void;
  readonly isDisabled?: boolean;
  readonly isDestructive?: boolean;
}

export function MenuItem({ children, onClick, isDisabled, isDestructive }: MenuItemProps) {
  return (
    <button
      type="button"
      className={`${styles.item ?? ''} ${isDestructive === true ? (styles.destructive ?? '') : ''}`}
      disabled={isDisabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
