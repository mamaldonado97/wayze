import { useEffect, useId, useRef, type ReactNode } from 'react';
import { BottomSheetBody } from './BottomSheetBody';
import { Button } from './Button';
import styles from './BottomSheet.module.css';

interface BottomSheetProps {
  readonly title: string;
  /** Accessible name of the close button. */
  readonly closeLabel: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/**
 * A panel that slides up over the screen for a quick task. It is a modal
 * dialog: focus moves into it, Escape and the backdrop close it, and focus
 * returns to what opened it. Only its content scrolls, so it can be closed at
 * any point.
 */
export function BottomSheet({ title, closeLabel, onClose, children }: BottomSheetProps) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panelRef.current?.focus();
    return () => {
      opener?.focus();
    };
  }, []);

  return (
    <div className={styles.layer}>
      <button
        type="button"
        className={styles.backdrop}
        aria-label={closeLabel}
        tabIndex={-1}
        onClick={onClose}
      />
      <div
        ref={panelRef}
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            onClose();
          }
        }}
      >
        <span className={styles.handle} aria-hidden="true" />
        <div className={styles.header}>
          <h2 id={titleId} className={styles.title}>
            {title}
          </h2>
          <Button
            variant="ghost"
            isIconOnly
            iconName="close"
            aria-label={closeLabel}
            onClick={onClose}
          />
        </div>
        <BottomSheetBody>{children}</BottomSheetBody>
      </div>
    </div>
  );
}
