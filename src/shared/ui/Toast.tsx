import { useEffect } from 'react';
import { Button } from './Button';
import styles from './Toast.module.css';

/** How long a toast stays: long enough to read it and reach its action. */
export const TOAST_DURATION_MILLISECONDS = 6000;

interface ToastProps {
  readonly message: string;
  readonly actionLabel: string;
  readonly onAction: () => void;
  readonly onDismiss: () => void;
}

/** A short confirmation above the bottom navigation, with one action, that goes away by itself. */
export function Toast({ message, actionLabel, onAction, onDismiss }: ToastProps) {
  useEffect(() => {
    const timeoutId = window.setTimeout(onDismiss, TOAST_DURATION_MILLISECONDS);
    return () => {
      window.clearTimeout(timeoutId);
    };
  }, [onDismiss]);

  return (
    <div className={styles.toast} role="status">
      <span>{message}</span>
      <Button variant="ghost" onClick={onAction}>
        {actionLabel}
      </Button>
    </div>
  );
}
